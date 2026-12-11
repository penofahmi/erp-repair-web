<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\ChatLog;
use App\Models\ServiceOrder;
use App\Services\WaGateway;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChatController extends Controller
{
    use ApiResponse;

    /**
     * Daftar 30 kontak WhatsApp terbaru beserta jumlah pesan belum ditangani (unread_count).
     */
    public function contacts(): JsonResponse
    {
        $rawGroups = ChatLog::select('phone')
            ->selectRaw('MAX(id) as latest_id')
            ->selectRaw('MAX(created_at) as last_activity')
            ->selectRaw("MAX(CASE WHEN direction = 'outbound' THEN id ELSE 0 END) as last_outbound_id")
            ->groupBy('phone')
            ->orderByDesc('last_activity')
            ->take(100)
            ->get();

        if ($rawGroups->isEmpty()) {
            return $this->successResponse([], 'Belum ada riwayat chat.');
        }

        $normalize = static function (string $phone): string {
            $digits = preg_replace('/\D+/', '', $phone) ?? '';
            if (str_starts_with($digits, '0')) {
                return '62'.substr($digits, 1);
            }
            if (str_starts_with($digits, '8')) {
                return '62'.$digits;
            }

            return $digits !== '' ? $digits : $phone;
        };

        $canonicalGroups = [];
        foreach ($rawGroups as $row) {
            $c62 = $normalize((string) $row->phone);
            if (! isset($canonicalGroups[$c62])) {
                $canonicalGroups[$c62] = [
                    'phone' => $c62,
                    'raw_phones' => [$row->phone],
                    'latest_id' => (int) $row->latest_id,
                    'last_activity' => $row->last_activity,
                    'last_outbound_id' => (int) $row->last_outbound_id,
                ];
            } else {
                $canonicalGroups[$c62]['raw_phones'][] = $row->phone;
                if ((int) $row->latest_id > $canonicalGroups[$c62]['latest_id']) {
                    $canonicalGroups[$c62]['latest_id'] = (int) $row->latest_id;
                    $canonicalGroups[$c62]['last_activity'] = $row->last_activity;
                }
                $canonicalGroups[$c62]['last_outbound_id'] = max(
                    $canonicalGroups[$c62]['last_outbound_id'],
                    (int) $row->last_outbound_id
                );
            }
        }

        $merged = collect($canonicalGroups)->sortByDesc('last_activity')->take(30)->values();
        $allRawPhones = $merged->flatMap(fn ($c) => $c['raw_phones'])->unique()->values();
        $latestMessages = ChatLog::whereIn('id', $merged->pluck('latest_id'))->get()->keyBy('id');

        $inboundByCanonical = ChatLog::whereIn('phone', $allRawPhones)
            ->where('direction', 'inbound')
            ->orderByDesc('id')
            ->get(['id', 'phone', 'sender_name', 'resolved_by'])
            ->groupBy(fn (ChatLog $log) => $normalize((string) $log->phone));

        $contacts = $merged->map(function (array $contact) use ($latestMessages, $inboundByCanonical) {
            $c62 = $contact['phone'];
            $latest = $latestMessages->get($contact['latest_id']);
            $inboundList = $inboundByCanonical->get($c62, collect());
            $lastOutId = (int) $contact['last_outbound_id'];
            $unreadCount = $inboundList
                ->where('resolved_by', 'pending')
                ->where('id', '>', $lastOutId)
                ->count();
            $senderName = $inboundList->first(fn ($row) => ! empty($row->sender_name))?->sender_name;

            return [
                'phone' => $c62,
                'name' => $senderName ?? $c62,
                'last_message' => $latest?->message ?? '',
                'last_direction' => $latest?->direction ?? 'inbound',
                'last_activity' => $contact['last_activity'],
                'unread_count' => $unreadCount,
            ];
        })->values();

        return $this->successResponse($contacts, 'Daftar kontak chat berhasil dimuat.');
    }

    /**
     * Histori 50 pesan terakhir berdasarkan nomor telepon.
     */
    public function history(string $phone): JsonResponse
    {
        $variants = $this->phoneVariants($phone);

        $chats = ChatLog::whereIn('phone', $variants)
            ->select('id', 'direction', 'message', 'resolved_by', 'created_at')
            ->latest('id')
            ->take(50)
            ->get()
            ->reverse()
            ->values();

        return $this->successResponse($chats, 'Riwayat chat berhasil dimuat.');
    }

    /**
     * Kirim pesan balasan manual WhatsApp (Human-in-the-loop FSM Override).
     */
    public function send(Request $request, string $phone): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:2000'],
        ]);

        $message = trim($validated['message']);
        $variants = $this->phoneVariants($phone);
        $canonicalPhone = $this->normalizePhone62($phone);

        $latestService = ServiceOrder::whereHas('customer', function ($q) use ($variants) {
            $q->whereIn('phone', $variants);
        })->latest('id')->first();

        $isSent = WaGateway::sendManualMessage(
            $canonicalPhone,
            $message,
            $request->user(),
            $latestService?->id
        );

        if ($isSent) {
            ChatLog::whereIn('phone', $variants)
                ->where('direction', 'inbound')
                ->where('resolved_by', 'pending')
                ->update(['resolved_by' => 'human']);

            return $this->successResponse(['phone' => $canonicalPhone], 'Pesan berhasil dikirim ke WhatsApp pelanggan.');
        }

        return $this->errorResponse('Gagal mengirim pesan. Pastikan WhatsApp Gateway terhubung.', 502, null, 'WA_GATEWAY_ERROR');
    }

    protected function normalizePhone62(string $phone): string
    {
        $digits = preg_replace('/\D+/', '', $phone) ?? '';
        if (str_starts_with($digits, '0')) {
            return '62'.substr($digits, 1);
        }
        if (str_starts_with($digits, '8')) {
            return '62'.$digits;
        }

        return $digits ?: $phone;
    }

    /**
     * @return array<int, string>
     */
    protected function phoneVariants(string $phone): array
    {
        $canonical = $this->normalizePhone62($phone);
        $local = str_starts_with($canonical, '62') ? '0'.substr($canonical, 2) : $canonical;

        return array_values(array_unique(array_filter([$phone, $canonical, $local])));
    }
}
