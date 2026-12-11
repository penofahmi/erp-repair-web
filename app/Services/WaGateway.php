<?php

namespace App\Services;

use App\Models\ChatLog;
use App\Models\ServiceOrder;
use App\Models\StoreSetting;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Log;

class WaGateway
{
    public const SIGNATURE_SYSTEM = '_— Sistem Otomatis_';

    public const SIGNATURE_AI = '_— Asisten AI_';

    public static function adminSignature(?User $user): string
    {
        $fullName = trim((string) ($user?->name ?? 'Admin'));
        $words = preg_split('/\s+/', $fullName) ?: ['Admin'];
        $initials = count($words) >= 2
            ? strtoupper(substr($words[0], 0, 1).substr(end($words), 0, 1))
            : strtoupper(substr($words[0], 0, 1));

        return "_— Admin ({$initials})_";
    }

    /**
     * Hapus tanda tangan bot/sistem/admin (format baru maupun legacy) sebelum masuk ke history LLM.
     */
    public static function stripSignature(string $message): string
    {
        $cleaned = preg_replace(
            '/\n{1,2}(?:_—\s*(?:Sistem Otomatis|Asisten AI|Admin\s*\([^)]+\))_|-(?:System|CS|[A-Z]{1,3}))\s*$/u',
            '',
            trim($message)
        );

        return trim((string) ($cleaned ?? $message));
    }

    private static function getBaseUrl(): string
    {
        return rtrim((string) config('services.wa_gateway.url'), '/');
    }

    private static function getToken(): string
    {
        return (string) config('services.wa_gateway.token');
    }

    private static function getStoreName(): string
    {
        return Cache::remember('store_name', 3600, function () {
            return StoreSetting::first()?->store_name ?: 'Anugerah Computer';
        });
    }

    protected static function normalizePhone(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?? '';
        if ($digits === '') {
            return trim($phone);
        }
        if (str_starts_with($digits, '0')) {
            return '62'.substr($digits, 1);
        }
        if (str_starts_with($digits, '8')) {
            return '62'.$digits;
        }

        return $digits;
    }

    protected static function recordOutboundChatLog(array $attributes): void
    {
        $waMessageId = isset($attributes['wa_message_id']) && is_string($attributes['wa_message_id']) && trim($attributes['wa_message_id']) !== ''
            ? trim($attributes['wa_message_id'])
            : null;
        $attributes['wa_message_id'] = $waMessageId;

        try {
            if ($waMessageId !== null) {
                $existing = ChatLog::where('wa_message_id', $waMessageId)->first();
                if ($existing) {
                    $existing->update([
                        'service_order_id' => $attributes['service_order_id'] ?? $existing->service_order_id,
                        'sender_name' => $attributes['sender_name'] ?? $existing->sender_name,
                        'resolved_by' => $attributes['resolved_by'] ?? $existing->resolved_by,
                        'handling_status' => $attributes['handling_status'] ?? $existing->handling_status,
                    ]);

                    return;
                }
            }

            ChatLog::create($attributes);
        } catch (\Throwable $e) {
            Log::warning('Baileys API - Pesan terkirim tetapi gagal mencatat ChatLog: '.$e->getMessage(), [
                'phone' => $attributes['phone'] ?? null,
                'wa_message_id' => $waMessageId,
            ]);
        }
    }

    public static function sendDocument(string $phone, string $caption, string $pdfUrl, string $filename, ?int $serviceOrderId = null, string $intent = 'notification'): bool
    {
        $endpoint = self::getBaseUrl().'/send-document';
        $normalizedPhone = self::normalizePhone($phone);

        try {
            $response = Http::withHeaders(['X-Token' => self::getToken()])
                ->timeout(20)
                ->post($endpoint, [
                    'phone' => $normalizedPhone,
                    'caption' => $caption,
                    'document' => $pdfUrl,
                    'filename' => $filename,
                ]);

            if ($response->successful()) {
                $data = $response->json();

                // API Baileys mungkin mereturn HTTP 200 meskipun WA belum Scan QR.
                if (isset($data['status']) && $data['status'] === false) {
                    Log::warning('Baileys API - Terhubung tapi WA belum Scan QR (Kirim Dokumen).', $data);

                    return false;
                }

                self::recordOutboundChatLog([
                    'service_order_id' => $serviceOrderId,
                    'phone' => $normalizedPhone,
                    'wa_message_id' => $data['messageId'] ?? null,
                    'sender_name' => 'System',
                    'message_type' => 'document',
                    'direction' => 'outbound',
                    'message' => '[Dokumen PDF] '.$caption,
                    'resolved_by' => 'system',
                    'final_intent' => null,
                    'handling_status' => $intent,
                ]);

                return true;
            }

            Log::error('Baileys API - HTTP Error Kirim Dokumen', [
                'status' => $response->status(),
                'phone' => $phone,
                'document_url' => $pdfUrl,
                'body' => $response->body(),
            ]);

            return false;
        } catch (\Throwable $e) {
            Log::error('Baileys API - Gagal Kirim Dokumen: '.$e->getMessage(), [
                'phone' => $phone,
                'document_url' => $pdfUrl,
            ]);

            return false;
        }
    }

    protected static function buildReceiptMessage(ServiceOrder $order, bool $withPdfAttachment = true): string
    {
        $order->loadMissing([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
        ]);

        $storeName = self::getStoreName();
        $customerName = $order->customer?->name ?? 'Pelanggan';
        $deviceName = trim(($order->device?->brand ?? '').' '.($order->device?->model ?? '')) ?: ($order->device?->device_type ?? 'Perangkat');
        $dp = (float) ($order->down_payment ?? 0);
        $est = (float) ($order->estimated_cost ?? 0);

        $detailLines = [];
        if ($order->complaint) {
            $detailLines[] = "Keluhan: {$order->complaint}";
        }
        if ($est > 0) {
            $detailLines[] = 'Estimasi Biaya: *Rp '.number_format($est, 0, ',', '.').'*';
        }
        if ($dp > 0) {
            $detailLines[] = 'DP Diterima: *Rp '.number_format($dp, 0, ',', '.').'*';
        }

        $detailBlock = ! empty($detailLines) ? "\n".implode("\n", $detailLines)."\n" : "\n";
        $attachmentNote = $withPdfAttachment
            ? "\nBerikut lampiran tanda terima unit perbaikan dalam format PDF."
            : "\nSimpan pesan ini sebagai bukti pendaftaran servis Anda.";

        return "Halo Kak *{$customerName}*,\n\n"
            ."Unit *{$deviceName}* telah berhasil didaftarkan di *{$storeName}* dengan No. Nota: *{$order->order_number}*."
            ."{$detailBlock}{$attachmentNote}\n\n"
            ."Terima kasih banyak atas kepercayaan Anda.\n\n".self::SIGNATURE_SYSTEM;
    }

    public static function sendReceiptWithPdf(ServiceOrder $order, string $pdfUrl): bool
    {
        $order->loadMissing(['customer' => fn ($q) => $q->withTrashed()]);
        $phone = $order->customer?->phone;
        if (! $phone) {
            return false;
        }

        $message = self::buildReceiptMessage($order, true);

        return self::sendDocument(
            $phone,
            $message,
            $pdfUrl,
            "TandaTerima-{$order->order_number}.pdf",
            $order->id,
            'send_receipt'
        );
    }

    public static function sendReceiptTextFallback(ServiceOrder $order): bool
    {
        $order->loadMissing(['customer' => fn ($q) => $q->withTrashed()]);
        $phone = $order->customer?->phone;
        if (! $phone) {
            return false;
        }

        $message = self::buildReceiptMessage($order, false);

        return self::sendMessage(
            $phone,
            $message,
            $order->id,
            'send_receipt',
            'System'
        );
    }

    public static function sendOffer(ServiceOrder $order): bool
    {
        $order->loadMissing([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
        ]);

        $phone = $order->customer?->phone;
        if (! $phone) {
            return false;
        }

        $customerName = $order->customer?->name ?? 'Pelanggan';
        $deviceName = trim(($order->device?->brand ?? '').' '.($order->device?->model ?? '')) ?: 'Perangkat';
        $formattedCost = 'Rp '.number_format((float) ($order->estimated_cost ?? 0), 0, ',', '.');
        $notesBlock = trim((string) ($order->technician_notes ?? '')) !== ''
            ? "\nCatatan teknisi: *".trim((string) $order->technician_notes).'*'
            : '';

        $message = "Halo Kak *{$customerName}*,\n\n"
            ."Untuk perbaikan unit *{$deviceName}* (Nota: *{$order->order_number}*), estimasi biaya perbaikannya sebesar *{$formattedCost}*.{$notesBlock}\n\n"
            ."Apakah Anda *Setuju* untuk melanjutkan perbaikan dengan biaya tersebut?\n\nTerima kasih.\n\n".self::SIGNATURE_SYSTEM;

        return self::sendMessage($phone, $message, $order->id, 'send_offer', 'System');
    }

    public static function sendMessage(string $phone, string $message, ?int $serviceOrderId = null, string $intent = 'notification', string $senderName = 'System', string $resolvedBy = 'system'): bool
    {
        $endpoint = self::getBaseUrl().'/send-message';
        $normalizedPhone = self::normalizePhone($phone);

        try {
            $response = Http::withHeaders(['X-Token' => self::getToken()])
                ->timeout(15)
                ->post($endpoint, [
                    'phone' => $normalizedPhone,
                    'message' => $message,
                ]);

            if ($response->successful()) {
                $data = $response->json();

                // API Baileys mungkin mereturn HTTP 200 meskipun WA belum Scan QR.
                if (isset($data['status']) && $data['status'] === false) {
                    Log::warning('Baileys API - Terhubung tapi WA belum Scan QR (Kirim Pesan).', $data);

                    return false;
                }

                self::recordOutboundChatLog([
                    'service_order_id' => $serviceOrderId,
                    'phone' => $normalizedPhone,
                    'wa_message_id' => $data['messageId'] ?? null,
                    'sender_name' => $senderName,
                    'message_type' => 'text',
                    'direction' => 'outbound',
                    'message' => $message,
                    'resolved_by' => $resolvedBy,
                    'final_intent' => null,
                    'handling_status' => $intent,
                ]);

                return true;
            }

            Log::error('Baileys API - HTTP Error Kirim Pesan', [
                'status' => $response->status(),
                'phone' => $phone,
                'body' => $response->body(),
            ]);

            return false;
        } catch (\Throwable $e) {
            Log::error('Baileys API - Gagal Send Message: '.$e->getMessage(), [
                'phone' => $phone,
            ]);

            return false;
        }
    }

    public static function sendStatusUpdate(ServiceOrder $order): bool
    {
        $order->loadMissing([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
        ]);

        $phone = $order->customer?->phone;
        if (! $phone) {
            return false;
        }

        $customerName = $order->customer?->name ?? 'Pelanggan';
        $deviceName = trim(($order->device?->brand ?? '').' '.($order->device?->model ?? '')) ?: 'Perangkat';
        $orderNumber = $order->order_number;
        $note = trim((string) ($order->technician_notes ?? ''));

        $message = "Halo Kak *{$customerName}*,\nBerikut adalah update untuk unit *{$deviceName}* (Nota: *{$orderNumber}*):\n\n";

        if ($note !== '') {
            $message .= "Catatan teknisi: *{$note}*\n\n";
        }

        switch ($order->status->value) {
            case 'approved':
            case 'in_progress':
                $message .= 'Unit Kakak saat ini *sedang dalam proses pengerjaan* oleh teknisi kami.';
                break;
            case 'completed':
                $cost = (float) ($order->final_cost > 0 ? $order->final_cost : ($order->estimated_cost ?? 0));
                $dp = (float) ($order->down_payment ?? 0);
                $remaining = max(0, $cost - $dp);
                $formattedCost = 'Rp '.number_format($cost, 0, ',', '.');
                $message .= "Perbaikan unit Kakak *TELAH SELESAI* dan sudah bisa diambil di toko.\nTotal Biaya: *{$formattedCost}*";
                if ($dp > 0) {
                    $message .= "\nDP Awal: Rp ".number_format($dp, 0, ',', '.')
                        ."\nSisa Pelunasan: *Rp ".number_format($remaining, 0, ',', '.').'*';
                }
                break;
            case 'cancelled':
                $message .= 'Perbaikan unit Kakak *DIBATALKAN*. Silakan ambil unit Anda di toko.';
                break;
            default:
                $message .= 'Status unit Kakak saat ini: *'.$order->status->label().'*';
                break;
        }

        $message .= "\n\n".self::SIGNATURE_SYSTEM;

        return self::sendMessage($phone, $message, $order->id, 'status_update', 'System');
    }

    public static function getHandoverMessage(ServiceOrder $order, string $status, bool $isWarrantyClaim = false, int $warrantyDays = 0, ?string $warrantyCode = null): string
    {
        $order->loadMissing([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
        ]);

        $storeName = self::getStoreName();
        $customerName = $order->customer?->name ?? 'Pelanggan';
        $deviceName = trim(($order->device?->brand ?? '').' '.($order->device?->model ?? '')) ?: 'Perangkat';

        if ($status === 'returned') {
            return "Halo Kak *{$customerName}*,\n\nUnit *{$deviceName}* (Nota: *{$order->order_number}*) telah Anda ambil kembali (Status: Batal Servis).\n\nTerima kasih telah berkunjung ke {$storeName}. Jika butuh bantuan di lain waktu, jangan ragu untuk menghubungi kami. 🙏\n\n".self::SIGNATURE_SYSTEM;
        }

        if ($warrantyDays > 0) {
            $endDate = now()->addDays($warrantyDays)->translatedFormat('d M Y');

            return "Terima kasih Kak *{$customerName}* telah mempercayakan perbaikan unit *{$deviceName}* (Nota: *{$order->order_number}*) di {$storeName}.\n\n"
                ."Unit Anda telah diserahkan dan masa garansi perbaikan aktif selama {$warrantyDays} hari hingga *{$endDate}*.\n"
                ."Kode Garansi: *{$warrantyCode}*\n\n"
                ."Harap simpan pesan ini sebagai bukti garansi. Semoga unitnya awet selalu! 🙏\n\n".self::SIGNATURE_SYSTEM;
        }

        if ($isWarrantyClaim) {
            return "Halo Kak *{$customerName}*,\n\n"
                ."Unit *{$deviceName}* untuk klaim garansi (Nota: *{$order->order_number}*) telah selesai diperbaiki dan diserahkan kembali. Semoga unitnya awet dan dapat digunakan dengan lancar! Jika ada keluhan lain, jangan ragu untuk menghubungi kami. 🙏\n\n".self::SIGNATURE_SYSTEM;
        }

        return "Terima kasih Kak *{$customerName}* telah mempercayakan perbaikan unit *{$deviceName}* (Nota: *{$order->order_number}*) di {$storeName}.\n\n"
            ."Unit Anda telah diserahkan. Semoga unitnya awet dan dapat digunakan dengan lancar kembali! Jika ada keluhan lain, jangan ragu untuk menghubungi kami. 🙏\n\n".self::SIGNATURE_SYSTEM;
    }

    /**
     * [FSM STATE OVERRIDE]
     * Mengirim pesan manual dari Admin/Staff dengan menyematkan tanda tangan Admin (Nama Depan).
     */
    public static function sendManualMessage(string $phone, string $rawMessage, ?User $user, ?int $serviceOrderId = null): bool
    {
        $finalMessage = trim($rawMessage)."\n\n".self::adminSignature($user);

        return self::sendMessage(
            $phone,
            $finalMessage,
            $serviceOrderId,
            'manual_reply',
            'Admin (Via Web)',
            'human'
        );
    }
}
