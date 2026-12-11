<?php

namespace App\Http\Controllers\Sales;

use App\Enums\ProductStatus;
use App\Enums\TradeInDisposition;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\PurchaseOrder;
use App\Models\Transaction;
use App\Support\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class TradeInController extends Controller
{
    private function normalizePhone(?string $value): string
    {
        if (! $value) {
            return '';
        }
        $clean = preg_replace('/[^0-9]/', '', $value) ?? '';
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
     * Menampilkan daftar pembelian barang bekas beserta tujuan unit & tautan katalog.
     */
    public function index(Request $request): Response
    {
        $query = PurchaseOrder::with([
            'customer' => fn ($q) => $q->withTrashed(),
            'user:id,name',
            'transaction:id,purchase_order_id,payment_method',
            'catalogProduct:id,name,slug,status,deleted_at',
            'catalogVariant:id,product_id,label,processor,ram,storage,vga,selling_price,stock_qty',
        ]);

        if ($search = trim((string) $request->input('search', ''))) {
            $normalizedPhone = $this->normalizePhone($search);
            $query->where(function ($q) use ($search, $normalizedPhone) {
                $q->where('item_name', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('purchase_number', 'like', "%{$search}%")
                    ->orWhere('serial_number', 'like', "%{$search}%")
                    ->orWhereHas('customer', function ($qc) use ($search, $normalizedPhone) {
                        $qc->withTrashed()
                            ->where('name', 'like', "%{$search}%")
                            ->orWhere('phone', 'like', "%{$search}%");
                        if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                            $qc->orWhere('phone', 'like', "%{$normalizedPhone}%");
                        }
                    });
            });
        }

        if ($method = $request->input('payment_method')) {
            if ($method !== 'all') {
                $query->whereHas('transaction', fn ($q) => $q->where('payment_method', $method));
            }
        }

        if ($disposition = $request->input('disposition')) {
            if (in_array($disposition, TradeInDisposition::values(), true)) {
                $query->where('disposition', $disposition);
            }
        }

        if ($request->filled('date_from')) {
            $query->whereDate('created_at', '>=', $request->input('date_from'));
        }

        if ($request->filled('date_to')) {
            $query->whereDate('created_at', '<=', $request->input('date_to'));
        }

        $filteredCount = (clone $query)->count();
        $filteredExpense = (float) (clone $query)->sum('purchase_price');
        $monthExpense = (float) PurchaseOrder::whereYear('created_at', now()->year)
            ->whereMonth('created_at', now()->month)
            ->sum('purchase_price');

        $catalogCount = PurchaseOrder::whereNotNull('catalog_product_id')->count();
        $inspectionCount = PurchaseOrder::whereNull('catalog_product_id')
            ->where('disposition', TradeInDisposition::Inspection->value)
            ->count();
        $cannibalCount = PurchaseOrder::where('disposition', TradeInDisposition::Cannibal->value)->count();

        $tradeIns = $query->latest()
            ->paginate($this->resolvePerPage($request))
            ->withQueryString()
            ->through(function (PurchaseOrder $po) {
                $disposition = $po->disposition instanceof TradeInDisposition
                    ? $po->disposition
                    : TradeInDisposition::tryFrom((string) $po->disposition) ?? TradeInDisposition::Inspection;

                $isPromoted = $po->catalog_product_id !== null;

                return [
                    'id' => $po->id,
                    'purchase_number' => $po->purchase_number,
                    'customer_id' => $po->customer_id,
                    'item_name' => $po->item_name,
                    'brand' => $po->brand,
                    'serial_number' => $po->serial_number,
                    'specification_summary' => $po->specification_summary,
                    'condition_notes' => $po->condition_notes,
                    'purchase_price' => (float) $po->purchase_price,
                    'disposition' => $disposition->value,
                    'disposition_label' => $disposition->label(),
                    'is_promoted' => $isPromoted,
                    'catalog_product' => $po->catalogProduct ? [
                        'id' => $po->catalogProduct->id,
                        'name' => $po->catalogProduct->name,
                        'slug' => $po->catalogProduct->slug,
                        'status' => $po->catalogProduct->status instanceof ProductStatus
                            ? $po->catalogProduct->status->value
                            : (string) $po->catalogProduct->status,
                        'is_deleted' => $po->catalogProduct->trashed(),
                    ] : null,
                    'catalog_variant' => $po->catalogVariant ? [
                        'id' => $po->catalogVariant->id,
                        'label' => $po->catalogVariant->displayLabel(),
                        'specs' => $po->catalogVariant->specSummary(),
                        'selling_price' => (float) $po->catalogVariant->selling_price,
                        'stock_qty' => (int) $po->catalogVariant->stock_qty,
                    ] : null,
                    'payment_method' => $po->transaction?->payment_method ?? 'cash',
                    'user_name' => $po->user?->name ?? 'Admin',
                    'customer' => $po->customer ? [
                        'id' => $po->customer->id,
                        'name' => $po->customer->name,
                        'phone' => $po->customer->phone,
                    ] : null,
                    'created_at' => $po->created_at?->toISOString(),
                ];
            });

        $catalogOptions = Product::query()
            ->with('variants')
            ->latest('id')
            ->limit(100)
            ->get()
            ->map(function (Product $product) {
                return [
                    'id' => $product->id,
                    'name' => $product->name,
                    'brand' => $product->brand,
                    'warranty_days' => (int) $product->warranty_days,
                    'variants' => $product->variants->map(fn (ProductVariant $variant) => [
                        'id' => $variant->id,
                        'label' => $variant->displayLabel(),
                        'specs' => $variant->specSummary(),
                        'selling_price' => (float) $variant->selling_price,
                        'stock_qty' => (int) $variant->stock_qty,
                    ])->values()->all(),
                ];
            })
            ->values()
            ->all();

        return Inertia::render('sales/trade-in/index', [
            'tradeIns' => $tradeIns,
            'catalogOptions' => $catalogOptions,
            'summary' => [
                'total_count' => $filteredCount,
                'month_expense' => $monthExpense,
                'filtered_expense' => $filteredExpense,
                'catalog_count' => $catalogCount,
                'inspection_count' => $inspectionCount,
                'cannibal_count' => $cannibalCount,
            ],
            'filters' => [
                'search' => $request->input('search', ''),
                'payment_method' => $request->input('payment_method', 'all'),
                'disposition' => $request->input('disposition', 'all'),
                'date_from' => $request->input('date_from', ''),
                'date_to' => $request->input('date_to', ''),
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    /**
     * Menyimpan data pembelian barang bekas, mencatat pengeluaran kas,
     * dan langsung menerbitkan ke katalog jika tujuan unit adalah siap jual.
     */
    public function store(Request $request): RedirectResponse
    {
        $disposition = (string) $request->input('disposition', TradeInDisposition::Inspection->value);
        $isCatalogReady = $disposition === TradeInDisposition::CatalogReady->value;
        $catalogMode = (string) $request->input('catalog_mode', 'new_product');

        $rules = [
            'phone' => ['required', 'string', 'max:20'],
            'name' => ['required', 'string', 'max:255'],
            'item_name' => ['required', 'string', 'max:255'],
            'brand' => ['nullable', 'string', 'max:50'],
            'serial_number' => ['nullable', 'string', 'max:255'],
            'specification_summary' => ['required', 'string'],
            'condition_notes' => ['required', 'string'],
            'purchase_price' => ['required', 'numeric', 'min:0'],
            'payment_method' => ['nullable', 'in:cash,transfer,qris'],
            'disposition' => ['nullable', Rule::in(TradeInDisposition::values())],
        ];

        if ($isCatalogReady) {
            $rules['catalog_mode'] = ['required', Rule::in(['new_product', 'existing_variant', 'new_variant'])];

            if ($catalogMode === 'existing_variant') {
                $rules['target_product_id'] = ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')];
                $rules['target_variant_id'] = ['required', 'integer', Rule::exists('product_variants', 'id')];
            } elseif ($catalogMode === 'new_variant') {
                $rules['target_product_id'] = ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')];
                $rules['variant_label'] = ['nullable', 'string', 'max:120'];
                $rules['processor'] = ['nullable', 'string', 'max:100'];
                $rules['ram'] = ['nullable', 'string', 'max:50'];
                $rules['storage'] = ['nullable', 'string', 'max:100'];
                $rules['vga'] = ['nullable', 'string', 'max:100'];
                $rules['selling_price'] = ['required', 'numeric', 'min:0'];
            } else {
                $rules['catalog_name'] = ['nullable', 'string', 'max:255'];
                $rules['variant_label'] = ['nullable', 'string', 'max:120'];
                $rules['processor'] = ['nullable', 'string', 'max:100'];
                $rules['ram'] = ['nullable', 'string', 'max:50'];
                $rules['storage'] = ['nullable', 'string', 'max:100'];
                $rules['vga'] = ['nullable', 'string', 'max:100'];
                $rules['selling_price'] = ['required', 'numeric', 'min:0'];
                $rules['warranty_days'] = ['nullable', 'integer', 'min:0'];
            }
        }

        $validated = $request->validate($rules, [
            'selling_price.required' => 'Harga jual katalog wajib diisi.',
            'target_product_id.required' => 'Pilih produk katalog tujuan terlebih dahulu.',
            'target_variant_id.required' => 'Pilih varian spesifikasi tujuan terlebih dahulu.',
        ]);

        try {
            $catalogSummary = null;

            DB::transaction(function () use ($validated, $disposition, $isCatalogReady, $catalogMode, &$catalogSummary) {
                $normalizedPhone = $this->normalizePhone($validated['phone']);
                $customer = Customer::firstOrCreate(
                    ['phone' => $normalizedPhone !== '' ? $normalizedPhone : $validated['phone']],
                    ['name' => $validated['name']]
                );

                $datePrefix = 'TRD-'.now()->format('Ymd').'-';
                $lastOrder = PurchaseOrder::withTrashed()
                    ->where('purchase_number', 'like', $datePrefix.'%')
                    ->orderBy('purchase_number', 'desc')
                    ->lockForUpdate()
                    ->first();

                $nextSequence = $lastOrder ? (int) substr($lastOrder->purchase_number, -4) + 1 : 1;
                $purchaseNumber = $datePrefix.str_pad((string) $nextSequence, 4, '0', STR_PAD_LEFT);

                $purchaseOrder = PurchaseOrder::create([
                    'purchase_number' => $purchaseNumber,
                    'customer_id' => $customer->id,
                    'item_name' => $validated['item_name'],
                    'brand' => $validated['brand'] ?? null,
                    'serial_number' => $validated['serial_number'] ?? null,
                    'specification_summary' => $validated['specification_summary'],
                    'condition_notes' => $validated['condition_notes'],
                    'purchase_price' => $validated['purchase_price'],
                    'disposition' => $disposition,
                    'user_id' => auth()->id(),
                ]);

                if ((float) $validated['purchase_price'] > 0) {
                    Transaction::create([
                        'purchase_order_id' => $purchaseOrder->id,
                        'user_id' => auth()->id(),
                        'type' => TransactionType::EXPENSE,
                        'category' => TransactionCategory::TRADE_IN,
                        'amount' => $validated['purchase_price'],
                        'notes' => "Pembelian unit {$validated['item_name']} dari {$customer->name} (No: {$purchaseNumber})",
                        'transaction_date' => now(),
                        'payment_method' => $validated['payment_method'] ?? 'cash',
                    ]);
                }

                if ($isCatalogReady) {
                    $result = $this->attachPurchaseToCatalog($purchaseOrder, [
                        'catalog_mode' => $catalogMode,
                        'name' => $validated['catalog_name'] ?? $validated['item_name'],
                        'brand' => $validated['brand'] ?? null,
                        'target_product_id' => $validated['target_product_id'] ?? null,
                        'target_variant_id' => $validated['target_variant_id'] ?? null,
                        'variant_label' => $validated['variant_label'] ?? null,
                        'processor' => $validated['processor'] ?? null,
                        'ram' => $validated['ram'] ?? null,
                        'storage' => $validated['storage'] ?? null,
                        'vga' => $validated['vga'] ?? null,
                        'selling_price' => $validated['selling_price'] ?? 0,
                        'warranty_days' => $validated['warranty_days'] ?? 30,
                        'condition_notes' => $validated['condition_notes'] ?? null,
                    ]);

                    $catalogSummary = $result['product']->name;
                }

                ActivityLogger::record(
                    action: 'trade_in.created',
                    module: 'sales',
                    description: "Mencatat pembelian bekas {$purchaseOrder->purchase_number} ({$purchaseOrder->item_name})",
                    subject: $purchaseOrder,
                    properties: [
                        'disposition' => $disposition,
                        'purchase_price' => (float) $purchaseOrder->purchase_price,
                        'catalog_product_id' => $purchaseOrder->catalog_product_id,
                    ],
                );
            });

            $message = $catalogSummary !== null
                ? "Pembelian dicatat dan unit {$catalogSummary} langsung diterbitkan ke katalog."
                : 'Pembelian barang bekas berhasil dicatat dan memotong kas toko.';

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $message,
            ]);

            return back();
        } catch (\RuntimeException $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $e->getMessage(),
            ]);

            return back()->withInput();
        } catch (\Throwable $e) {
            Log::error('Gagal mencatat transaksi trade-in: '.$e->getMessage());
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Terjadi kesalahan saat mencatat transaksi pembelian. Silakan coba lagi.',
            ]);

            return back()->withInput();
        }
    }

    /**
     * Memasukkan unit hasil pembelian bekas ke Katalog Produk
     * (buat produk baru, tambah stok varian sama, atau tambah varian spek baru).
     */
    public function promoteToCatalog(Request $request, PurchaseOrder $purchaseOrder): RedirectResponse
    {
        $catalogMode = (string) $request->input('catalog_mode', 'new_product');

        $rules = [
            'catalog_mode' => ['nullable', Rule::in(['new_product', 'existing_variant', 'new_variant'])],
            'condition_notes' => ['nullable', 'string'],
        ];

        if ($catalogMode === 'existing_variant') {
            $rules['target_product_id'] = ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')];
            $rules['target_variant_id'] = ['required', 'integer', Rule::exists('product_variants', 'id')];
        } elseif ($catalogMode === 'new_variant') {
            $rules['target_product_id'] = ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')];
            $rules['variant_label'] = ['nullable', 'string', 'max:120'];
            $rules['processor'] = ['nullable', 'string', 'max:100'];
            $rules['ram'] = ['nullable', 'string', 'max:50'];
            $rules['storage'] = ['nullable', 'string', 'max:100'];
            $rules['vga'] = ['nullable', 'string', 'max:100'];
            $rules['selling_price'] = ['required', 'numeric', 'min:0'];
        } else {
            $rules['name'] = ['required', 'string', 'max:255'];
            $rules['brand'] = ['nullable', 'string', 'max:50'];
            $rules['variant_label'] = ['nullable', 'string', 'max:120'];
            $rules['processor'] = ['nullable', 'string', 'max:100'];
            $rules['ram'] = ['nullable', 'string', 'max:50'];
            $rules['storage'] = ['nullable', 'string', 'max:100'];
            $rules['vga'] = ['nullable', 'string', 'max:100'];
            $rules['selling_price'] = ['required', 'numeric', 'min:0'];
            $rules['warranty_days'] = ['required', 'integer', 'min:0'];
        }

        $validated = $request->validate($rules, [
            'selling_price.required' => 'Harga jual katalog wajib diisi.',
            'target_product_id.required' => 'Pilih produk katalog tujuan terlebih dahulu.',
            'target_variant_id.required' => 'Pilih varian spesifikasi tujuan terlebih dahulu.',
        ]);

        $refMarker = "[Trade-In: {$purchaseOrder->purchase_number}]";
        $alreadyPromoted = $purchaseOrder->catalog_product_id !== null
            || Product::withTrashed()->where('condition_notes', 'like', "%{$refMarker}%")->exists();

        if ($alreadyPromoted) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => "Unit {$purchaseOrder->purchase_number} sudah pernah dimasukkan ke Katalog Produk.",
            ]);

            return back();
        }

        try {
            $result = DB::transaction(function () use ($purchaseOrder, $validated, $catalogMode) {
                $attached = $this->attachPurchaseToCatalog($purchaseOrder, [
                    ...$validated,
                    'catalog_mode' => $catalogMode,
                ]);

                $purchaseOrder->forceFill([
                    'disposition' => TradeInDisposition::CatalogReady,
                ])->save();

                ActivityLogger::record(
                    action: 'trade_in.promoted',
                    module: 'sales',
                    description: "Menerbitkan {$purchaseOrder->purchase_number} ke katalog {$attached['product']->name}",
                    subject: $purchaseOrder,
                    properties: [
                        'catalog_mode' => $catalogMode,
                        'catalog_product_id' => $attached['product']->id,
                        'catalog_variant_id' => $attached['variant']->id,
                    ],
                );

                return $attached;
            });

            $msg = match ($catalogMode) {
                'existing_variant' => "Stok varian {$result['variant']->displayLabel()} pada {$result['product']->name} berhasil ditambah (+1 unit).",
                'new_variant' => "Varian spesifikasi baru berhasil ditambahkan ke {$result['product']->name}.",
                default => "Unit {$result['product']->name} berhasil dimasukkan ke Katalog Produk.",
            };

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $msg,
            ]);

            return back();
        } catch (\RuntimeException $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $e->getMessage(),
            ]);

            return back();
        }
    }

    /**
     * Mengubah tujuan unit pembelian bekas (Perlu Cek / Kanibal) selama belum diterbitkan ke katalog.
     */
    public function updateDisposition(Request $request, PurchaseOrder $purchaseOrder): RedirectResponse
    {
        if ($purchaseOrder->catalog_product_id !== null) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Unit yang sudah masuk katalog tidak dapat diubah tujuannya.',
            ]);

            return back();
        }

        $validated = $request->validate([
            'disposition' => ['required', Rule::in([
                TradeInDisposition::Inspection->value,
                TradeInDisposition::Cannibal->value,
            ])],
        ]);

        $purchaseOrder->update([
            'disposition' => $validated['disposition'],
        ]);

        $newEnum = TradeInDisposition::from($validated['disposition']);

        ActivityLogger::record(
            action: 'trade_in.disposition_updated',
            module: 'sales',
            description: "Mengubah tujuan unit {$purchaseOrder->purchase_number} menjadi {$newEnum->label()}",
            subject: $purchaseOrder,
            properties: ['disposition' => $newEnum->value],
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Tujuan unit {$purchaseOrder->purchase_number} diperbarui menjadi {$newEnum->label()}.",
        ]);

        return back();
    }

    /**
     * @param  array<string, mixed>  $payload
     * @return array{product: Product, variant: ProductVariant}
     */
    private function attachPurchaseToCatalog(PurchaseOrder $purchaseOrder, array $payload): array
    {
        $catalogMode = (string) ($payload['catalog_mode'] ?? 'new_product');
        $refMarker = "[Trade-In: {$purchaseOrder->purchase_number}]";
        $baseNotes = trim((string) ($payload['condition_notes'] ?? $purchaseOrder->condition_notes ?? ''));
        $notesWithRef = $baseNotes !== '' ? "{$baseNotes}\n{$refMarker}" : $refMarker;

        if ($catalogMode === 'existing_variant') {
            $product = Product::lockForUpdate()->findOrFail((int) $payload['target_product_id']);
            $variant = ProductVariant::where('product_id', $product->id)
                ->lockForUpdate()
                ->find((int) $payload['target_variant_id']);

            if (! $variant) {
                throw new \RuntimeException('Varian spesifikasi tidak sesuai dengan produk katalog yang dipilih.');
            }

            $variant->increment('stock_qty', 1);
            $product->syncFromVariants();

            $purchaseOrder->forceFill([
                'catalog_product_id' => $product->id,
                'catalog_variant_id' => $variant->id,
            ])->save();

            return ['product' => $product->fresh(), 'variant' => $variant->fresh()];
        }

        if ($catalogMode === 'new_variant') {
            $product = Product::lockForUpdate()->findOrFail((int) $payload['target_product_id']);
            $nextSort = ((int) $product->variants()->max('sort_order')) + 1;

            $variant = $product->variants()->create([
                'label' => trim((string) ($payload['variant_label'] ?? '')) ?: null,
                'processor' => trim((string) ($payload['processor'] ?? '')) ?: null,
                'ram' => trim((string) ($payload['ram'] ?? '')) ?: null,
                'storage' => trim((string) ($payload['storage'] ?? '')) ?: null,
                'vga' => trim((string) ($payload['vga'] ?? '')) ?: null,
                'condition_notes' => $notesWithRef,
                'purchase_price' => $purchaseOrder->purchase_price,
                'selling_price' => (float) ($payload['selling_price'] ?? 0),
                'stock_qty' => 1,
                'booked_qty' => 0,
                'sold_qty' => 0,
                'sort_order' => $nextSort,
            ]);

            $product->syncFromVariants();

            $purchaseOrder->forceFill([
                'catalog_product_id' => $product->id,
                'catalog_variant_id' => $variant->id,
            ])->save();

            return ['product' => $product->fresh(), 'variant' => $variant];
        }

        $productName = trim((string) ($payload['name'] ?? $purchaseOrder->item_name));
        $brand = trim((string) ($payload['brand'] ?? $purchaseOrder->brand ?? ''));

        $product = Product::create([
            'slug' => Str::slug($productName).'-'.strtolower(Str::random(6)),
            'name' => $productName,
            'brand' => $brand !== '' ? $brand : null,
            'processor' => trim((string) ($payload['processor'] ?? '')) ?: null,
            'ram' => trim((string) ($payload['ram'] ?? '')) ?: null,
            'storage' => trim((string) ($payload['storage'] ?? '')) ?: null,
            'vga' => trim((string) ($payload['vga'] ?? '')) ?: null,
            'condition_notes' => $notesWithRef,
            'purchase_price' => $purchaseOrder->purchase_price,
            'selling_price' => (float) ($payload['selling_price'] ?? 0),
            'warranty_days' => (int) ($payload['warranty_days'] ?? 30),
            'stock_qty' => 1,
            'booked_qty' => 0,
            'sold_qty' => 0,
            'status' => ProductStatus::READY,
        ]);

        $variant = $product->variants()->create([
            'label' => trim((string) ($payload['variant_label'] ?? '')) ?: null,
            'processor' => $product->processor,
            'ram' => $product->ram,
            'storage' => $product->storage,
            'vga' => $product->vga,
            'condition_notes' => $notesWithRef,
            'purchase_price' => $purchaseOrder->purchase_price,
            'selling_price' => (float) ($payload['selling_price'] ?? 0),
            'stock_qty' => 1,
            'booked_qty' => 0,
            'sold_qty' => 0,
            'sort_order' => 0,
        ]);

        $product->syncFromVariants();

        $purchaseOrder->forceFill([
            'catalog_product_id' => $product->id,
            'catalog_variant_id' => $variant->id,
        ])->save();

        return ['product' => $product->fresh(), 'variant' => $variant];
    }
}
