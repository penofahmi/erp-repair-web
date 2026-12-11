<?php

namespace App\Http\Controllers\Api;

use App\Ai\Agents\AdminAssistant;
use App\Ai\Agents\CustomerService;
use App\Ai\Agents\InternalCopilot;
use App\Enums\BookingStatus;
use App\Enums\TransactionType;
use App\Http\Controllers\Controller;
use App\Models\ChatLog;
use App\Models\OnlineBooking;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\Transaction;
use App\Services\Ai\IntentHandler;
use App\Services\WaGateway;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Log;

class AiCopilotController extends Controller
{
    /**
     * AI Copilot untuk Owner/Staf: Insight Bisnis Harian (Cached 6 jam, bisa force-refresh via ?refresh=1).
     */
    public function businessInsight(Request $request): JsonResponse
    {
        $cacheKey = 'ai_business_insight_'.now()->format('Y-m-d');
        $forceRefresh = $request->boolean('refresh');

        if (! $forceRefresh && Cache::has($cacheKey)) {
            return response()->json(['insight' => Cache::get($cacheKey)]);
        }

        $today = Carbon::today();

        $incomeToday = (float) Transaction::where('type', TransactionType::INCOME)
            ->whereDate('transaction_date', $today)
            ->sum('amount');
        $expenseToday = (float) Transaction::where('type', TransactionType::EXPENSE)
            ->whereDate('transaction_date', $today)
            ->sum('amount');
        $activeServices = ServiceOrder::whereNotIn('status', ['completed', 'cancelled', 'returned', 'taken'])->count();
        $overdueServices = ServiceOrder::whereNotIn('status', ['completed', 'cancelled', 'returned', 'taken'])
            ->where('created_at', '<=', now()->subDays(3))
            ->count();
        $pendingBookings = OnlineBooking::where('status', BookingStatus::PENDING->value)->count();
        $lowStock = SparePart::where('is_always_indent', false)
            ->where('stock', '<=', 5)
            ->orderBy('stock')
            ->take(6)
            ->get(['name', 'stock']);

        $lowStockText = $lowStock->isEmpty()
            ? 'Semua aman'
            : $lowStock->map(fn ($item) => "{$item->name} (sisa {$item->stock})")->implode(', ');

        $systemRole = 'Anda adalah Konsultan Keuangan dan Operasional Toko Komputer. Berikan ringkasan harian (maksimal 3 kalimat pendek yang konkret, tajam, dan memotivasi) berdasarkan data nyata hari ini. Dilarang mengarang angka di luar data dan dilarang menggunakan bullet points; tulis sebagai satu paragraf singkat profesional.';
        $agent = new InternalCopilot($systemRole);

        $prompt = "Data Toko Hari Ini:\n"
            .'- Pendapatan: Rp '.number_format($incomeToday, 0, ',', '.')."\n"
            .'- Pengeluaran: Rp '.number_format($expenseToday, 0, ',', '.')."\n"
            ."- Servis Aktif: {$activeServices} unit (Menginap > 3 hari: {$overdueServices} unit)\n"
            ."- Booking Online Menunggu Konfirmasi: {$pendingBookings} pesanan\n"
            ."- Sparepart Non-Inden Kritis: {$lowStockText}";

        try {
            $response = trim((string) $agent->prompt($prompt));
            Cache::put($cacheKey, $response, 60 * 60 * 6);

            return response()->json(['insight' => $response]);
        } catch (\Throwable $e) {
            Log::warning('AI Business Insight error: '.$e->getMessage());

            return response()->json(['error' => 'Gagal menghubungi AI Copilot.'], 500);
        }
    }

    /**
     * AI Copilot Chat Admin ala Meta AI — Read-Only Database Tools & Sadar RBAC.
     */
    public function chat(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'message' => ['required', 'string', 'max:1000'],
            'history' => ['nullable', 'array', 'max:12'],
            'history.*.role' => ['required_with:history', 'in:user,assistant'],
            'history.*.content' => ['required_with:history', 'string', 'max:2000'],
        ]);

        $user = $request->user();
        $canViewCostPrice = (bool) $user?->can('inventory.view_cost_price');
        $canViewFinance = (bool) ($user?->can('dashboard.view_finance') || $user?->can('finance.cashflow.view'));
        $primaryRole = $user?->getRoleNames()->first() ?: 'Staf';
        $roleLabel = ucwords(str_replace('_', ' ', (string) $primaryRole));

        try {
            $agent = new AdminAssistant(
                chatHistory: $validated['history'] ?? [],
                staffName: $user?->name ?? 'Staf',
                roleLabel: $roleLabel,
                canViewFinance: $canViewFinance,
                isAdmin: $canViewCostPrice,
            );

            $reply = trim((string) $agent->prompt($validated['message']));

            return response()->json([
                'status' => 'success',
                'reply' => $reply,
            ]);
        } catch (\Throwable $e) {
            Log::error('AI Admin Chat Error: '.$e->getMessage());

            return response()->json([
                'status' => 'error',
                'reply' => 'Maaf, AI Copilot sedang gangguan atau limit tercapai. Silakan coba beberapa saat lagi.',
            ], 503);
        }
    }

    /**
     * AI Bantu Balas di WhatsApp Mini: menyusun draf balasan sopan & akurat berbasis database
     * tanpa langsung mengirim ke pelanggan (Human-in-the-loop).
     */
    public function draftWaReply(Request $request): JsonResponse
    {
        $validated = $request->validate([
            'phone' => ['required', 'string', 'max:30'],
            'hint' => ['nullable', 'string', 'max:300'],
        ]);

        $digits = preg_replace('/[^0-9]/', '', $validated['phone']) ?? '';
        if ($digits === '') {
            return response()->json(['error' => 'Nomor telepon tidak valid.'], 422);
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

        $recentLogs = ChatLog::where(function ($q) use ($local0, $canonical62) {
            $q->where('phone', $local0)->orWhere('phone', $canonical62);
        })
            ->latest('id')
            ->take(8)
            ->get()
            ->reverse()
            ->values();

        if ($recentLogs->isEmpty()) {
            return response()->json(['error' => 'Belum ada riwayat chat untuk dibuatkan draf balasan.'], 422);
        }

        $lastInbound = $recentLogs->last(fn ($l) => $l->direction === 'inbound');
        $targetMessage = $lastInbound?->message ?? $recentLogs->last()->message;

        $history = [];
        foreach ($recentLogs as $log) {
            if ($lastInbound && $log->id === $lastInbound->id) {
                continue;
            }
            $clean = WaGateway::stripSignature((string) $log->message);
            $history[] = [
                'role' => $log->direction === 'inbound' ? 'user' : 'assistant',
                'content' => $clean,
            ];
        }

        // Bangun konteks lengkap seluruh unit servis & booking pelanggan (mendukung multi-unit)
        $contextLines = [
            IntentHandler::buildCustomerContext($canonical62, null, 'admin_draft'),
        ];

        if (! empty($validated['hint'])) {
            $contextLines[] = '- Instruksi tambahan dari Admin: '.$validated['hint'];
        }

        $contextLines[] = '- Tugas Anda: Susun 1 draf balasan WhatsApp siap kirim dari Admin kepada pelanggan berdasarkan pesan terakhir dan seluruh data database di atas (ringkas, sopan, natural, tanpa tanda tangan).';

        try {
            $agent = new CustomerService($history, implode("\n", $contextLines));
            $draft = trim((string) $agent->prompt($targetMessage));

            return response()->json([
                'status' => 'success',
                'draft' => $draft,
            ]);
        } catch (\Throwable $e) {
            Log::error('AI Draft WA Reply Error: '.$e->getMessage());

            return response()->json([
                'error' => 'Gagal menyusun draf AI saat ini. Coba lagi sebentar.',
            ], 503);
        }
    }
}
