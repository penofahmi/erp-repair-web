<?php

namespace App\Http\Controllers\Api;

use App\Ai\Agents\CustomerService;
use App\Http\Controllers\Controller;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;

class ChatbotController extends Controller
{
    /**
     * Mengirim pertanyaan ke Agen AI (Customer Service) dan mendapatkan balasannya.
     * Menggunakan validasi ketat untuk mencegah payload raksasa.
     */
    public function ask(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:500'],
            'history' => ['nullable', 'array', 'max:10'],
            'history.*.role' => ['required', 'string', 'in:user,assistant'],
            'history.*.content' => ['required', 'string', 'max:500'],
        ]);

        $message = $validated['message'];
        $history = $validated['history'] ?? [];

        try {
            $agent = new CustomerService($history, '', null, true);
            $response = $agent->prompt($message);

            return response()->json([
                'status' => 'success',
                'reply' => (string) $response,
            ]);

        } catch (\Exception $e) {
            /**
             * SECURITY GUARDRAIL: Pencegahan Information Disclosure (CWE-200)
             * Catat error ASLI secara rahasia di laravel.log untuk Developer.
             */
            Log::error('AI_CHATBOT_CRITICAL_ERROR', [
                'message' => $e->getMessage(),
                'file' => $e->getFile(),
                'line' => $e->getLine(),
                'ip' => $request->ip(),
            ]);

            // Analisis tipe error untuk pesan yang lebih manusiawi (UX)
            $userFriendlyMessage = 'Maaf kak, saat ini jaringan AI kami sedang mengalami gangguan. Silakan coba beberapa saat lagi atau hubungi via WA ya. 🙏';

            // Jika error-nya karena cURL timeout atau TLS/SSL putus (koneksi Groq bermasalah)
            if (str_contains($e->getMessage(), 'cURL error') || str_contains($e->getMessage(), 'Connection timed out')) {
                $userFriendlyMessage = 'Waduh, koneksi ke otak AI sedang terputus nih kak. Mohon tunggu sebentar lalu coba kirim lagi ya. 🔌';
            }

            return response()->json([
                'status' => 'error',
                'reply' => $userFriendlyMessage,
            ], 503);
        }
    }
}
