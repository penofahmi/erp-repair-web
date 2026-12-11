<?php

namespace App\Http\Controllers\Api\V1;

use App\Ai\Agents\InternalCopilot;
use App\Enums\TransactionType;
use App\Http\Controllers\Controller;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\Transaction;
use App\Services\DashboardService;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;

class DashboardController extends Controller
{
    use ApiResponse;

    public function __construct(
        protected DashboardService $dashboardService
    ) {}

    /**
     * Ringkasan Dashboard Utama & Grafik Arus Kas.
     * Mendukung filter ?period=today|week|month|year.
     * Data keuangan hanya dikembalikan untuk administrator & pegawai.
     */
    public function index(Request $request): JsonResponse
    {
        $period = (string) $request->query('period', 'today');
        $user = $request->user();

        if ($user && $user->roles()->exists() && ! $user->can('dashboard.view')) {
            return $this->errorResponse(
                'Role Anda tidak memiliki izin untuk mengakses Dashboard.',
                403,
                null,
                'FORBIDDEN'
            );
        }

        $includeFinance = (bool) $user->can('dashboard.view_finance');
        $canViewServices = (bool) $user->can('services.view');

        $summary = $this->dashboardService->getSummary($period, $includeFinance);
        if (! $canViewServices) {
            $summary['stats']['active_services'] = 0;
            $summary['stats']['service_in'] = 0;
            $summary['stats']['service_done'] = 0;
            $summary['chart_data']['services'] = [];
        }

        return $this->successResponse($summary, 'Data dashboard berhasil dimuat.');
    }

    /**
     * AI Copilot Insight Bisnis Harian (di-cache 6 jam, mendukung ?refresh=true).
     */
    public function businessInsight(Request $request): JsonResponse
    {
        $cacheKey = 'ai_business_insight_'.now()->format('Y-m-d');
        $forceRefresh = $request->boolean('refresh');

        if (! $forceRefresh && Cache::has($cacheKey)) {
            return $this->successResponse([
                'insight' => Cache::get($cacheKey),
                'cached' => true,
            ], 'Insight bisnis AI berhasil dimuat.');
        }

        $today = Carbon::today();
        $incomeToday = Transaction::where('type', TransactionType::INCOME)->whereDate('transaction_date', $today)->sum('amount');
        $expenseToday = Transaction::where('type', TransactionType::EXPENSE)->whereDate('transaction_date', $today)->sum('amount');
        $activeServices = ServiceOrder::whereNotIn('status', ['completed', 'cancelled', 'returned', 'taken'])->count();
        $lowStock = SparePart::where('is_always_indent', false)
            ->where('stock', '<=', 5)
            ->get(['name', 'stock']);

        $lowStockText = $lowStock->isEmpty()
            ? 'Aman'
            : $lowStock->map(fn ($item) => "{$item->name} (sisa {$item->stock})")->implode(', ');

        $systemRole = 'Anda adalah Konsultan Keuangan dan Bisnis Senior. Berikan ringkasan harian (maksimal 3 kalimat pendek yang powerful dan memotivasi) berdasarkan metrik bisnis hari ini. Dilarang menggunakan poin-poin (bullet points), tulis dalam format paragraf kasual tapi profesional.';
        $agent = new InternalCopilot($systemRole);

        $prompt = "Data Hari Ini:\n"
            .'Pendapatan: Rp '.number_format((float) $incomeToday, 0, ',', '.')."\n"
            .'Pengeluaran: Rp '.number_format((float) $expenseToday, 0, ',', '.')."\n"
            ."Servis Aktif: {$activeServices} unit\n"
            ."Stok Kritis: {$lowStockText}";

        try {
            $response = (string) $agent->prompt($prompt);
            Cache::put($cacheKey, $response, 60 * 60 * 6);

            return $this->successResponse([
                'insight' => $response,
                'cached' => false,
            ], 'Insight bisnis AI berhasil dibuat.');
        } catch (\Exception $e) {
            return $this->errorResponse('Gagal menghubungi layanan AI Copilot.', 500, null, 'AI_SERVICE_ERROR');
        }
    }
}
