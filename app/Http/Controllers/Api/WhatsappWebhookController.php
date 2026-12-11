<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Jobs\ProcessInboundWaMessage;
use App\Models\ChatLog;
use App\Models\ServiceOrder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class WhatsappWebhookController extends Controller
{
    /**
     * [THESIS: WHATSAPP GATEWAY INTEGRATION & MICROSERVICES]
     * Webhook utama yang bertindak sebagai Listener/Penangkap Kueri dari peladen Node.js (Baileys).
     * Entry point untuk arsitektur Microservices.
     */
    public function handle(Request $request): JsonResponse
    {
        try {
            $expectedToken = (string) config('services.wa_gateway.token', '');
            $providedToken = (string) $request->header('X-Token', '');

            if ($expectedToken === '' || ! hash_equals($expectedToken, $providedToken)) {
                return response()->json(['error' => 'Unauthorized Access'], 401);
            }

            if (! is_string($request->input('phone')) || trim((string) $request->input('phone')) === '') {
                return response()->json(['error' => 'Invalid phone payload'], 422);
            }

            if ($request->input('message') !== null && ! is_string($request->input('message'))) {
                return response()->json(['error' => 'Invalid message payload'], 422);
            }

            $rawPhoneInput = (string) $request->input('phone');
            $jidStripped = explode('@', $rawPhoneInput)[0];
            $jidStripped = explode(':', $jidStripped)[0];
            $digits = preg_replace('/\D+/', '', $jidStripped) ?? '';

            if ($digits === '' || strlen($digits) > 25) {
                return response()->json(['error' => 'Invalid phone format'], 422);
            }

            if (str_starts_with($digits, '0')) {
                $rawPhone = '62'.substr($digits, 1);
            } elseif (str_starts_with($digits, '8')) {
                $rawPhone = '62'.$digits;
            } else {
                $rawPhone = $digits;
            }

            $originalMessage = trim((string) $request->input('message', ''));
            $isFromMe = $request->boolean('isFromMe');
            $rawMessageId = is_string($request->input('id')) ? trim($request->input('id')) : '';
            $waMessageId = $rawMessageId !== '' ? mb_substr($rawMessageId, 0, 100) : null;
            $rawType = is_string($request->input('type')) ? trim($request->input('type')) : '';
            $messageType = $rawType !== '' ? mb_substr($rawType, 0, 30) : 'text';
            $rawPushName = is_string($request->input('pushName')) ? trim($request->input('pushName')) : '';
            $pushName = $rawPushName !== '' ? mb_substr($rawPushName, 0, 100) : null;

            // Cegah error Duplicate Entry jika pesan outbound/inbound dengan wa_message_id yang sama dipantulkan ulang oleh Baileys
            if ($waMessageId && ChatLog::where('wa_message_id', $waMessageId)->exists()) {
                return response()->json(['status' => 'ignored_duplicate'], 200);
            }

            // ==========================================
            // [THESIS: ECHO CANCELLATION MECHANISM]
            // Memitigasi anomali sistem berupa pantulan pesan (Echo Loop)
            // saat sistem membaca pesan outbound-nya sendiri sebagai inbound.
            // ==========================================
            if ($isFromMe) {
                $isEcho = ChatLog::where('phone', $rawPhone)
                    ->where('direction', 'outbound')
                    ->whereIn('sender_name', ['System', 'AI Customer Servis', 'Admin (Via Web)', 'Admin (Tes Gateway)'])
                    ->where(function ($q) use ($originalMessage) {
                        $q->where('message', $originalMessage)
                            ->orWhere('message', '[Dokumen PDF] '.$originalMessage);
                    })
                    ->where('created_at', '>=', now()->subSeconds(15))
                    ->exists();

                if ($isEcho) {
                    return response()->json(['status' => 'ignored_echo'], 200);
                }
            }

            $searchPhone = str_starts_with($rawPhone, '62') ? '0'.substr($rawPhone, 2) : $rawPhone;

            $serviceOrder = ServiceOrder::whereHas('customer', function ($query) use ($rawPhone, $searchPhone) {
                $query->where('phone', $rawPhone)->orWhere('phone', $searchPhone);
            })
                ->whereNotIn('status', ['completed', 'taken', 'cancelled', 'returned'])
                ->orderByRaw("CASE WHEN status = 'waiting_approval' THEN 0 ELSE 1 END")
                ->latest()
                ->first();

            // ChatLog::booted() otomatis mem-broadcast NewChatMessage pada event `created`
            $chatLog = ChatLog::create([
                'service_order_id' => $serviceOrder?->id,
                'phone' => $rawPhone,
                'wa_message_id' => $waMessageId,
                'sender_name' => $isFromMe ? 'Admin (Via HP)' : ($pushName ?: 'Pelanggan'),
                'message_type' => $messageType ?: 'text',
                'direction' => $isFromMe ? 'outbound' : 'inbound',
                'message' => $originalMessage,
                'resolved_by' => $isFromMe ? 'human' : 'pending',
                'final_intent' => null, // Intent murni belum dianalisis
                'handling_status' => $isFromMe ? 'manual_reply' : 'analyzing',
            ]);

            if (! $isFromMe) {
                // [THESIS: ORCHESTRATOR EVENT DRIVEN + TRAILING-EDGE MESSAGE DEBOUNCING]
                // Catat ID pesan terakhir untuk nomor ini & tunda eksekusi AI beberapa detik
                // agar pesan beruntun (burst messaging) digabung menjadi 1 konteks utuh.
                $debounceSeconds = max(0, (int) config('services.wa_gateway.debounce_seconds', 5));
                Cache::put("wa_debounce_latest:{$rawPhone}", $chatLog->id, now()->addMinutes(2));

                $job = ProcessInboundWaMessage::dispatch($chatLog, $serviceOrder, $rawPhone);
                if ($debounceSeconds > 0) {
                    $job->delay(now()->addSeconds($debounceSeconds));
                }
            }

            return response()->json(['status' => 'success'], 200);

        } catch (\Throwable $e) {
            Log::error('Webhook Error: '.$e->getMessage());

            return response()->json(['status' => 'error_recorded'], 200);
        }
    }
}
