<?php

namespace App\Http\Controllers\Communication;

use App\Http\Controllers\Controller;
use App\Models\ChatLog;
use App\Services\WaGateway;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Http;
use Inertia\Inertia;
use Inertia\Response;

class WhatsappConfigController extends Controller
{
    /**
     * Normalisasi nomor telepon ke format internasional 62... (bersihkan suffix Baileys jika ada).
     */
    private function normalizePhone(?string $value): string
    {
        if (! $value) {
            return '';
        }

        // Hapus suffix Baileys seperti ":12@s.whatsapp.net" jika ada
        $withoutJid = explode('@', explode(':', $value)[0])[0];
        $clean = preg_replace('/[^0-9]/', '', $withoutJid) ?? '';

        if ($clean === '') {
            return '';
        }

        if (str_starts_with($clean, '0')) {
            return '62'.substr($clean, 1);
        }

        if (str_starts_with($clean, '8')) {
            return '62'.$clean;
        }

        return $clean;
    }

    /**
     * Tampilkan halaman status, diagnostik, QR Code, dan uji kirim WhatsApp Gateway.
     */
    public function index(): Response
    {
        $gatewayUrl = rtrim((string) config('services.wa_gateway.url'), '/');
        $hasToken = ! empty(config('services.wa_gateway.token'));

        $waStatus = [
            'serverOnline' => false,
            'isConnected' => false,
            'phoneNumber' => null,
            'qrCode' => null,
            'errorMessage' => null,
            'gatewayUrl' => $gatewayUrl ?: null,
            'hasToken' => $hasToken,
            'checkedAt' => now()->locale('id')->translatedFormat('H:i:s'),
        ];

        if ($gatewayUrl === '') {
            $waStatus['errorMessage'] = 'WA_GATEWAY_URL belum dikonfigurasi pada file .env.';
        } else {
            try {
                $response = Http::timeout(3)->get("{$gatewayUrl}/status");

                if ($response->successful()) {
                    $data = $response->json();
                    $rawNumber = is_array($data) ? ($data['number'] ?? null) : null;
                    $cleanNumber = $rawNumber ? $this->normalizePhone((string) $rawNumber) : null;

                    $waStatus['serverOnline'] = true;
                    $waStatus['isConnected'] = (bool) (is_array($data) ? ($data['isConnected'] ?? false) : false);
                    $waStatus['phoneNumber'] = $cleanNumber ?: null;
                    $waStatus['qrCode'] = is_array($data) ? ($data['qr'] ?? null) : null;
                } else {
                    $waStatus['errorMessage'] = "Gateway merespons HTTP {$response->status()}.";
                }
            } catch (\Exception $e) {
                $waStatus['errorMessage'] = 'Server Node.js Baileys tidak dapat dihubungi (offline / timeout).';
            }
        }

        $today = today();
        $waMetrics = [
            'inbound_today' => ChatLog::whereDate('created_at', $today)->where('direction', 'inbound')->count(),
            'outbound_today' => ChatLog::whereDate('created_at', $today)->where('direction', 'outbound')->count(),
            'bot_resolved_today' => ChatLog::whereDate('created_at', $today)
                ->where('direction', 'outbound')
                ->whereIn('resolved_by', ['nlp_model', 'llm_model', 'system'])
                ->count(),
            'total_messages' => ChatLog::count(),
        ];

        return Inertia::render('whatsapp/index', [
            'waStatus' => $waStatus,
            'waMetrics' => $waMetrics,
        ]);
    }

    /**
     * Logout / putuskan sesi WhatsApp Gateway.
     */
    public function logout(): RedirectResponse
    {
        $gatewayUrl = rtrim((string) config('services.wa_gateway.url'), '/');
        $token = config('services.wa_gateway.token');

        if ($gatewayUrl === '') {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'WA_GATEWAY_URL belum dikonfigurasi.',
            ]);

            return back();
        }

        try {
            $response = Http::withHeaders([
                'X-Token' => $token,
            ])->timeout(5)->post("{$gatewayUrl}/logout");

            if ($response->successful()) {
                Inertia::flash('toast', [
                    'type' => 'success',
                    'message' => 'Sesi WhatsApp berhasil diputuskan. Menunggu QR Code baru...',
                ]);
            } else {
                Inertia::flash('toast', [
                    'type' => 'error',
                    'message' => "Gagal memutuskan sesi WhatsApp (HTTP {$response->status()}). Periksa WA_GATEWAY_TOKEN.",
                ]);
            }
        } catch (\Exception $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Tidak dapat menghubungi server Node.js Baileys saat memutus sesi.',
            ]);
        }

        return back();
    }

    /**
     * Kirim pesan WhatsApp uji coba untuk memverifikasi gateway aktif mengirim pesan.
     */
    public function sendTestMessage(Request $request): RedirectResponse
    {
        $normalizedPhone = $this->normalizePhone($request->input('phone'));
        $request->merge(['phone' => $normalizedPhone]);

        $validated = $request->validate([
            'phone' => ['required', 'string', 'min:9', 'max:20'],
            'message' => ['required', 'string', 'max:500'],
        ], [
            'phone.required' => 'Nomor WhatsApp tujuan wajib diisi.',
            'phone.min' => 'Nomor WhatsApp minimal 9 digit.',
            'message.required' => 'Isi pesan uji coba tidak boleh kosong.',
        ]);

        $sent = WaGateway::sendMessage(
            $validated['phone'],
            trim($validated['message']),
            null,
            'test_message',
            'Admin (Tes Gateway)',
            'human'
        );

        if ($sent) {
            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Pesan uji coba berhasil dikirim ke +{$validated['phone']}!",
            ]);
        } else {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Gagal mengirim pesan uji coba. Pastikan server Baileys menyala dan WhatsApp sudah tersambung.',
            ]);
        }

        return back();
    }
}
