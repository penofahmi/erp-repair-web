<?php

namespace App\Services;

use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Models\ServiceOrder;
use App\Models\Transaction;
use Carbon\Carbon;
use Illuminate\Support\Facades\DB;

class DashboardService
{
    /**
     * Ambil seluruh data ringkasan dashboard dan grafik terpadu multi-metrik berdasarkan periode.
     * Dipakai bersama oleh Web Dashboard (Inertia) dan Mobile API (/api/v1/dashboard).
     */
    public function getSummary(string $period = 'today', bool $includeFinance = true): array
    {
        if (! in_array($period, ['today', 'week', 'month', 'year'], true)) {
            $period = 'today';
        }

        $now = Carbon::now();
        $today = Carbon::today();

        switch ($period) {
            case 'week':
                $startDate = $today->copy()->subDays(6)->startOfDay();
                $endDate = $today->copy()->endOfDay();
                $periodLabel = '7 Hari Terakhir ('.$startDate->translatedFormat('d M').' - '.$endDate->translatedFormat('d M Y').')';
                break;
            case 'month':
                $startDate = $now->copy()->startOfMonth();
                $endDate = $now->copy()->endOfMonth();
                $periodLabel = 'Bulan Ini ('.$now->translatedFormat('F Y').')';
                break;
            case 'year':
                $startDate = $now->copy()->startOfYear();
                $endDate = $now->copy()->endOfYear();
                $periodLabel = 'Tahun Ini ('.$now->translatedFormat('Y').')';
                break;
            case 'today':
            default:
                $startDate = $today->copy()->startOfDay();
                $endDate = $today->copy()->endOfDay();
                $periodLabel = 'Hari Ini ('.$now->translatedFormat('d M Y').')';
                break;
        }

        // 1. Agregasi Finansial Periode Terpilih
        $incomeSelected = 0.0;
        $expenseSelected = 0.0;
        $profitSelected = 0.0;
        $posSalesSelected = 0.0;
        $serviceRevenueSelected = 0.0;

        if ($includeFinance) {
            $incomeSelected = (float) Transaction::where('type', TransactionType::INCOME)
                ->whereBetween('transaction_date', [$startDate, $endDate])
                ->sum('amount');

            $expenseSelected = (float) Transaction::where('type', TransactionType::EXPENSE)
                ->whereBetween('transaction_date', [$startDate, $endDate])
                ->sum('amount');

            $posSalesSelected = (float) Transaction::where('type', TransactionType::INCOME)
                ->where('category', TransactionCategory::POS_RETAIL)
                ->whereBetween('transaction_date', [$startDate, $endDate])
                ->sum('amount');

            $serviceRevenueSelected = (float) Transaction::where('type', TransactionType::INCOME)
                ->whereIn('category', [
                    TransactionCategory::DP_SERVICE,
                    TransactionCategory::FINAL_SERVICE,
                    TransactionCategory::CHECKING_FEE,
                ])
                ->whereBetween('transaction_date', [$startDate, $endDate])
                ->sum('amount');

            $profitSelected = $incomeSelected - $expenseSelected;
        }

        // 2. Agregasi Operasional Servis & POS Periode Terpilih
        $activeServicesCount = ServiceOrder::whereNotIn('status', ['completed', 'cancelled', 'returned', 'taken'])->count();

        $serviceInPeriod = (int) ServiceOrder::whereBetween('created_at', [$startDate, $endDate])->count();

        $serviceDonePeriod = (int) ServiceOrder::whereIn('status', ['completed', 'taken'])
            ->whereBetween('updated_at', [$startDate, $endDate])
            ->count();

        $posCountPeriod = (int) DB::table('pos_transactions')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->count();

        // 3. Susun Data Grafik Terpadu (Keuangan + Operasional dalam 1 Time Series)
        $unifiedChartData = $this->buildUnifiedChart(
            $period,
            $today,
            $now,
            $startDate,
            $endDate,
            $includeFinance
        );

        // 4. Distribusi Status Servis Keseluruhan
        $serviceChartData = DB::table('service_orders')
            ->select('status', DB::raw('count(*) as count'))
            ->whereNull('deleted_at')
            ->groupBy('status')
            ->get()
            ->map(fn ($row) => [
                'status' => $row->status,
                'count' => (int) $row->count,
            ])
            ->values()
            ->all();

        return [
            'period' => $period,
            'period_label' => $periodLabel,
            'stats' => [
                'income' => $includeFinance ? $incomeSelected : null,
                'expense' => $includeFinance ? $expenseSelected : null,
                'profit' => $includeFinance ? $profitSelected : null,
                'pos_sales' => $includeFinance ? $posSalesSelected : null,
                'service_revenue' => $includeFinance ? $serviceRevenueSelected : null,
                'active_services' => $activeServicesCount,
                'service_in' => $serviceInPeriod,
                'service_done' => $serviceDonePeriod,
                'pos_count' => $posCountPeriod,
            ],
            'chart_data' => [
                'finance' => $unifiedChartData,
                'services' => $serviceChartData,
            ],
        ];
    }

    /**
     * Susun array grafik terpadu (Pemasukan, Pengeluaran, Penjualan POS, Pendapatan Servis,
     * Laba, Servisan Masuk, Servisan Selesai, dan Transaksi POS) sesuai periode waktu.
     */
    protected function buildUnifiedChart(
        string $period,
        Carbon $today,
        Carbon $now,
        Carbon $startDate,
        Carbon $endDate,
        bool $includeFinance
    ): array {
        $isSqlite = DB::getDriverName() === 'sqlite';

        $bucketExpr = function (string $col) use ($period, $isSqlite): string {
            if ($period === 'today') {
                return $isSqlite ? "CAST(strftime('%H', {$col}) AS INTEGER)" : "HOUR({$col})";
            }
            if ($period === 'year') {
                return $isSqlite ? "CAST(strftime('%m', {$col}) AS INTEGER)" : "MONTH({$col})";
            }

            return "DATE({$col})";
        };

        $groupExprTx = $bucketExpr('transaction_date');
        $groupExprCreated = $bucketExpr('created_at');
        $groupExprUpdated = $bucketExpr('updated_at');

        // Query 1: Transaksi Keuangan (Grouped)
        $txRows = collect();
        if ($includeFinance) {
            $txRows = DB::table('transactions')
                ->select(
                    DB::raw("{$groupExprTx} as bucket"),
                    DB::raw("SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END) as income"),
                    DB::raw("SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END) as expense"),
                    DB::raw("SUM(CASE WHEN type = 'income' AND category = 'penjualan_kasir' THEN amount ELSE 0 END) as pos_sales"),
                    DB::raw("SUM(CASE WHEN type = 'income' AND category IN ('dp_servis', 'pelunasan_servis', 'biaya_pengecekan') THEN amount ELSE 0 END) as service_revenue")
                )
                ->whereBetween('transaction_date', [$startDate, $endDate])
                ->groupBy(DB::raw($groupExprTx))
                ->get()
                ->keyBy(fn ($r) => in_array($period, ['today', 'year'], true) ? (int) $r->bucket : (string) $r->bucket);
        }

        // Query 2: Servisan Masuk (Grouped)
        $serviceInRows = DB::table('service_orders')
            ->select(
                DB::raw("{$groupExprCreated} as bucket"),
                DB::raw('COUNT(*) as total')
            )
            ->whereNull('deleted_at')
            ->whereBetween('created_at', [$startDate, $endDate])
            ->groupBy(DB::raw($groupExprCreated))
            ->get()
            ->keyBy(fn ($r) => in_array($period, ['today', 'year'], true) ? (int) $r->bucket : (string) $r->bucket);

        // Query 3: Servisan Selesai / Diambil (Grouped)
        $serviceDoneRows = DB::table('service_orders')
            ->select(
                DB::raw("{$groupExprUpdated} as bucket"),
                DB::raw('COUNT(*) as total')
            )
            ->whereNull('deleted_at')
            ->whereIn('status', ['completed', 'taken'])
            ->whereBetween('updated_at', [$startDate, $endDate])
            ->groupBy(DB::raw($groupExprUpdated))
            ->get()
            ->keyBy(fn ($r) => in_array($period, ['today', 'year'], true) ? (int) $r->bucket : (string) $r->bucket);

        // Query 4: Jumlah Transaksi POS (Grouped)
        $posCountRows = DB::table('pos_transactions')
            ->select(
                DB::raw("{$groupExprCreated} as bucket"),
                DB::raw('COUNT(*) as total')
            )
            ->whereBetween('created_at', [$startDate, $endDate])
            ->groupBy(DB::raw($groupExprCreated))
            ->get()
            ->keyBy(fn ($r) => in_array($period, ['today', 'year'], true) ? (int) $r->bucket : (string) $r->bucket);

        // Susun titik waktu sesuai periode
        $buckets = [];
        if ($period === 'today') {
            $activeHours = collect([
                ...$txRows->keys()->all(),
                ...$serviceInRows->keys()->all(),
                ...$serviceDoneRows->keys()->all(),
                ...$posCountRows->keys()->all(),
            ])->map(fn ($h) => (int) $h);

            $minHour = $activeHours->isNotEmpty() ? min(8, (int) $activeHours->min()) : 8;
            $maxHour = $activeHours->isNotEmpty() ? max(21, (int) $activeHours->max()) : 21;

            for ($h = $minHour; $h <= $maxHour; $h++) {
                $hourLabel = sprintf('%02d:00', $h);
                $buckets[] = ['key' => $h, 'label' => $hourLabel, 'date' => $hourLabel];
            }
        } elseif ($period === 'week') {
            for ($i = 6; $i >= 0; $i--) {
                $dateObj = $today->copy()->subDays($i);
                $dateStr = $dateObj->toDateString();
                $buckets[] = ['key' => $dateStr, 'label' => $dateObj->translatedFormat('D, d M'), 'date' => $dateStr];
            }
        } elseif ($period === 'month') {
            $daysInMonth = $now->daysInMonth;
            for ($d = 1; $d <= $daysInMonth; $d++) {
                $dateObj = Carbon::create($now->year, $now->month, $d);
                $dateStr = $dateObj->toDateString();
                $buckets[] = ['key' => $dateStr, 'label' => (string) $d, 'date' => $dateStr];
            }
        } elseif ($period === 'year') {
            for ($m = 1; $m <= 12; $m++) {
                $monthObj = Carbon::create($now->year, $m, 1);
                $buckets[] = ['key' => $m, 'label' => $monthObj->translatedFormat('M'), 'date' => $monthObj->format('Y-m')];
            }
        }

        $chartData = [];
        foreach ($buckets as $b) {
            $key = $b['key'];
            $tx = $txRows->get($key);
            $income = (float) ($tx->income ?? 0);
            $expense = (float) ($tx->expense ?? 0);

            $chartData[] = [
                'label' => $b['label'],
                'date' => $b['date'],
                'income' => $income,
                'expense' => $expense,
                'profit' => $income - $expense,
                'pos_sales' => (float) ($tx->pos_sales ?? 0),
                'service_revenue' => (float) ($tx->service_revenue ?? 0),
                'service_in' => (int) ($serviceInRows->get($key)->total ?? 0),
                'service_done' => (int) ($serviceDoneRows->get($key)->total ?? 0),
                'pos_count' => (int) ($posCountRows->get($key)->total ?? 0),
            ];
        }

        return $chartData;
    }
}
