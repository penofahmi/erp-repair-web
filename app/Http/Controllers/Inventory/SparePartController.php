<?php

namespace App\Http\Controllers\Inventory;

use App\Http\Controllers\Controller;
use App\Models\SparePart;
use App\Support\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SparePartController extends Controller
{
    public function index(Request $request): Response
    {
        $isAdmin = (bool) auth()->user()?->can('inventory.view_cost_price');

        $query = SparePart::query()
            ->withCount(['serviceOrders', 'posTransactionItems']);

        // 1. Filter Pencarian (Nama atau SKU)
        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        // 2. Filter Ketersediaan Stok
        if ($filterStock = $request->input('filter_stock')) {
            match ($filterStock) {
                'available' => $query->where('stock', '>', 0),
                'low' => $query->whereBetween('stock', [1, 5])->where('is_always_indent', false),
                'critical' => $query->where('stock', '<=', 5)->where('is_always_indent', false),
                'empty' => $query->where('stock', 0)->where('is_always_indent', false),
                'minus' => $query->where('stock', '<', 0),
                default => null,
            };
        }

        // 3. Filter Sifat Barang
        if ($filterType = $request->input('filter_type')) {
            match ($filterType) {
                'ready' => $query->where('is_always_indent', false),
                'indent' => $query->where('is_always_indent', true),
                default => null,
            };
        }

        $spareparts = $query->latest('id')
            ->paginate($this->resolvePerPage($request))
            ->withQueryString()
            ->through(fn (SparePart $part) => [
                'id' => $part->id,
                'sku' => $part->sku,
                'name' => $part->name,
                'purchase_price' => $isAdmin ? (string) $part->purchase_price : null,
                'selling_price' => (string) $part->selling_price,
                'stock' => (int) $part->stock,
                'is_always_indent' => (bool) $part->is_always_indent,
                'service_orders_count' => (int) $part->service_orders_count,
                'pos_transaction_items_count' => (int) $part->pos_transaction_items_count,
            ]);

        $summary = [
            'total_sku' => SparePart::count(),
            'available_count' => SparePart::where('stock', '>', 0)->count(),
            'low_stock_count' => SparePart::whereBetween('stock', [1, 5])->where('is_always_indent', false)->count(),
            'empty_count' => SparePart::where('stock', 0)->where('is_always_indent', false)->count(),
            'minus_count' => SparePart::where('stock', '<', 0)->count(),
            'total_asset_value' => $isAdmin
                ? (float) (SparePart::selectRaw('COALESCE(SUM(CASE WHEN stock > 0 THEN stock * purchase_price ELSE 0 END), 0) as total')->value('total') ?? 0)
                : null,
        ];

        return Inertia::render('inventory/spareparts/index', [
            'spareparts' => $spareparts,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'filter_stock' => $request->input('filter_stock', 'all'),
                'filter_type' => $request->input('filter_type', 'all'),
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $sku = $request->filled('sku') ? strtoupper(trim((string) $request->input('sku'))) : null;
        $request->merge(['sku' => $sku]);

        if ($sku && SparePart::onlyTrashed()->where('sku', $sku)->exists()) {
            return back()->withErrors([
                'sku' => 'Kode SKU ini sudah ada di Arsip Data (Tempat Sampah). Silakan pulihkan barang lama atau gunakan SKU lain.',
            ])->withInput();
        }

        $validated = $request->validate([
            'sku' => ['nullable', 'string', 'max:50', Rule::unique('spare_parts', 'sku')],
            'name' => ['required', 'string', 'max:255'],
            'purchase_price' => ['required', 'numeric', 'min:0'],
            'selling_price' => ['required', 'numeric', 'min:0'],
            'is_always_indent' => ['boolean'],
        ], [
            'sku.unique' => 'Kode SKU ini sudah digunakan oleh sparepart lain.',
        ]);

        SparePart::create($validated);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Sparepart baru berhasil ditambahkan ke katalog.',
        ]);

        return back();
    }

    public function update(Request $request, SparePart $sparepart): RedirectResponse
    {
        $isAdmin = (bool) auth()->user()?->can('inventory.view_cost_price');
        $sku = $request->filled('sku') ? strtoupper(trim((string) $request->input('sku'))) : null;
        $request->merge(['sku' => $sku]);

        if ($sku && SparePart::onlyTrashed()->where('sku', $sku)->exists()) {
            return back()->withErrors([
                'sku' => 'Kode SKU ini sudah dipakai oleh barang di Arsip Data (Tempat Sampah).',
            ])->withInput();
        }

        $validated = $request->validate([
            'sku' => ['nullable', 'string', 'max:50', Rule::unique('spare_parts', 'sku')->ignore($sparepart->id)],
            'name' => ['required', 'string', 'max:255'],
            'purchase_price' => [$isAdmin ? 'required' : 'nullable', 'numeric', 'min:0'],
            'selling_price' => ['required', 'numeric', 'min:0'],
            'is_always_indent' => ['boolean'],
        ], [
            'sku.unique' => 'Kode SKU ini sudah digunakan oleh sparepart lain.',
        ]);

        if (! $isAdmin) {
            unset($validated['purchase_price']);
        }

        $sparepart->update($validated);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Data sparepart berhasil diperbarui.',
        ]);

        return back();
    }

    /**
     * Penyesuaian Stok (Stock Opname) khusus Administrator:
     * untuk input stok awal gudang, merapikan stok minus dari servis, atau koreksi barang rusak/hilang.
     */
    public function adjustStock(Request $request, SparePart $sparepart): RedirectResponse
    {
        $validated = $request->validate([
            'mode' => ['required', 'in:set,add,subtract'],
            'quantity' => ['required', 'integer', 'min:0'],
            'reason' => ['required', 'string', 'max:255'],
        ], [
            'quantity.required' => 'Jumlah stok wajib diisi.',
            'reason.required' => 'Alasan penyesuaian stok wajib diisi untuk jejak audit.',
        ]);

        $qty = (int) $validated['quantity'];
        $oldStock = 0;
        $newStock = 0;

        $errorMessage = null;

        DB::transaction(function () use ($sparepart, $validated, $qty, &$oldStock, &$newStock, &$errorMessage) {
            $locked = SparePart::whereKey($sparepart->id)->lockForUpdate()->firstOrFail();
            $oldStock = (int) $locked->stock;

            $computed = match ($validated['mode']) {
                'add' => $oldStock + $qty,
                'subtract' => $oldStock - $qty,
                default => $qty,
            };

            if ($validated['mode'] === 'subtract' && $qty > 0 && $computed < 0) {
                $errorMessage = "Stok tidak cukup untuk dikurangi {$qty} pcs (Stok saat ini: {$oldStock}).";

                return;
            }

            $newStock = $computed;
            $locked->update(['stock' => $newStock]);
        });

        if ($errorMessage !== null) {
            return back()->withErrors([
                'quantity' => $errorMessage,
            ]);
        }

        Log::info("Stock Opname SparePart #{$sparepart->id} ({$sparepart->name})", [
            'user_id' => auth()->id(),
            'user_name' => auth()->user()?->name,
            'mode' => $validated['mode'],
            'old_stock' => $oldStock,
            'new_stock' => $newStock,
            'reason' => $validated['reason'],
        ]);

        ActivityLogger::record(
            'inventory',
            'adjust_stock',
            "Penyesuaian stok {$sparepart->name}: {$oldStock} → {$newStock} Pcs ({$validated['reason']})",
            $sparepart,
            [
                'sparepart' => $sparepart->name,
                'old_stock' => $oldStock,
                'new_stock' => $newStock,
                'reason' => $validated['reason'],
            ],
            'warning',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Stok {$sparepart->name} disesuaikan: {$oldStock} → {$newStock} Pcs ({$validated['reason']}).",
        ]);

        return back();
    }

    public function destroy(SparePart $sparepart): RedirectResponse
    {
        if ($sparepart->stock > 0) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Tidak dapat menghapus barang yang masih memiliki stok fisik. Nolkan stok lewat Stock Opname terlebih dahulu.',
            ]);

            return back();
        }

        if ($sparepart->stock < 0) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => "Stok barang masih MINUS ({$sparepart->stock}). Rapikan stok lewat Stock Opname/Pengadaan sebelum menghapus.",
            ]);

            return back();
        }

        $sparepartName = $sparepart->name;
        $sparepart->delete();

        ActivityLogger::record(
            'inventory',
            'delete',
            "Memindahkan sparepart {$sparepartName} ke Arsip Data",
            $sparepart,
            ['sparepart' => $sparepartName],
            'warning',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Sparepart {$sparepart->name} berhasil dipindahkan ke Arsip Data.",
        ]);

        return back();
    }
}
