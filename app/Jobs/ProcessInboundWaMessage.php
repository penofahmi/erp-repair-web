<?php

namespace App\Jobs;

use App\Events\ChatRequiresHuman;
use App\Models\ChatLog;
use App\Models\ServiceOrder;
use App\Models\User;
use App\Notifications\RequiresHumanAttention;
use App\Services\Ai\ChatbotPipeline;
use App\Services\Ai\IntentHandler;
use App\Services\WaGateway;
use Illuminate\Bus\Queueable;
use Illuminate\Contracts\Queue\ShouldQueue;
use Illuminate\Foundation\Bus\Dispatchable;
use Illuminate\Queue\InteractsWithQueue;
use Illuminate\Queue\SerializesModels;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;

class ProcessInboundWaMessage implements ShouldQueue
{
    use Dispatchable, InteractsWithQueue, Queueable, SerializesModels;

    public $timeout = 80;

    public $tries = 1;

    public function __construct(
        public ChatLog $chatLog,
        public ?ServiceOrder $serviceOrder,
        public string $rawPhone
    ) {}

    /**
     * @return array<int, string>
     */
    private function phoneVariants(): array
    {
        $digits = preg_replace('/\D+/', '', $this->rawPhone) ?? '';
        $variants = [$this->rawPhone];
        if (str_starts_with($digits, '62')) {
            $variants[] = $digits;
            $variants[] = '0'.substr($digits, 2);
        } elseif (str_starts_with($digits, '0')) {
            $variants[] = $digits;
            $variants[] = '62'.substr($digits, 1);
        }

        return array_values(array_unique(array_filter($variants)));
    }

    /**
     * @param  array<int, int>  $excludeIds
     */
    private function getChatHistory(array $excludeIds = []): array
    {
        $query = ChatLog::whereIn('phone', $this->phoneVariants())
            ->where('id', '<', $this->chatLog->id);

        if (! empty($excludeIds)) {
            $query->whereNotIn('id', $excludeIds);
        }

        $logs = $query
            ->latest('id')
            ->take(6)
            ->get()
            ->reverse();

        $history = [];
        foreach ($logs as $log) {
            // Bersihkan signature (format baru maupun legacy) dari history agar LLM tidak menirunya
            $cleanMsg = WaGateway::stripSignature((string) $log->message);
            $history[] = [
                'role' => $log->direction === 'inbound' ? 'user' : 'assistant',
                'content' => trim($cleanMsg),
            ];
        }

        return $history;
    }

    public function handle(ChatbotPipeline $pipeline, IntentHandler $handler): void
    {
        $this->chatLog->refresh();

        // Jika pesan ini sudah diproses atau digabung oleh job burst yang lebih baru, lewati.
        if ($this->chatLog->handling_status !== 'analyzing') {
            return;
        }

        // ==========================================
        // [THESIS: TRAILING-EDGE MESSAGE DEBOUNCING]
        // Jika pelanggan masih mengetik pesan lanjutan (ada inbound baru dgn ID > chatLog ini),
        // job ini berhenti diam-diam agar job pesan terakhir yang memproses semuanya sekaligus.
        // ==========================================
        $latestCachedId = Cache::get("wa_debounce_latest:{$this->rawPhone}");
        if (is_numeric($latestCachedId) && (int) $latestCachedId > $this->chatLog->id) {
            return;
        }

        $hasNewerPendingInDb = ChatLog::where('phone', $this->rawPhone)
            ->where('direction', 'inbound')
            ->where('id', '>', $this->chatLog->id)
            ->where('handling_status', 'analyzing')
            ->where('created_at', '>=', now()->subMinutes(2))
            ->exists();

        if ($hasNewerPendingInDb) {
            return;
        }

        // Kumpulkan seluruh pesan beruntun (burst) yang masih berstatus 'analyzing' hingga pesan ini
        $pendingBurst = ChatLog::where('phone', $this->rawPhone)
            ->where('direction', 'inbound')
            ->where('handling_status', 'analyzing')
            ->where('id', '<=', $this->chatLog->id)
            ->where('created_at', '>=', now()->subMinutes(2))
            ->orderBy('id')
            ->get();

        if ($pendingBurst->isEmpty()) {
            $pendingBurst = collect([$this->chatLog]);
        }

        $burstIds = $pendingBurst->pluck('id')->map(fn ($id) => (int) $id)->all();
        $earlierBurstIds = array_values(array_filter($burstIds, fn (int $id) => $id !== (int) $this->chatLog->id));

        // ==========================================
        // [THESIS: HYBRID INTENT RECOGNITION - FSM MUTE STATE]
        // CEK JEDA AI (MUTE) JIKA ADMIN SEDANG AKTIF INTERVENSI
        // ==========================================

        $phoneVariants = $this->phoneVariants();

        // 1. Cek apakah ada permintaan Handoff yang belum dibalas Admin
        $latestHandoffRequest = ChatLog::whereIn('phone', $phoneVariants)
            ->where('direction', 'inbound')
            ->where('handling_status', 'handoff_triggered')
            ->where('created_at', '>=', now()->subMinutes(15))
            ->latest()
            ->first();

        if ($latestHandoffRequest) {
            $adminRepliedSinceHandoff = ChatLog::whereIn('phone', $phoneVariants)
                ->where('direction', 'outbound')
                ->whereNotIn('sender_name', ['System', 'AI Customer Servis'])
                ->where('created_at', '>=', $latestHandoffRequest->created_at)
                ->exists();

            if (! $adminRepliedSinceHandoff) {
                // Mute seluruh pesan dalam burst ini karena menunggu balasan Admin
                ChatLog::whereIn('id', $burstIds)->update([
                    'resolved_by' => 'system',
                    'handling_status' => 'muted_waiting_for_admin',
                ]);
                Log::info("AI di-mute untuk nomor {$this->rawPhone} karena sedang menunggu balasan Admin dari Handoff sebelumnya.");

                return;
            }
        }

        // 2. Cari pesan outbound terakhir yang dikirim oleh Admin dalam 15 menit terakhir
        $recentAdminReply = ChatLog::whereIn('phone', $phoneVariants)
            ->where('direction', 'outbound')
            ->whereNotIn('sender_name', ['System', 'AI Customer Servis'])
            ->where('created_at', '>=', now()->subMinutes(15))
            ->exists();

        if ($recentAdminReply) {
            // Admin sedang menangani chat ini, AI diam saja
            ChatLog::whereIn('id', $burstIds)->update([
                'resolved_by' => 'human',
                'handling_status' => 'muted_due_to_admin_activity',
            ]);
            Log::info("AI di-mute untuk nomor {$this->rawPhone} karena ada aktivitas Admin dalam 15 menit terakhir.");

            return;
        }

        // ==========================================
        // [THESIS: BURST AGGREGATION]
        // Gabungkan seluruh pesan putus-putus dalam 1 konteks teks utuh di memori,
        // sambil menjaga bubble asli di DB tetap terpisah & rapi di WhatsApp Mini.
        // ==========================================
        $combinedMessage = $pendingBurst
            ->pluck('message')
            ->map(fn ($msg) => trim((string) $msg))
            ->filter()
            ->implode("\n");

        if ($combinedMessage === '') {
            $combinedMessage = (string) $this->chatLog->message;
        }

        // Klaim pesan utama secara atomik agar job susulan tidak memproses ulang pesan yang sedang berjalan di LLM
        $claimed = ChatLog::whereKey($this->chatLog->id)
            ->where('handling_status', 'analyzing')
            ->update(['handling_status' => 'processing']);

        if ($claimed === 0) {
            return;
        }

        if (! empty($earlierBurstIds)) {
            ChatLog::whereIn('id', $earlierBurstIds)->update([
                'resolved_by' => 'system',
                'handling_status' => 'merged_into_burst',
                'final_intent' => 'merged',
            ]);
        }

        // ==========================================
        // [THESIS: TAHAP 1 - JALANKAN PIPELINE AI HIBRIDA]
        // Menerapkan NLP engine (FastAPI/FastText/SVM) sebagai lapis pertama.
        // Jika alpha < 0.75, memicu mekanisme Fallback ke LLM (Groq API).
        // ==========================================
        $result = $pipeline->process($this->chatLog, $combinedMessage);

        // ==========================================
        // [THESIS: TAHAP 2 - DELEGASIKAN TINDAKAN KE HANDLER]
        // FSM mengeksekusi transisi status servis (Update Deterministik)
        // berdasarkan parameter niat operasional yang terklasifikasi.
        // ==========================================
        $history = $this->getChatHistory($burstIds);

        // Simpan token LLM jika ada (misal dari Fallback LLM)
        if (isset($result['tokens']) && ! empty($result['tokens'])) {
            $this->chatLog->update([
                'llm_prompt_tokens' => $result['tokens']['prompt'] ?? 0,
                'llm_completion_tokens' => $result['tokens']['completion'] ?? 0,
            ]);
        }

        $handler->handle(
            $result['intent'],
            $this->chatLog,
            $this->serviceOrder,
            $this->rawPhone,
            $history,
            $result['source'],
            $combinedMessage
        );
    }

    /**
     * Handle a job failure.
     */
    public function failed(\Throwable $exception): void
    {
        Log::error('Job ProcessInboundWaMessage Gagal/Timeout: '.$exception->getMessage());

        // Jangan biarkan status menggantung di 'analyzing'
        $this->chatLog->update([
            'resolved_by' => 'system',
            'handling_status' => 'handoff_triggered',
            'final_intent' => 'lainnya',
            'llm_raw_response' => ['error' => 'Sistem AI (Groq) kehabisan waktu atau gagal memproses.'],
        ]);

        // Kirim pesan fallback ke pelanggan agar tidak menggantung dalam diam
        try {
            $fallbackMsg = "Maaf Kak, pesan Anda sedang kami teruskan langsung ke Admin toko kami. Mohon tunggu sebentar ya. 🙏\n\n".WaGateway::SIGNATURE_SYSTEM;
            WaGateway::sendMessage($this->rawPhone, $fallbackMsg, $this->serviceOrder?->id, 'human_handoff_trigger', 'System');
        } catch (\Throwable $waErr) {
            Log::warning('Gagal mengirim pesan fallback WA pada failed(): '.$waErr->getMessage());
        }

        // Beritahu Admin/petugas aktif yang berwenang membalas chat (aman jika Reverb offline)
        try {
            $admins = User::where('is_active', true)
                ->where(function ($q) {
                    $q->whereHas('roles', fn ($qr) => $qr->where('name', 'administrator'))
                        ->orWhereHas('roles.permissions', fn ($qp) => $qp->where('name', 'chat.manage'))
                        ->orWhereHas('permissions', fn ($qp) => $qp->where('name', 'chat.manage'));
                })
                ->get();

            if ($admins->isNotEmpty()) {
                Notification::send($admins, new RequiresHumanAttention($this->chatLog));
            }
            event(new ChatRequiresHuman($this->chatLog));
        } catch (\Throwable $notifyErr) {
            Log::warning('Gagal broadcast notifikasi human handoff pada failed(): '.$notifyErr->getMessage());
        }
    }
}
