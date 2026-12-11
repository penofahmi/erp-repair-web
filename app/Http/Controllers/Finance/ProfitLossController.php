<?php

namespace App\Http\Controllers\Finance;

use App\Enums\TransactionCategory;
use App\Http\Controllers\Controller;
use App\Models\StoreSetting;
use App\Models\Transaction;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Illuminate\Support\Facades\DB;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class ProfitLossController extends Controller
{
    /**
     * Tampilkan Laporan Laba Rugi Tahunan lengkap dengan induk pemasukan (Servis, Penjualan, Lainnya),
     * grafik 12 bulan, dan breakdown kategori.
     */
    public function index(Request $request): Response
    {
        $year = $this->resolveYear($request);
        $data = $this->buildReportData($year);

        return Inertia::render('finance/profit-loss/index', $data);
    }

    /**
     * Export Laporan Laba Rugi Tahunan ke CSV (Excel-ready UTF-8 BOM).
     */
    public function export(Request $request): StreamedResponse
    {
        $year = $this->resolveYear($request);
        $data = $this->buildReportData($year);
        $storeName = strtoupper((string) (StoreSetting::first()?->store_name ?: config('app.name', 'Anugerah Computer')));

        $filename = "Laporan_Laba_Rugi_{$year}.csv";

        return response()->streamDownload(function () use ($data, $year, $storeName) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, ["LAPORAN LABA RUGI TAHUN {$year} - {$storeName}"]);
            fputcsv($handle, []);
            fputcsv($handle, [
                'Bulan',
                'Pemasukan Servis (Rp)',
                'Pemasukan Penjualan (Rp)',
                'Pemasukan Lainnya (Rp)',
                'Total Pemasukan (Rp)',
                'Total Pengeluaran (Rp)',
                'Laba / Rugi Bersih (Rp)',
            ]);

            foreach ($data['reports'] as $row) {
                fputcsv($handle, [
                    $row['month'],
                    $row['service_income'],
                    $row['sales_income'],
                    $row['other_income'],
                    $row['income'],
                    $row['expense'],
                    $row['profit'],
                ]);
            }

            $serviceTotal = collect($data['income_groups'])->firstWhere('key', 'service')['total'] ?? 0;
            $salesTotal = collect($data['income_groups'])->firstWhere('key', 'sales')['total'] ?? 0;
            $otherTotal = collect($data['income_groups'])->firstWhere('key', 'other')['total'] ?? 0;

            fputcsv($handle, [
                'TOTAL TAHUNAN',
                $serviceTotal,
                $salesTotal,
                $otherTotal,
                $data['summary']['total_income'],
                $data['summary']['total_expense'],
                $data['summary']['total_profit'],
            ]);

            fputcsv($handle, []);
            fputcsv($handle, ['INDUK PEMASUKAN', 'Transaksi', 'Proporsi (%)', 'Total (Rp)']);
            foreach ($data['income_groups'] as $group) {
                fputcsv($handle, [$group['label'], $group['count'], $group['percentage'], $group['total']]);
            }

            fputcsv($handle, []);
            fputcsv($handle, ['RINCIAN PER KATEGORI', 'Tipe', 'Total (Rp)']);
            foreach ($data['category_breakdown']['incomes'] as $item) {
                fputcsv($handle, [$item['label'], 'Pemasukan', $item['total']]);
            }
            foreach ($data['category_breakdown']['expenses'] as $item) {
                fputcsv($handle, [$item['label'], 'Pengeluaran', $item['total']]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Cetak PDF Laporan Laba Rugi Tahunan (A4).
     */
    public function exportPdf(Request $request): HttpResponse
    {
        $year = $this->resolveYear($request);
        $data = $this->buildReportData($year);
        $store = StoreSetting::first();

        $pdf = Pdf::loadView('pdf.profit_loss_report', array_merge($data, [
            'store' => $store,
            'printedAt' => now()->translatedFormat('d M Y, H:i'),
            'printedBy' => $request->user()?->name ?? 'Administrator',
        ]))->setPaper('a4', 'portrait');

        return $pdf->stream("Laporan_Laba_Rugi_{$year}.pdf");
    }

    protected function resolveYear(Request $request): int
    {
        $rawYear = (int) $request->input('year', Carbon::now()->year);

        return ($rawYear >= 2000 && $rawYear <= 2100) ? $rawYear : (int) Carbon::now()->year;
    }

    /**
     * Susun data 12 bulan lengkap, induk pemasukan (Servis/Penjualan/Lainnya), breakdown kategori, & summary.
     */
    protected function buildReportData(int $year): array
    {
        $isSqlite = DB::getDriverName() === 'sqlite';
        $monthExpr = $isSqlite ? "CAST(strftime('%m', transaction_date) AS INTEGER)" : 'MONTH(transaction_date)';
        $yearExpr = $isSqlite ? "CAST(strftime('%Y', transaction_date) AS INTEGER)" : 'YEAR(transaction_date)';

        $serviceCats = TransactionCategory::serviceIncomeValues();
        $salesCats = TransactionCategory::salesIncomeValues();
        $allKnownCats = array_merge($serviceCats, $salesCats);

        $servicePlaceholders = implode(',', array_fill(0, count($serviceCats), '?'));
        $salesPlaceholders = implode(',', array_fill(0, count($salesCats), '?'));
        $knownPlaceholders = implode(',', array_fill(0, count($allKnownCats), '?'));

        // 1. Agregasi per bulan (1..12) termasuk rincian Induk Pemasukan
        $monthlyRaw = Transaction::query()
            ->selectRaw("
                {$monthExpr} as month,
                COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as income,
                COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as expense,
                COALESCE(SUM(CASE WHEN type = 'income' AND category IN ({$servicePlaceholders}) THEN amount ELSE 0 END), 0) as service_income,
                COALESCE(SUM(CASE WHEN type = 'income' AND category IN ({$salesPlaceholders}) THEN amount ELSE 0 END), 0) as sales_income,
                COALESCE(SUM(CASE WHEN type = 'income' AND category NOT IN ({$knownPlaceholders}) THEN amount ELSE 0 END), 0) as other_income
            ", array_merge($serviceCats, $salesCats, $allKnownCats))
            ->whereYear('transaction_date', $year)
            ->groupBy(DB::raw($monthExpr))
            ->get()
            ->keyBy(fn ($r) => (int) $r->month);

        $reports = [];
        for ($m = 1; $m <= 12; $m++) {
            $row = $monthlyRaw->get($m);
            $income = (float) ($row->income ?? 0);
            $expense = (float) ($row->expense ?? 0);

            $reports[] = [
                'month' => Carbon::create($year, $m, 1)->translatedFormat('F'),
                'short_month' => Carbon::create($year, $m, 1)->translatedFormat('M'),
                'month_number' => $m,
                'income' => $income,
                'service_income' => (float) ($row->service_income ?? 0),
                'sales_income' => (float) ($row->sales_income ?? 0),
                'other_income' => (float) ($row->other_income ?? 0),
                'expense' => $expense,
                'profit' => $income - $expense,
            ];
        }

        // 2. Breakdown per Kategori
        $categoryRaw = Transaction::select(
            'type',
            'category',
            DB::raw('SUM(amount) as total'),
            DB::raw('COUNT(*) as count')
        )
            ->whereYear('transaction_date', $year)
            ->groupBy('type', 'category')
            ->orderByDesc('total')
            ->get();

        $incomesByCategory = [];
        $expensesByCategory = [];

        $groupedIncomes = [
            'service' => [
                'key' => 'service',
                'label' => 'Servis',
                'total' => 0.0,
                'count' => 0,
                'percentage' => 0.0,
                'subcategories' => [],
            ],
            'sales' => [
                'key' => 'sales',
                'label' => 'Penjualan',
                'total' => 0.0,
                'count' => 0,
                'percentage' => 0.0,
                'subcategories' => [],
            ],
            'other' => [
                'key' => 'other',
                'label' => 'Lainnya',
                'total' => 0.0,
                'count' => 0,
                'percentage' => 0.0,
                'subcategories' => [],
            ],
        ];

        foreach ($categoryRaw as $item) {
            $catValue = $item->category instanceof TransactionCategory ? $item->category->value : (string) $item->category;
            $catEnum = TransactionCategory::tryFrom($catValue);
            $entry = [
                'category' => $catValue,
                'label' => $catEnum ? $catEnum->label() : ucwords(str_replace('_', ' ', $catValue)),
                'total' => (float) $item->total,
                'count' => (int) $item->count,
            ];

            $typeVal = is_object($item->type) ? $item->type->value : (string) $item->type;
            if ($typeVal === 'income') {
                $incomesByCategory[] = $entry;
                $groupKey = $catEnum ? $catEnum->incomeGroup() : 'other';
                $groupedIncomes[$groupKey]['total'] += $entry['total'];
                $groupedIncomes[$groupKey]['count'] += $entry['count'];
                $groupedIncomes[$groupKey]['subcategories'][] = $entry;
            } else {
                $expensesByCategory[] = $entry;
            }
        }

        // 3. Summary & Profit Margin
        $totalIncome = array_sum(array_column($reports, 'income'));
        $totalExpense = array_sum(array_column($reports, 'expense'));
        $totalProfit = $totalIncome - $totalExpense;
        $profitMargin = $totalIncome > 0 ? round(($totalProfit / $totalIncome) * 100, 1) : 0.0;

        foreach ($groupedIncomes as &$group) {
            $group['percentage'] = $totalIncome > 0
                ? round(($group['total'] / $totalIncome) * 100, 1)
                : 0.0;
        }
        unset($group);

        // 4. Daftar tahun yang tersedia (minimal 3 tahun terakhir + tahun data)
        $dbYears = Transaction::selectRaw("DISTINCT {$yearExpr} as y")
            ->pluck('y')
            ->filter()
            ->map(fn ($y) => (int) $y)
            ->all();

        $currentYear = (int) Carbon::now()->year;
        $availableYears = array_values(array_unique(array_merge(
            [$currentYear, $currentYear - 1, $currentYear - 2, $year],
            $dbYears
        )));
        rsort($availableYears);

        return [
            'reports' => $reports,
            'year' => $year,
            'available_years' => $availableYears,
            'summary' => [
                'total_income' => $totalIncome,
                'total_expense' => $totalExpense,
                'total_profit' => $totalProfit,
                'profit_margin' => $profitMargin,
            ],
            'income_groups' => array_values($groupedIncomes),
            'category_breakdown' => [
                'incomes' => $incomesByCategory,
                'expenses' => $expensesByCategory,
            ],
        ];
    }
}
