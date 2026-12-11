<?php

namespace App\Services\Ai;

use App\Ai\Agents\CustomerService;
use App\Enums\BookingStatus;
use App\Enums\ServiceStatus;
use App\Enums\WarrantyStatus;
use App\Events\ChatRequiresHuman;
use App\Events\ServiceOrderBroadcast;
use App\Models\BotAutoReply;
use App\Models\ChatLog;
use App\Models\OnlineBooking;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Notifications\RequiresHumanAttention;
use App\Services\WaGateway;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;

class IntentHandler
{
    public function handle(string $intent, ChatLog $chatLog, ?ServiceOrder $serviceOrder, string $rawPhone, array $history, string $source, ?string $overrideMessage = null): void
    {
        $effectiveMessage = ($overrideMessage !== null && trim($overrideMessage) !== '')
            ? trim($overrideMessage)
            : (string) $chatLog->message;

        $needsHumanHandoff = false;
        $handoffReason = '';

        // 0. Jika pipeline NLP & Fallback LLM sama-sama gagal, langsung eskalasi ke Manusia
        if ($intent === 'needs_manual_override') {
            $this->triggerHumanHandoff($chatLog, $rawPhone, $serviceOrder, 'Pipeline NLP & Fallback LLM gagal menganalisis intent.');

            return;
        }

        $originalIntent = $intent;

        // 1. CEK INTENT SETUJU / BATAL
        if (in_array($intent, ['setuju', 'batal'])) {
            if ($serviceOrder) {
                // [BUG FIXED]: Mencegah Race Condition dengan DB::transaction & Pessimistic Locking
                // Eksekusi panggilan HTTP WA & Broadcast SETELAH transaksi commit agar lock DB tidak tertahan
                $processedOrder = DB::transaction(function () use ($serviceOrder, $intent) {
                    $lockedOrder = ServiceOrder::where('id', $serviceOrder->id)->lockForUpdate()->first();

                    if ($lockedOrder && $lockedOrder->status->value === ServiceStatus::WAITING_APPROVAL->value) {
                        $newStatus = $intent === 'setuju' ? ServiceStatus::APPROVED : ServiceStatus::CANCELLED;
                        $lockedOrder->update(['status' => $newStatus]);

                        return $lockedOrder;
                    }

                    return null;
                });

                if ($processedOrder) {
                    event(new ServiceOrderBroadcast($processedOrder, 'updated'));
                    $this->handleKategori1($intent, $chatLog, $processedOrder, $rawPhone, $source);

                    return; // Transaksi berhasil dieksekusi, hentikan AI di sini.
                }
            }
            // Jika bukan status WAITING_APPROVAL (misal pelanggan baru/tamu bilang "oke"),
            // kita biarkan saja LLM yang menjawab secara natural (tidak perlu Human Handoff).
            $intent = 'lainnya'; // Paksa menjadi 'lainnya' agar diteruskan ke LLM
        }

        // 2. CEK KATA KUNCI DARURAT (ADMIN/CS) ATAU PEMBATALAN SEPIHAK
        $lowercaseMessage = strtolower($effectiveMessage);
        if (preg_match('/\b(admin|cs|manusia|operator)\b/i', $lowercaseMessage)) {
            $needsHumanHandoff = true;
            $handoffReason = 'Pelanggan secara eksplisit meminta Admin/CS via kata kunci.';
        }

        // Cek jika status sudah disetujui/dikerjakan (termasuk skenario multi-unit), lalu user mencoba batal
        if (! $needsHumanHandoff && ($originalIntent === 'batal' || preg_match('/\b(batal|cancel|gak jadi|ndak jadi|tdk jadi|tidak jadi|urung)\b/i', $lowercaseMessage))) {
            $lockedInProgressOrder = ($serviceOrder && in_array($serviceOrder->status->value, ['approved', 'in_progress'], true))
                ? $serviceOrder
                : ServiceOrder::whereHas('customer', function ($q) use ($rawPhone) {
                    $altPhone = str_starts_with($rawPhone, '62') ? '0'.substr($rawPhone, 2) : $rawPhone;
                    $q->where('phone', $rawPhone)->orWhere('phone', $altPhone);
                })
                    ->whereIn('status', [ServiceStatus::APPROVED->value, ServiceStatus::IN_PROGRESS->value])
                    ->latest('id')
                    ->first();

            if ($lockedInProgressOrder) {
                $needsHumanHandoff = true;
                $handoffReason = 'Pelanggan mencoba membatalkan servis yang sudah berstatus '.$lockedInProgressOrder->status->label()." ({$lockedInProgressOrder->order_number}). Membutuhkan intervensi Admin.";
            }
        }

        // 3. EKSEKUSI HANDOFF (JIKA DIPERLUKAN)
        if ($needsHumanHandoff) {
            $this->triggerHumanHandoff($chatLog, $rawPhone, $serviceOrder, $handoffReason);

            return; // Hentikan AI di sini agar tidak membalas terus terusan
        }

        // 4. KELOMPOK AMAN (AI GENERATIF BEKERJA)
        // Jika pelanggan setuju/batal yang sah, atau sekadar tanya status/info, LLM merangkai teks balasan
        try {
            $this->handleGenerative($chatLog, $serviceOrder, $rawPhone, $history, $source, $intent, $effectiveMessage);
        } catch (\Throwable $e) {
            // FALLBACK DARURAT: Jika Kuota API Groq habis atau internet mati, ambil dari DB
            Log::error('LLM Down, fallback to DB: '.$e->getMessage());
            $this->handleEmergencyDbFallback($intent, $chatLog, $serviceOrder, $rawPhone, $source);
        }
    }

    protected function handleEmergencyDbFallback(string $intent, ChatLog $chatLog, ?ServiceOrder $serviceOrder, string $rawPhone, string $source): void
    {
        $autoReply = BotAutoReply::where('intent_name', $intent)->first();

        if ($autoReply) {
            $chatLog->update([
                'resolved_by' => 'system',
                'handling_status' => 'db_fallback_triggered',
                'final_intent' => $intent, // Intent still valid
            ]);
            WaGateway::sendMessage($rawPhone, $autoReply->response_text."\n\n".WaGateway::SIGNATURE_SYSTEM, $serviceOrder?->id, 'db_fallback_reply', 'System');
        } else {
            // Jika bot mati dan tidak ada template baku di DB, panggil Manusia!
            $this->triggerHumanHandoff($chatLog, $rawPhone, $serviceOrder, "Sistem AI (LLM) Error/Mati, dan tidak ada DB Fallback untuk intent: {$intent}");
        }
    }

    protected function handleKategori1(string $intent, ChatLog $chatLog, ?ServiceOrder $serviceOrder, string $rawPhone, string $source): void
    {
        $balasan = '';

        if ($intent === 'tanya_status') {
            $searchPhone = str_starts_with($rawPhone, '62') ? '0'.substr($rawPhone, 2) : $rawPhone;
            $activeOrders = ServiceOrder::whereHas('customer', function ($q) use ($rawPhone, $searchPhone) {
                $q->where('phone', $rawPhone)->orWhere('phone', $searchPhone);
            })->whereNotIn('status', ['completed', 'cancelled', 'returned', 'taken'])->get();

            if ($activeOrders->count() === 1) {
                $order = $activeOrders->first();
                $balasan = "Halo Kak, unit *{$order->device->brand}* Anda saat ini berstatus: *{$order->status->label()}*.";
            } elseif ($activeOrders->count() > 1) {
                $balasan = "Halo Kak, Anda memiliki beberapa unit yang sedang kami proses:\n";
                foreach ($activeOrders as $order) {
                    $balasan .= "- *{$order->device->brand}*: {$order->status->label()}\n";
                }
            } else {
                $balasan = 'Halo Kak, kami tidak menemukan data servis aktif untuk nomor ini. Boleh minta nomor nota servisnya (contoh: SRV-XXX-XXX)?';
            }
        } else {
            // Ambil dari database auto replies
            $autoReply = BotAutoReply::where('intent_name', $intent)->first();
            $balasan = $autoReply ? $autoReply->response_text : 'Terkait hal tersebut, mohon hubungi admin kami ya Kak.';

            // Cantumkan referensi nota & unit agar jelas saat pelanggan memiliki lebih dari 1 unit
            if ($serviceOrder && in_array($intent, ['setuju', 'batal'], true)) {
                $serviceOrder->loadMissing(['device' => fn ($q) => $q->withTrashed()]);
                $unitLabel = trim(($serviceOrder->device?->brand ?? '').' '.($serviceOrder->device?->model ?? ''));
                $refLine = $unitLabel !== ''
                    ? "\n\nUnit: *{$unitLabel}* (Nota: *{$serviceOrder->order_number}*)"
                    : "\n\nNota: *{$serviceOrder->order_number}*";
                $balasan .= $refLine;
            }
        }

        $isLlm = ($source !== 'agent_nlp_fasttext');
        $resolvedBy = $isLlm ? 'llm_model' : 'nlp_model';

        $chatLog->update([
            'resolved_by' => $resolvedBy,
            'handling_status' => 'processed',
            'final_intent' => $intent,
        ]);

        $msgType = $isLlm ? 'llm_intent_fallback_reply' : 'nlp_direct_reply';

        // PENTING: Karena teks balasan Kategori 1 (Setuju, Batal, Status) SELALU
        // mengambil dari Database atau template statis (BUKAN dikarang oleh LLM),
        // maka pesan keluarnya murni dari 'system', tanpa memandang apakah
        // pesan masuknya ditebak oleh NLP Lokal atau Fallback LLM.
        $senderName = 'System';
        $signature = WaGateway::SIGNATURE_SYSTEM;
        $outboundResolver = 'system';

        WaGateway::sendMessage($rawPhone, $balasan."\n\n".$signature, $serviceOrder?->id, $msgType, $senderName, $outboundResolver);
    }

    /**
     * Membangun ringkasan konteks lengkap seluruh unit servis & booking milik pelanggan
     * agar AI memahami skenario multi-unit secara akurat tanpa halusinasi.
     */
    public static function buildCustomerContext(string $rawPhone, ?ServiceOrder $primaryOrder = null, string $intent = 'lainnya'): string
    {
        $digits = preg_replace('/[^0-9]/', '', $rawPhone) ?? '';
        $phoneVariants = array_values(array_unique(array_filter([
            $rawPhone,
            $digits,
            str_starts_with($digits, '62') ? '0'.substr($digits, 2) : null,
            str_starts_with($digits, '0') ? '62'.substr($digits, 1) : null,
            str_starts_with($digits, '8') ? '62'.$digits : null,
            str_starts_with($digits, '8') ? '0'.$digits : null,
        ])));

        $allOrders = ServiceOrder::with([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'warranty',
        ])
            ->whereHas('customer', fn ($q) => $q->whereIn('phone', $phoneVariants))
            ->latest('id')
            ->take(15)
            ->get();

        // Pastikan primaryOrder ikut termuat jika ada (mis. nomor HP pelanggan berbeda format)
        if ($primaryOrder && ! $allOrders->contains('id', $primaryOrder->id)) {
            $primaryOrder->loadMissing([
                'customer' => fn ($q) => $q->withTrashed(),
                'device' => fn ($q) => $q->withTrashed(),
                'warranty',
            ]);
            $allOrders->prepend($primaryOrder);
        }

        $activeOrders = $allOrders
            ->filter(fn (ServiceOrder $o) => ! in_array($o->status->value, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true))
            ->values();

        $pastOrders = $allOrders
            ->filter(fn (ServiceOrder $o) => in_array($o->status->value, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true))
            ->take(3)
            ->values();

        $activeBookings = OnlineBooking::with(['product' => fn ($q) => $q->withTrashed()])
            ->whereIn('customer_phone', $phoneVariants)
            ->whereIn('status', [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value])
            ->latest('id')
            ->take(5)
            ->get();

        if ($activeOrders->isEmpty() && $pastOrders->isEmpty() && $activeBookings->isEmpty()) {
            return "- Pelanggan baru / belum ada nota servis maupun booking aktif di database.\n"
                ."- Intent NLP: {$intent}";
        }

        $customerName = $allOrders->first()?->customer?->name
            ?? $activeBookings->first()?->customer_name
            ?? 'Pelanggan';

        $lines = [
            "- Pelanggan terdaftar: {$customerName} (No. WA: {$rawPhone})",
            "- Total unit servis AKTIF / BELUM DIAMBIL saat ini: {$activeOrders->count()} unit"
                .' (Berada di toko: '.$activeOrders->where('is_unit_left_at_store', true)->count().' unit)',
        ];

        if ($activeOrders->isNotEmpty()) {
            $totalKnownCost = 0.0;
            $totalDp = 0.0;
            $pendingEstimateCount = 0;

            $unitLines = [];
            foreach ($activeOrders as $idx => $o) {
                $unit = trim(($o->device?->brand ?? '').' '.($o->device?->model ?? '')) ?: ($o->device?->device_type ?? 'Perangkat');
                $dp = (float) ($o->down_payment ?? 0);
                $final = $o->final_cost !== null ? (float) $o->final_cost : null;
                $est = (float) ($o->estimated_cost ?? 0);
                $isCancelled = $o->status === ServiceStatus::CANCELLED;
                $activeCost = $isCancelled
                    ? (float) ($final ?? 0)
                    : (($final !== null && $final > 0) ? $final : $est);

                if ($activeCost > 0) {
                    $totalKnownCost += $activeCost;
                    $totalDp += $dp;
                    $rem = max(0, $activeCost - $dp);
                    $costText = 'Rp '.number_format($activeCost, 0, ',', '.').' (DP Rp '.number_format($dp, 0, ',', '.').', Sisa Rp '.number_format($rem, 0, ',', '.').')';
                } elseif ($isCancelled) {
                    $costText = 'Dibatalkan (Rp 0)';
                } else {
                    $pendingEstimateCount++;
                    $costText = 'Menunggu hasil cek teknisi';
                }

                $locText = $o->is_unit_left_at_store ? 'Di toko' : 'Dibawa pulang pelanggan';
                $notesPart = trim((string) ($o->technician_notes ?? '')) !== ''
                    ? ' | Catatan Teknisi: '.trim((string) $o->technician_notes)
                    : '';

                $unitLines[] = '  '.($idx + 1).". Nota {$o->order_number} | Unit: {$unit} | Keluhan: {$o->complaint} | Status: {$o->status->label()} | Biaya: {$costText} | Posisi: {$locText}{$notesPart}";
            }

            if ($totalKnownCost > 0) {
                $totalRemaining = max(0, $totalKnownCost - $totalDp);
                $pendingSuffix = $pendingEstimateCount > 0 ? " (+ {$pendingEstimateCount} unit belum ada estimasi)" : '';
                $lines[] = '- Total biaya gabungan unit yang sudah ada estimasi: Rp '.number_format($totalKnownCost, 0, ',', '.')
                    .' | Total DP: Rp '.number_format($totalDp, 0, ',', '.')
                    .' | Total Sisa: Rp '.number_format($totalRemaining, 0, ',', '.').$pendingSuffix;
            }

            $lines[] = '- DAFTAR SEMUA UNIT SERVIS AKTIF / BELUM DIAMBIL:';
            $lines = array_merge($lines, $unitLines);
        }

        if ($pastOrders->isNotEmpty()) {
            $lines[] = '- RIWAYAT UNIT TERAKHIR YANG SUDAH SELESAI/DIKEMBALIKAN:';
            foreach ($pastOrders as $o) {
                $unit = trim(($o->device?->brand ?? '').' '.($o->device?->model ?? '')) ?: 'Perangkat';
                $warrantyText = 'Tanpa garansi';
                if ($o->warranty) {
                    $wRaw = $o->warranty->status instanceof WarrantyStatus ? $o->warranty->status->value : (string) $o->warranty->status;
                    $wIsExpired = $wRaw === 'active'
                        && $o->warranty->end_date
                        && Carbon::parse($o->warranty->end_date)->startOfDay()->lt(today());
                    $wDisplay = $wIsExpired ? 'EXPIRED' : strtoupper($wRaw);
                    $wEnd = $o->warranty->end_date ? Carbon::parse($o->warranty->end_date)->translatedFormat('d M Y') : '-';
                    $warrantyText = "Garansi {$o->warranty->warranty_code} ({$wDisplay}, s/d {$wEnd})";
                }
                $lines[] = "  * Nota {$o->order_number} | Unit: {$unit} | Status: {$o->status->label()} | {$warrantyText}";
            }
        }

        if ($activeBookings->isNotEmpty()) {
            $lines[] = '- BOOKING LAPTOP ONLINE AKTIF:';
            foreach ($activeBookings as $b) {
                $lines[] = "  * {$b->booking_number} | Unit: ".($b->product?->name ?? 'Laptop')." | Status: {$b->status->label()}";
            }
        }

        $lines[] = '- ATURAN PENTING MULTI-UNIT:';
        $lines[] = '  * Jawab jumlah unit, status tiap unit, dan total biaya berdasarkan SEMUA unit pada daftar di atas (jangan hanya menyebut 1 unit jika pelanggan punya lebih dari 1 unit).';
        $lines[] = '  * Untuk unit berposisi "Di toko", JANGAN menyuruh pelanggan membawa unit ke toko lagi.';
        $lines[] = "- Intent NLP: {$intent}";

        return implode("\n", $lines);
    }

    protected function handleGenerative(ChatLog $chatLog, ?ServiceOrder $serviceOrder, string $rawPhone, array $history, string $source, string $intent = 'lainnya', ?string $overrideMessage = null): void
    {
        $originalMessage = ($overrideMessage !== null && trim($overrideMessage) !== '')
            ? trim($overrideMessage)
            : (string) $chatLog->message;
        $systemContext = self::buildCustomerContext($rawPhone, $serviceOrder, $intent);

        // Pass history, system context & verified caller phone ke constructor
        $csAgent = new CustomerService($history, $systemContext, $rawPhone, false);

        // HANYA kirim pesan asli pelanggan (tanpa tambahan instruksi kaku)
        $responseObj = $csAgent->prompt($originalMessage);
        $aiResponse = (string) $responseObj;

        // Ambil token asli dari provider SDK bila tersedia; fallback estimasi akurat tanpa double-count $systemContext
        $sdkPromptTokens = (int) ($responseObj->usage->promptTokens ?? 0);
        $sdkCompletionTokens = (int) ($responseObj->usage->completionTokens ?? 0);
        $csPromptTokens = $sdkPromptTokens > 0
            ? $sdkPromptTokens
            : (int) ceil(str_word_count((string) $csAgent->instructions().' '.$originalMessage.' '.json_encode($history)) * 1.5);
        $csCompletionTokens = $sdkCompletionTokens > 0
            ? $sdkCompletionTokens
            : (int) ceil(str_word_count($aiResponse) * 1.5);

        // Update token dari pipeline sblmnya jika ada
        $existingPrompt = $chatLog->llm_prompt_tokens ?? 0;
        $existingCompletion = $chatLog->llm_completion_tokens ?? 0;

        $resolvedBy = 'llm_model';
        $chatLog->update([
            'resolved_by' => $resolvedBy,
            'handling_status' => 'processed',
            'final_intent' => $intent,
            'llm_raw_response' => ['text' => $aiResponse],
            'llm_prompt_tokens' => $existingPrompt + $csPromptTokens,
            'llm_completion_tokens' => $existingCompletion + $csCompletionTokens,
        ]);

        WaGateway::sendMessage($rawPhone, $aiResponse."\n\n".WaGateway::SIGNATURE_AI, $serviceOrder?->id, 'llm_cs_reply', 'AI Customer Servis', $resolvedBy);
    }

    public function triggerHumanHandoff(ChatLog $chatLog, string $rawPhone, ?ServiceOrder $serviceOrder, string $alasan): void
    {
        $balasan = 'Maaf Kak, pesan Anda akan segera ditangani langsung oleh Admin toko kami. Mohon tunggu sebentar ya. 🙏';
        WaGateway::sendMessage($rawPhone, $balasan."\n\n".WaGateway::SIGNATURE_SYSTEM, $serviceOrder?->id, 'human_handoff_trigger', 'System');

        $chatLog->update([
            'resolved_by' => 'system',
            'handling_status' => 'handoff_triggered',
            'final_intent' => $chatLog->final_intent ?? 'lainnya',
            'llm_raw_response' => ['error' => $alasan],
        ]);

        try {
            $admins = User::where('is_active', true)
                ->where(function ($q) {
                    $q->whereHas('roles', fn ($qr) => $qr->where('name', 'administrator'))
                        ->orWhereHas('roles.permissions', fn ($qp) => $qp->where('name', 'chat.manage'))
                        ->orWhereHas('permissions', fn ($qp) => $qp->where('name', 'chat.manage'));
                })
                ->get();

            if ($admins->isNotEmpty()) {
                Notification::send($admins, new RequiresHumanAttention($chatLog));
            }

            event(new ChatRequiresHuman($chatLog));
        } catch (\Throwable $e) {
            Log::warning('Gagal mengirim notifikasi human handoff: '.$e->getMessage());
        }
    }
}
