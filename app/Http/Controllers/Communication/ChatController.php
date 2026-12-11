<?php

namespace App\Http\Controllers\Communication;

use App\Http\Controllers\Controller;
use App\Models\ChatLog;
use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Services\WaGateway;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ChatController extends Controller
{
    /**
     * Normalisasi nomor telepon menjadi pasangan variasi lokal (`08...`) dan internasional (`628...`).
     *
     * @return array{0: string, 1: string, 2: string} [canonical62, local0, rawDigits]
     */
    private function phoneVariants(string $phone): array
    {
        $digits = preg_replace('/[^0-9]/', '', $phone) ?? '';
        if ($digits === '') {
            return [$phone, $phone, $phone];
        }

        if (str_starts_with($digits, '0')) {
            $canonical62 = '62'.substr($digits, 1);
            $local0 = $digits;
        } elseif (str_starts_with($digits, '62')) {
            $canonical62 = $digits;
            $local0 = '0'.substr($digits, 2);
        } elseif (str_starts_with($digits, '8')) {
            $canonical62 = '62'.$digits;
            $local0 = '0'.$digits;
        } else {
            $canonical62 = $digits;
            $local0 = $digits;
        }

        return [$canonical62, $local0, $digits];
    }

    /**
     * Mengambil histori chat untuk ditampilkan pada WhatsApp Mini Admin (Web UI).
     */
    public function getHistoryByPhone(string $phone): JsonResponse
    {
        [$canonical62, $local0] = $this->phoneVariants($phone);

        $chats = ChatLog::where(function ($q) use ($local0, $canonical62) {
            $q->where('phone', $local0)->orWhere('phone', $canonical62);
        })
            ->select('id', 'direction', 'message', 'resolved_by', 'created_at')
            ->latest('id')
            ->take(60)
            ->get()
            ->reverse()
            ->values();

        return response()->json($chats);
    }

    /**
     * Mengirim pesan ketikan manual dari Admin ke Pelanggan via WhatsApp Gateway.
     */
    public function sendManualByPhone(Request $request, string $phone): JsonResponse
    {
        $request->validate(['message' => 'required|string|max:2000']);

        [$canonical62, $local0] = $this->phoneVariants($phone);

        $latestService = ServiceOrder::whereHas('customer', function ($q) use ($local0, $canonical62) {
            $q->where('phone', $local0)->orWhere('phone', $canonical62);
        })->latest()->first();

        $isSent = WaGateway::sendManualMessage(
            $canonical62,
            trim((string) $request->message),
            auth()->user(),
            $latestService?->id
        );

        if ($isSent) {
            // Tandai pesan inbound berstatus 'pending' sebagai sudah ditangani manusia
            ChatLog::where(function ($q) use ($local0, $canonical62) {
                $q->where('phone', $local0)->orWhere('phone', $canonical62);
            })
                ->where('direction', 'inbound')
                ->where('resolved_by', 'pending')
                ->update(['resolved_by' => 'human']);

            return response()->json(['status' => 'success']);
        }

        return response()->json([
            'error' => 'Gagal mengirim pesan. Pastikan WhatsApp Gateway aktif & terhubung di menu Integrasi WhatsApp.',
        ], 500);
    }

    /**
     * Mengambil daftar antrean kontak terbaru beserta unread count akurat
     * (menghitung pesan inbound yang datang SETELAH pesan outbound terakhir).
     */
    public function getContacts(): JsonResponse
    {
        // 1. Ambil ringkasan per nomor mentah lalu gabungkan berdasarkan nomor kanonis (62...)
        $rawGroups = ChatLog::select('phone')
            ->selectRaw('MAX(id) as latest_id')
            ->selectRaw('MAX(created_at) as last_activity')
            ->selectRaw("MAX(CASE WHEN direction = 'outbound' THEN id ELSE 0 END) as last_outbound_id")
            ->groupBy('phone')
            ->orderByDesc('last_activity')
            ->take(120)
            ->get();

        if ($rawGroups->isEmpty()) {
            return response()->json([]);
        }

        $canonicalGroups = [];
        foreach ($rawGroups as $row) {
            [$c62] = $this->phoneVariants((string) $row->phone);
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

        $mergedContacts = collect($canonicalGroups)
            ->sortByDesc('last_activity')
            ->take(40)
            ->values();

        $allRawPhones = $mergedContacts->flatMap(fn ($c) => $c['raw_phones'])->unique()->values();
        $latestIds = $mergedContacts->pluck('latest_id')->unique()->values();

        // 2. Ambil pesan terakhir tiap kontak
        $latestMessages = ChatLog::whereIn('id', $latestIds)
            ->get()
            ->keyBy('id');

        // 3. Hitung unread akurat per nomor kanonis: pesan inbound dengan id > last_outbound_id
        $inboundByCanonical = ChatLog::whereIn('phone', $allRawPhones)
            ->where('direction', 'inbound')
            ->select('id', 'phone', 'sender_name')
            ->orderByDesc('id')
            ->get()
            ->groupBy(fn (ChatLog $log) => $this->phoneVariants((string) $log->phone)[0]);

        // 4. Cocokkan dengan data CRM Customer & servis aktif terakhir (jika ada)
        $variantLookup = [];
        foreach ($mergedContacts as $c) {
            [$c62, $l0] = $this->phoneVariants($c['phone']);
            $variantLookup[] = $c62;
            $variantLookup[] = $l0;
        }
        $variantLookup = array_values(array_unique($variantLookup));

        $customers = Customer::whereIn('phone', $variantLookup)
            ->with(['serviceOrders' => fn ($q) => $q->latest('id')->limit(1)])
            ->get();

        $customerByCanonical = [];
        foreach ($customers as $cust) {
            [$c62] = $this->phoneVariants((string) $cust->phone);
            $customerByCanonical[$c62] = $cust;
        }

        // 5. Susun daftar kontak final
        $contacts = $mergedContacts->map(function (array $contact) use (
            $latestMessages,
            $inboundByCanonical,
            $customerByCanonical
        ) {
            $c62 = $contact['phone'];
            $lastOutboundId = (int) $contact['last_outbound_id'];
            $latestMsg = $latestMessages->get($contact['latest_id']);

            $inboundList = $inboundByCanonical->get($c62, collect());
            $unreadCount = $inboundList->filter(fn ($row) => (int) $row->id > $lastOutboundId)->count();
            $waSenderName = $inboundList->first(fn ($row) => ! empty($row->sender_name))?->sender_name;

            $customer = $customerByCanonical[$c62] ?? null;
            $latestOrder = $customer?->serviceOrders?->first();

            return [
                'phone' => $c62,
                'last_activity' => $contact['last_activity'],
                'unread_count' => $unreadCount,
                'last_message' => $latestMsg?->message ?? '',
                'last_direction' => $latestMsg?->direction ?? 'inbound',
                'customer_name' => $customer?->name ?: ($waSenderName ?: $c62),
                'latest_service_id' => $latestOrder?->id,
                'latest_service_number' => $latestOrder?->order_number,
                'latest_service_status' => $latestOrder?->status?->label(),
            ];
        })->values();

        return response()->json($contacts);
    }
}
