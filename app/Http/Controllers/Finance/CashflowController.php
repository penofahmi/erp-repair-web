<?php

namespace App\Http\Controllers\Finance;

use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Http\Controllers\Controller;
use App\Models\StoreSetting;
use App\Models\Transaction;
use App\Support\ActivityLogger;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Http\Response as HttpResponse;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CashflowController extends Controller
{
    /**
     * Tampilkan Buku Kas / Arus Kas Harian dengan filter lengkap, ringkasan saldo Tunai vs Non-Tunai,
     * dan rincian induk pemasukan (Servis, Penjualan, Lainnya).
     */
    public function index(Request $request): Response
    {
        $query = $this->buildFilteredQuery($request);
        $summary = $this->calculateSummary(clone $query);
        $incomeBreakdown = $this->calculateIncomeBreakdown($this->buildFilteredQuery($request, includeCategoryAndSource: false));

        $incomeSource = in_array($request->input('income_source'), ['all', 'service', 'sales', 'other'], true)
            ? (string) $request->input('income_source')
            : 'all';

        $transactions = $query
            ->with([
                'user' => fn ($q) => $q->withTrashed()->select('id', 'name'),
                'serviceOrder' => fn ($q) => $q->withTrashed()->select('id', 'order_number'),
            ])
            ->latest('transaction_date')
            ->latest('id')
            ->paginate($this->resolvePerPage($request))
            ->withQueryString()
            ->through(fn (Transaction $t) => [
                'id' => $t->id,
                'transaction_date' => $t->transaction_date?->toIso8601String(),
                'transaction_date_input' => $t->transaction_date?->format('Y-m-d\TH:i'),
                'type' => $t->type->value,
                'category' => $t->category->value,
                'category_label' => $t->category->label(),
                'income_group' => $t->type === TransactionType::INCOME ? $t->category->incomeGroup() : null,
                'amount' => (float) $t->amount,
                'payment_method' => $t->payment_method ?? 'cash',
                'notes' => $t->notes,
                'user_name' => $t->user?->name ?? 'Sistem',
                'service_order_number' => $t->serviceOrder?->order_number,
                'is_manual' => $this->isManualTransaction($t),
                'created_at' => $t->created_at?->toIso8601String(),
                'updated_at' => $t->updated_at?->toIso8601String(),
            ]);

        return Inertia::render('finance/cashflow/index', [
            'transactions' => $transactions,
            'summary' => $summary,
            'income_breakdown' => $incomeBreakdown,
            'filters' => [
                'search' => $request->input('search', ''),
                'type' => $request->input('type', 'all'),
                'income_source' => $incomeSource,
                'category' => $request->input('category', 'all'),
                'payment_method' => $request->input('payment_method', 'all'),
                'period' => $request->input('period', 'all'),
                'date_from' => $request->input('date_from', ''),
                'date_to' => $request->input('date_to', ''),
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    /**
     * Catat transaksi manual (Pengeluaran Operasional atau Pemasukan Lain).
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'in:income,expense'],
            'amount' => ['required', 'numeric', 'min:1'],
            'payment_method' => ['required', 'in:cash,transfer,qris'],
            'transaction_date' => ['required', 'date'],
            'notes' => ['required', 'string', 'max:500'],
        ], [
            'amount.min' => 'Nominal harus lebih dari Rp 0.',
            'notes.required' => 'Keterangan transaksi wajib diisi (misal: Token listrik, Kertas thermal, dll).',
        ]);

        $category = $validated['type'] === 'income'
            ? TransactionCategory::OTHER_INCOME
            : TransactionCategory::OPERATIONAL;

        $tx = Transaction::create([
            'user_id' => $request->user()->id,
            'type' => TransactionType::from($validated['type']),
            'category' => $category,
            'amount' => $validated['amount'],
            'payment_method' => $validated['payment_method'],
            'notes' => trim($validated['notes']),
            'transaction_date' => Carbon::parse($validated['transaction_date']),
        ]);

        ActivityLogger::record(
            'finance',
            'create_manual',
            ($validated['type'] === 'income' ? 'Mencatat pemasukan lain Rp ' : 'Mencatat pengeluaran operasional Rp ')
                .number_format((float) $validated['amount'], 0, ',', '.').': '.trim($validated['notes']),
            $tx,
            ['type' => $validated['type'], 'amount' => (float) $validated['amount'], 'method' => $validated['payment_method']],
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $validated['type'] === 'income'
                ? 'Pemasukan manual berhasil dicatat ke Buku Kas.'
                : 'Pengeluaran operasional berhasil dicatat ke Buku Kas.',
        ]);

        return back();
    }

    /**
     * Perbarui transaksi manual (Khusus Administrator).
     */
    public function update(Request $request, Transaction $transaction): RedirectResponse
    {
        if (! $this->isManualTransaction($transaction)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Transaksi otomatis tidak dapat diedit dari Buku Kas. Ubah melalui modul asalnya.',
            ]);

            return back();
        }

        $validated = $request->validate([
            'type' => ['required', 'in:income,expense'],
            'amount' => ['required', 'numeric', 'min:1'],
            'payment_method' => ['required', 'in:cash,transfer,qris'],
            'transaction_date' => ['required', 'date'],
            'notes' => ['required', 'string', 'max:500'],
        ]);

        $category = $validated['type'] === 'income'
            ? TransactionCategory::OTHER_INCOME
            : TransactionCategory::OPERATIONAL;

        $transaction->update([
            'type' => TransactionType::from($validated['type']),
            'category' => $category,
            'amount' => $validated['amount'],
            'payment_method' => $validated['payment_method'],
            'notes' => trim($validated['notes']),
            'transaction_date' => Carbon::parse($validated['transaction_date']),
        ]);

        ActivityLogger::record(
            'finance',
            'update_manual',
            "Memperbarui transaksi kas manual #{$transaction->id} (Rp ".number_format((float) $validated['amount'], 0, ',', '.').')',
            $transaction,
            ['type' => $validated['type'], 'amount' => (float) $validated['amount']],
            'warning',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Transaksi manual berhasil diperbarui.',
        ]);

        return back();
    }

    /**
     * Hapus transaksi manual (Khusus Administrator).
     */
    public function destroy(Transaction $transaction): RedirectResponse
    {
        if (! $this->isManualTransaction($transaction)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Transaksi otomatis tidak dapat dihapus dari Buku Kas.',
            ]);

            return back();
        }

        $txId = $transaction->id;
        $txAmount = (float) $transaction->amount;
        $txNotes = (string) ($transaction->notes ?? '');
        $transaction->delete();

        ActivityLogger::record(
            'finance',
            'delete_manual',
            "Menghapus transaksi kas manual #{$txId} sebesar Rp ".number_format($txAmount, 0, ',', '.'),
            null,
            ['transaction_id' => $txId, 'amount' => $txAmount, 'notes' => $txNotes],
            'danger',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Transaksi manual berhasil dihapus dari Buku Kas.',
        ]);

        return back();
    }

    /**
     * Export Buku Kas ke Excel-ready CSV (UTF-8 BOM) mengikuti filter aktif.
     */
    public function export(Request $request): StreamedResponse
    {
        $query = $this->buildFilteredQuery($request)
            ->with(['user' => fn ($q) => $q->withTrashed()->select('id', 'name')])
            ->latest('transaction_date')
            ->latest('id');

        $filename = 'Buku_Kas_Anugerah_'.now()->format('Ymd_His').'.csv';

        return response()->streamDownload(function () use ($query) {
            $handle = fopen('php://output', 'w');
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'Tanggal & Waktu',
                'Tipe',
                'Induk Sumber',
                'Kategori',
                'Metode Bayar',
                'Sumber',
                'Petugas',
                'Keterangan',
                'Nominal (Rp)',
            ]);

            $query->chunk(500, function ($rows) use ($handle) {
                foreach ($rows as $row) {
                    $signedAmount = $row->type === TransactionType::INCOME
                        ? (float) $row->amount
                        : -(float) $row->amount;

                    $parentSource = $row->type === TransactionType::INCOME
                        ? match ($row->category->incomeGroup()) {
                            'service' => 'Servis',
                            'sales' => 'Penjualan',
                            default => 'Lainnya',
                        }
                    : 'Pengeluaran';

                    fputcsv($handle, [
                        $row->transaction_date?->format('Y-m-d H:i'),
                        $row->type->label(),
                        $parentSource,
                        $row->category->label(),
                        strtoupper($row->payment_method ?? 'cash'),
                        $this->isManualTransaction($row) ? 'Manual' : 'Otomatis',
                        $this->escapeCsvFormula($row->user?->name ?? 'Sistem'),
                        $this->escapeCsvFormula($row->notes ?? '-'),
                        $signedAmount,
                    ]);
                }
            });

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Cetak PDF Laporan Buku Kas (A4) mengikuti filter aktif.
     */
    public function exportPdf(Request $request): HttpResponse
    {
        $query = $this->buildFilteredQuery($request);
        $summary = $this->calculateSummary(clone $query);

        $transactions = $query
            ->with(['user' => fn ($q) => $q->withTrashed()->select('id', 'name')])
            ->latest('transaction_date')
            ->latest('id')
            ->limit(1000)
            ->get();

        $store = StoreSetting::first();
        $periodLabel = $this->resolveFilterPeriodLabel($request);

        $pdf = Pdf::loadView('pdf.cashflow_report', [
            'store' => $store,
            'transactions' => $transactions,
            'summary' => $summary,
            'periodLabel' => $periodLabel,
            'printedAt' => now()->translatedFormat('d M Y, H:i'),
            'printedBy' => $request->user()?->name ?? 'Admin',
        ])->setPaper('a4', 'portrait');

        return $pdf->stream('Laporan_Buku_Kas_'.now()->format('Ymd').'.pdf');
    }

    /**
     * Bangun query terfilter yang digunakan seragam oleh Index, Export CSV, dan Export PDF.
     */
    protected function buildFilteredQuery(Request $request, bool $includeCategoryAndSource = true): Builder
    {
        $query = Transaction::query();

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function (Builder $q) use ($search) {
                $q->where('notes', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($qu) => $qu->withTrashed()->where('name', 'like', "%{$search}%"));
            });
        }

        if ($includeCategoryAndSource) {
            if (($type = $request->input('type')) && $type !== 'all') {
                $query->where('type', $type);
            }

            $incomeSource = (string) $request->input('income_source', 'all');
            if (in_array($incomeSource, ['service', 'sales', 'other'], true)) {
                $serviceCats = TransactionCategory::serviceIncomeValues();
                $salesCats = TransactionCategory::salesIncomeValues();

                $query->where('type', TransactionType::INCOME->value);
                match ($incomeSource) {
                    'service' => $query->whereIn('category', $serviceCats),
                    'sales' => $query->whereIn('category', $salesCats),
                    'other' => $query->whereNotIn('category', array_merge($serviceCats, $salesCats)),
                };
            }

            if (($category = $request->input('category')) && $category !== 'all') {
                $query->where('category', $category);
            }
        }

        if (($method = $request->input('payment_method')) && $method !== 'all') {
            $query->where('payment_method', $method);
        }

        $period = $request->input('period', 'all');
        $dateFrom = $request->input('date_from');
        $dateTo = $request->input('date_to');

        if ($period === 'today') {
            $query->whereDate('transaction_date', Carbon::today());
        } elseif ($period === 'week') {
            $query->whereBetween('transaction_date', [
                Carbon::today()->subDays(6)->startOfDay(),
                Carbon::today()->endOfDay(),
            ]);
        } elseif ($period === 'month') {
            $query->whereBetween('transaction_date', [
                Carbon::now()->startOfMonth(),
                Carbon::now()->endOfMonth(),
            ]);
        } elseif ($dateFrom || $dateTo) {
            if ($parsedFrom = $this->parseDateSafe($dateFrom)) {
                $query->where('transaction_date', '>=', $parsedFrom->startOfDay());
            }
            if ($parsedTo = $this->parseDateSafe($dateTo)) {
                $query->where('transaction_date', '<=', $parsedTo->endOfDay());
            }
        } elseif ($parsedDate = $this->parseDateSafe($request->input('date'))) {
            $query->whereDate('transaction_date', $parsedDate);
        }

        return $query;
    }

    /**
     * Hitung rincian induk pemasukan (Servis, Penjualan, Lainnya) pada periode/pencarian/metode aktif.
     *
     * @return array{
     *     total: float,
     *     service: array{amount: float, count: int, percentage: float},
     *     sales: array{amount: float, count: int, percentage: float},
     *     other: array{amount: float, count: int, percentage: float}
     * }
     */
    protected function calculateIncomeBreakdown(Builder $query): array
    {
        $serviceCats = TransactionCategory::serviceIncomeValues();
        $salesCats = TransactionCategory::salesIncomeValues();
        $servicePlaceholders = implode(',', array_fill(0, count($serviceCats), '?'));
        $salesPlaceholders = implode(',', array_fill(0, count($salesCats), '?'));
        $allKnownCats = array_merge($serviceCats, $salesCats);
        $knownPlaceholders = implode(',', array_fill(0, count($allKnownCats), '?'));

        $bindings = array_merge(
            $serviceCats,
            $serviceCats,
            $salesCats,
            $salesCats,
            $allKnownCats,
            $allKnownCats,
        );

        $row = $query
            ->where('type', TransactionType::INCOME->value)
            ->selectRaw("
                COALESCE(SUM(CASE WHEN category IN ({$servicePlaceholders}) THEN amount ELSE 0 END), 0) as service_amount,
                SUM(CASE WHEN category IN ({$servicePlaceholders}) THEN 1 ELSE 0 END) as service_count,
                COALESCE(SUM(CASE WHEN category IN ({$salesPlaceholders}) THEN amount ELSE 0 END), 0) as sales_amount,
                SUM(CASE WHEN category IN ({$salesPlaceholders}) THEN 1 ELSE 0 END) as sales_count,
                COALESCE(SUM(CASE WHEN category NOT IN ({$knownPlaceholders}) THEN amount ELSE 0 END), 0) as other_amount,
                SUM(CASE WHEN category NOT IN ({$knownPlaceholders}) THEN 1 ELSE 0 END) as other_count
            ", $bindings)
            ->first();

        $serviceAmount = (float) ($row->service_amount ?? 0);
        $salesAmount = (float) ($row->sales_amount ?? 0);
        $otherAmount = (float) ($row->other_amount ?? 0);
        $total = $serviceAmount + $salesAmount + $otherAmount;

        $pct = static fn (float $part): float => $total > 0 ? round(($part / $total) * 100, 1) : 0.0;

        return [
            'total' => $total,
            'service' => [
                'amount' => $serviceAmount,
                'count' => (int) ($row->service_count ?? 0),
                'percentage' => $pct($serviceAmount),
            ],
            'sales' => [
                'amount' => $salesAmount,
                'count' => (int) ($row->sales_count ?? 0),
                'percentage' => $pct($salesAmount),
            ],
            'other' => [
                'amount' => $otherAmount,
                'count' => (int) ($row->other_count ?? 0),
                'percentage' => $pct($otherAmount),
            ],
        ];
    }

    protected function parseDateSafe(mixed $value): ?Carbon
    {
        if (! is_string($value) || trim($value) === '') {
            return null;
        }

        try {
            return Carbon::parse($value);
        } catch (\Throwable) {
            return null;
        }
    }

    protected function escapeCsvFormula(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }

    /**
     * Hitung ringkasan total pemasukan, pengeluaran, arus kas bersih, serta pemisahan Tunai vs Non-Tunai.
     */
    protected function calculateSummary(Builder $query): array
    {
        $row = $query->selectRaw("
            COALESCE(SUM(CASE WHEN type = 'income' THEN amount ELSE 0 END), 0) as total_income,
            COALESCE(SUM(CASE WHEN type = 'expense' THEN amount ELSE 0 END), 0) as total_expense,
            COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'cash' THEN amount ELSE 0 END), 0) as cash_in,
            COALESCE(SUM(CASE WHEN type = 'expense' AND payment_method = 'cash' THEN amount ELSE 0 END), 0) as cash_out,
            COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'transfer' THEN amount ELSE 0 END), 0) as transfer_in,
            COALESCE(SUM(CASE WHEN type = 'expense' AND payment_method = 'transfer' THEN amount ELSE 0 END), 0) as transfer_out,
            COALESCE(SUM(CASE WHEN type = 'income' AND payment_method = 'qris' THEN amount ELSE 0 END), 0) as qris_in,
            COALESCE(SUM(CASE WHEN type = 'expense' AND payment_method = 'qris' THEN amount ELSE 0 END), 0) as qris_out
        ")->first();

        $totalIncome = (float) ($row->total_income ?? 0);
        $totalExpense = (float) ($row->total_expense ?? 0);
        $cashIn = (float) ($row->cash_in ?? 0);
        $cashOut = (float) ($row->cash_out ?? 0);
        $transferNet = (float) ($row->transfer_in ?? 0) - (float) ($row->transfer_out ?? 0);
        $qrisNet = (float) ($row->qris_in ?? 0) - (float) ($row->qris_out ?? 0);

        return [
            'total_income' => $totalIncome,
            'total_expense' => $totalExpense,
            'net_cashflow' => $totalIncome - $totalExpense,
            'cash_in' => $cashIn,
            'cash_out' => $cashOut,
            'cash_net' => $cashIn - $cashOut,
            'transfer_net' => $transferNet,
            'qris_net' => $qrisNet,
            'non_cash_net' => $transferNet + $qrisNet,
        ];
    }

    /**
     * Cek apakah transaksi berasal dari input manual (tidak terkait nota Servis/POS/Trade-In/Procurement).
     */
    protected function isManualTransaction(Transaction $transaction): bool
    {
        return is_null($transaction->service_order_id)
            && is_null($transaction->pos_transaction_id)
            && is_null($transaction->purchase_order_id)
            && in_array($transaction->category, [
                TransactionCategory::OPERATIONAL,
                TransactionCategory::OTHER_INCOME,
            ], true);
    }

    protected function resolveFilterPeriodLabel(Request $request): string
    {
        $period = $request->input('period', 'all');

        return match ($period) {
            'today' => 'Hari Ini ('.Carbon::today()->translatedFormat('d M Y').')',
            'week' => '7 Hari Terakhir ('.Carbon::today()->subDays(6)->translatedFormat('d M').' - '.Carbon::today()->translatedFormat('d M Y').')',
            'month' => 'Bulan Ini ('.Carbon::now()->translatedFormat('F Y').')',
            default => ($request->filled('date_from') || $request->filled('date_to'))
                ? trim(($request->input('date_from') ?: 'Awal').' s/d '.($request->input('date_to') ?: 'Sekarang'))
                : 'Semua Periode',
        };
    }
}
