<?php

namespace App\Http\Controllers\Inventory;

use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Http\Controllers\Controller;
use App\Models\SparePart;
use App\Models\Transaction;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class ProcurementController extends Controller
{
    /**
     * Menampilkan riwayat pengadaan stok sparepart dengan filter lengkap dan KPI.
     */
    public function index(Request $request): Response
    {
        $query = Transaction::with(['user' => fn ($q) => $q->withTrashed()->select('id', 'name')])
            ->where('category', TransactionCategory::BUY_SPAREPART->value);

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('notes', 'like', "%{$search}%")
                    ->orWhereHas('user', fn ($u) => $u->withTrashed()->where('name', 'like', "%{$search}%"));
            });
        }

        if ($method = $request->input('payment_method')) {
            if ($method !== 'all') {
                $query->where('payment_method', $method);
            }
        }

        if ($request->filled('date_from')) {
            $query->whereDate('transaction_date', '>=', $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('transaction_date', '<=', $request->input('date_to'));
        }

        $filteredCount = (clone $query)->count();
        $filteredExpense = (float) (clone $query)->sum('amount');

        $monthExpense = (float) Transaction::where('category', TransactionCategory::BUY_SPAREPART->value)
            ->whereYear('transaction_date', now()->year)
            ->whereMonth('transaction_date', now()->month)
            ->sum('amount');

        $procurements = $query->latest('transaction_date')
            ->paginate($this->resolvePerPage($request))
            ->withQueryString();

        return Inertia::render('inventory/procurement/index', [
            'procurements' => $procurements,
            'summary' => [
                'total_count' => $filteredCount,
                'filtered_expense' => $filteredExpense,
                'month_expense' => $monthExpense,
            ],
            'filters' => [
                'search' => $request->input('search', ''),
                'payment_method' => $request->input('payment_method', 'all'),
                'date_from' => $request->input('date_from', ''),
                'date_to' => $request->input('date_to', ''),
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    /**
     * Menyimpan transaksi pengadaan, mengupdate stok, harga terbaru, dan mencatat pengeluaran kas.
     */
    public function store(Request $request): RedirectResponse
    {
        $canViewCostPrice = (bool) $request->user()?->can('inventory.view_cost_price');

        $validated = $request->validate([
            'spare_part_id' => ['required', Rule::exists('spare_parts', 'id')->whereNull('deleted_at')],
            'quantity' => ['required', 'integer', 'min:1'],
            'new_purchase_price' => [$canViewCostPrice ? 'required' : 'nullable', 'numeric', 'min:0'],
            'new_selling_price' => ['required', 'numeric', 'min:0'],
            'total_expense' => ['nullable', 'numeric', 'min:0'],
            'supplier_note' => ['nullable', 'string', 'max:255'],
            'payment_method' => ['nullable', 'in:cash,transfer,qris'],
        ], [
            'spare_part_id.required' => 'Silakan pilih sparepart dari daftar pencarian terlebih dahulu.',
            'quantity.min' => 'Jumlah beli minimal 1 pcs.',
        ]);

        try {
            DB::transaction(function () use ($validated, $canViewCostPrice) {
                $sparepart = SparePart::lockForUpdate()->findOrFail($validated['spare_part_id']);

                // Hitung total pengeluaran secara otoritatif di server agar tidak dapat dimanipulasi dari client
                $unitPurchasePrice = $canViewCostPrice
                    ? (float) $validated['new_purchase_price']
                    : (float) $sparepart->purchase_price;
                $computedExpense = round((int) $validated['quantity'] * $unitPurchasePrice, 2);

                $catatanBelanja = "Belanja {$validated['quantity']} Pcs {$sparepart->name}";
                if (! empty($validated['supplier_note'])) {
                    $catatanBelanja .= ". Supplier/Nota: {$validated['supplier_note']}";
                }

                Transaction::create([
                    'user_id' => auth()->id(),
                    'type' => TransactionType::EXPENSE,
                    'category' => TransactionCategory::BUY_SPAREPART,
                    'amount' => $computedExpense,
                    'notes' => $catatanBelanja,
                    'transaction_date' => now(),
                    'payment_method' => $validated['payment_method'] ?? 'cash',
                ]);

                $updatePayload = [
                    'stock' => $sparepart->stock + $validated['quantity'],
                    'selling_price' => $validated['new_selling_price'],
                ];
                if ($canViewCostPrice) {
                    $updatePayload['purchase_price'] = $unitPurchasePrice;
                }

                $sparepart->update($updatePayload);
            });

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => 'Pengadaan berhasil dicatat. Stok, harga katalog, dan arus kas telah diperbarui!',
            ]);

            return back();
        } catch (\Throwable $e) {
            Log::error('Gagal memproses pengadaan sparepart: '.$e->getMessage());
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Terjadi kesalahan saat memproses pengadaan. Silakan coba lagi.',
            ]);

            return back();
        }
    }
}
