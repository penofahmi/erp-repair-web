<?php

namespace App\Http\Controllers\Sales;

use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Http\Controllers\Controller;
use App\Models\PosTransaction;
use App\Models\PosTransactionItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SparePart;
use App\Models\StoreSetting;
use App\Models\Transaction;
use App\Models\Warranty;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Point of Sale (POS) Controller
 * Menangani transaksi retail untuk sparepart dan unit laptop/PC secara atomik.
 * Seluruh harga item, subtotal, total, dan diskon dihitung ulang dari database di backend.
 */
class PosController extends Controller
{
    /**
     * Menampilkan antarmuka Kasir (POS) beserta riwayat transaksi hari ini untuk cetak ulang struk.
     */
    public function index(): Response
    {
        $store = StoreSetting::first();

        $todayTransactions = PosTransaction::with([
            'user:id,name',
            'customer' => fn ($q) => $q->withTrashed()->select('id', 'name', 'phone'),
            'items.product' => fn ($q) => $q->withTrashed()->select('id', 'name'),
            'items.productVariant:id,product_id,label,processor,ram,storage,vga',
            'items.sparePart' => fn ($q) => $q->withTrashed()->select('id', 'name'),
            'warranties',
        ])
            ->whereDate('created_at', today())
            ->latest()
            ->limit(25)
            ->get()
            ->map(fn (PosTransaction $tx) => [
                'id' => $tx->id,
                'invoice_number' => $tx->invoice_number,
                'date' => Carbon::parse($tx->created_at)->locale('id')->translatedFormat('d M Y, H:i'),
                'cashier_name' => $tx->user?->name ?? 'Kasir',
                'customer_name' => $tx->customer?->name ?? 'Pelanggan Umum',
                'payment_method' => $tx->payment_method,
                'total_amount' => (float) $tx->total_amount,
                'discount' => (float) $tx->discount,
                'final_amount' => (float) $tx->final_amount,
                'paid_amount' => (float) $tx->paid_amount,
                'change' => max(0, (float) $tx->paid_amount - (float) $tx->final_amount),
                'items' => $tx->items->map(function (PosTransactionItem $it) {
                    $baseName = $it->product?->name ?? $it->sparePart?->name ?? 'Item';
                    $variantLabel = $it->productVariant ? $it->productVariant->displayLabel() : null;

                    return [
                        'name' => $variantLabel && $it->product ? "{$baseName} ({$variantLabel})" : $baseName,
                        'quantity' => (int) $it->quantity,
                        'price' => (float) $it->price,
                        'subtotal' => (float) $it->subtotal,
                    ];
                })->values(),
                'warranties' => $tx->warranties->map(fn (Warranty $w) => [
                    'warranty_code' => $w->warranty_code,
                    'end_date' => $w->end_date ? Carbon::parse($w->end_date)->locale('id')->translatedFormat('d M Y') : '-',
                ])->values(),
            ]);

        return Inertia::render('sales/pos/index', [
            'todayTransactions' => $todayTransactions,
            'storeInfo' => [
                'name' => $store?->store_name ?: 'Anugerah Computer',
                'address' => $store?->address ?: '',
                'phone' => $store?->phone ?: '',
                'logo_path' => $store?->logo_path ?: null,
            ],
        ]);
    }

    /**
     * Memproses pembayaran atomik:
     * 1. Hitung ulang 100% harga & subtotal dari database (anti manipulasi client).
     * 2. Kunci baris (lockForUpdate), potong stok sparepart, ubah laptop -> sold.
     * 3. Terbitkan kartu garansi otomatis untuk laptop yang memiliki warranty_days > 0.
     * 4. Catat pemasukan ke Buku Kas (POS_RETAIL).
     */
    public function store(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'customer_id' => ['nullable', Rule::exists('customers', 'id')->whereNull('deleted_at')],
            'cart_items' => ['required', 'array', 'min:1'],
            'cart_items.*.type' => ['required', 'in:sparepart,product'],
            'cart_items.*.id' => ['required', 'integer'],
            'cart_items.*.variant_id' => ['nullable', 'integer'],
            'cart_items.*.quantity' => ['required', 'integer', 'min:1'],
            'discount' => ['required', 'numeric', 'min:0'],
            'paid_amount' => ['required', 'numeric', 'min:0'],
            'payment_method' => ['required', 'in:cash,transfer,qris'],
        ]);

        try {
            $invoiceNumber = 'INV-'.date('Ymd').'-'.strtoupper(Str::random(5));
            $receiptItems = [];
            $issuedWarranties = [];

            $pos = DB::transaction(function () use ($validated, $invoiceNumber, &$receiptItems, &$issuedWarranties) {
                $preparedItems = [];
                $computedTotal = 0.0;

                // Agregasi sparepart & produk/varian lalu urutkan ID untuk mencegah deadlock
                $sparepartQuantities = [];
                $productEntries = [];

                foreach ($validated['cart_items'] as $item) {
                    $id = (int) $item['id'];
                    $qty = (int) $item['quantity'];

                    if ($item['type'] === 'sparepart') {
                        $sparepartQuantities[$id] = ($sparepartQuantities[$id] ?? 0) + $qty;
                    } elseif ($item['type'] === 'product') {
                        $variantId = isset($item['variant_id']) && $item['variant_id'] ? (int) $item['variant_id'] : 0;
                        $key = "{$id}:{$variantId}";
                        if (! isset($productEntries[$key])) {
                            $productEntries[$key] = [
                                'product_id' => $id,
                                'variant_id' => $variantId > 0 ? $variantId : null,
                                'quantity' => 0,
                            ];
                        }
                        $productEntries[$key]['quantity'] += $qty;
                    }
                }

                ksort($sparepartQuantities);
                ksort($productEntries);

                // Fase 1: Kunci semua item secara terurut & hitung total resmi dari database
                foreach ($sparepartQuantities as $sparepartId => $qty) {
                    $sparepart = SparePart::lockForUpdate()->findOrFail($sparepartId);

                    if (! $sparepart->is_always_indent && $sparepart->stock < $qty) {
                        throw new \RuntimeException(
                            "Stok {$sparepart->name} tidak mencukupi (tersedia: {$sparepart->stock}, diminta: {$qty})."
                        );
                    }

                    $unitPrice = (float) $sparepart->selling_price;
                    $subtotal = $unitPrice * $qty;
                    $computedTotal += $subtotal;

                    $preparedItems[] = [
                        'type' => 'sparepart',
                        'model' => $sparepart,
                        'quantity' => $qty,
                        'price' => $unitPrice,
                        'subtotal' => $subtotal,
                    ];
                }

                foreach ($productEntries as $entry) {
                    $product = Product::lockForUpdate()->findOrFail($entry['product_id']);
                    $qty = (int) $entry['quantity'];

                    if ($entry['variant_id'] !== null) {
                        $variant = ProductVariant::where('product_id', $product->id)
                            ->lockForUpdate()
                            ->find($entry['variant_id']);

                        if (! $variant) {
                            throw new \RuntimeException("Varian produk {$product->name} tidak ditemukan.");
                        }
                    } else {
                        $variant = $product->variants()
                            ->where('stock_qty', '>', 0)
                            ->orderBy('sort_order')
                            ->orderBy('id')
                            ->lockForUpdate()
                            ->first();

                        if (! $variant) {
                            if ($product->variants()->exists()) {
                                throw new \RuntimeException(
                                    "Unit {$product->name} sudah tidak tersedia (stok ready habis)."
                                );
                            }
                            $variant = $product->ensureDefaultVariant();
                        }
                    }

                    if ($variant->stock_qty < $qty) {
                        throw new \RuntimeException(
                            "Stok {$product->name} ({$variant->displayLabel()}) tidak mencukupi (tersedia: {$variant->stock_qty}, diminta: {$qty})."
                        );
                    }

                    $unitPrice = (float) $variant->selling_price;
                    $subtotal = $unitPrice * $qty;
                    $computedTotal += $subtotal;

                    $preparedItems[] = [
                        'type' => 'product',
                        'model' => $product,
                        'variant' => $variant,
                        'quantity' => $qty,
                        'price' => $unitPrice,
                        'subtotal' => $subtotal,
                    ];
                }

                $discount = (float) $validated['discount'];
                if ($discount > $computedTotal) {
                    throw new \RuntimeException('Nominal diskon tidak boleh melebihi subtotal belanja.');
                }

                $computedFinal = max(0.0, $computedTotal - $discount);
                $paidAmount = (float) $validated['paid_amount'];

                if ($paidAmount < $computedFinal) {
                    throw new \RuntimeException(
                        'Uang pembayaran kurang dari total belanja (Total: Rp '.number_format($computedFinal, 0, ',', '.').').'
                    );
                }

                // Fase 2: Simpan Transaksi POS dengan angka resmi hasil kalkulasi server
                $pos = PosTransaction::create([
                    'invoice_number' => $invoiceNumber,
                    'user_id' => auth()->id(),
                    'customer_id' => $validated['customer_id'] ?? null,
                    'total_amount' => $computedTotal,
                    'discount' => $discount,
                    'final_amount' => $computedFinal,
                    'paid_amount' => $paidAmount,
                    'payment_method' => $validated['payment_method'],
                ]);

                // Fase 3: Simpan detail item, potong stok / ubah status produk, terbitkan garansi laptop
                foreach ($preparedItems as $entry) {
                    if ($entry['type'] === 'sparepart') {
                        /** @var SparePart $sparepart */
                        $sparepart = $entry['model'];

                        PosTransactionItem::create([
                            'pos_transaction_id' => $pos->id,
                            'spare_part_id' => $sparepart->id,
                            'quantity' => $entry['quantity'],
                            'price' => $entry['price'],
                            'subtotal' => $entry['subtotal'],
                        ]);

                        if (! $sparepart->is_always_indent) {
                            $sparepart->decrement('stock', $entry['quantity']);
                        }

                        $receiptItems[] = [
                            'name' => $sparepart->name,
                            'quantity' => $entry['quantity'],
                            'price' => $entry['price'],
                            'subtotal' => $entry['subtotal'],
                        ];
                    } elseif ($entry['type'] === 'product') {
                        /** @var Product $product */
                        $product = $entry['model'];
                        /** @var ProductVariant $variant */
                        $variant = $entry['variant'];
                        $qty = (int) $entry['quantity'];

                        PosTransactionItem::create([
                            'pos_transaction_id' => $pos->id,
                            'product_id' => $product->id,
                            'product_variant_id' => $variant->id,
                            'quantity' => $qty,
                            'price' => $entry['price'],
                            'subtotal' => $entry['subtotal'],
                        ]);

                        $variant->decrement('stock_qty', $qty);
                        $variant->increment('sold_qty', $qty);
                        $product->syncFromVariants();

                        $isMultiVariant = $product->variants()->count() > 1;
                        $displayName = $isMultiVariant
                            ? "{$product->name} ({$variant->displayLabel()})"
                            : $product->name;

                        // Terbitkan kartu garansi otomatis per unit jika masa garansi > 0 hari
                        if ((int) ($product->warranty_days ?? 0) > 0) {
                            $prefix = 'GAR-'.now()->format('Ymd').'-';
                            $lastWarranty = Warranty::where('warranty_code', 'like', $prefix.'%')
                                ->orderBy('warranty_code', 'desc')
                                ->lockForUpdate()
                                ->first();

                            $nextSeq = $lastWarranty ? (int) substr($lastWarranty->warranty_code, -3) + 1 : 1;
                            $endDate = now()->addDays((int) $product->warranty_days);

                            for ($u = 0; $u < $qty; $u++) {
                                $warrantyCode = $prefix.str_pad((string) ($nextSeq + $u), 3, '0', STR_PAD_LEFT);

                                Warranty::create([
                                    'pos_transaction_id' => $pos->id,
                                    'warranty_code' => $warrantyCode,
                                    'start_date' => now(),
                                    'end_date' => $endDate,
                                    'status' => WarrantyStatus::ACTIVE,
                                    'notes' => "Garansi Penjualan POS ({$invoiceNumber}) - {$displayName}",
                                ]);

                                $issuedWarranties[] = [
                                    'warranty_code' => $warrantyCode,
                                    'end_date' => $endDate->locale('id')->translatedFormat('d M Y'),
                                ];
                            }
                        }

                        $receiptItems[] = [
                            'name' => $displayName,
                            'quantity' => $qty,
                            'price' => $entry['price'],
                            'subtotal' => $entry['subtotal'],
                        ];
                    }
                }

                // Fase 4: Catat pemasukan ke Buku Kas
                if ($computedFinal > 0) {
                    Transaction::create([
                        'pos_transaction_id' => $pos->id,
                        'user_id' => auth()->id(),
                        'type' => TransactionType::INCOME,
                        'category' => TransactionCategory::POS_RETAIL,
                        'amount' => $computedFinal,
                        'payment_method' => $validated['payment_method'],
                        'notes' => 'Penjualan Kasir POS No. Invoice: '.$invoiceNumber,
                        'transaction_date' => now(),
                    ]);
                }

                return $pos->load(['customer' => fn ($q) => $q->withTrashed()->select('id', 'name')]);
            });

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Transaksi {$invoiceNumber} berhasil dibayar dan dicatat!",
            ]);

            Inertia::flash('invoice_data', [
                'invoice_number' => $invoiceNumber,
                'date' => now()->locale('id')->translatedFormat('d M Y, H:i'),
                'cashier_name' => auth()->user()?->name ?? 'Kasir',
                'customer_name' => $pos->customer?->name ?? 'Pelanggan Umum',
                'payment_method' => $pos->payment_method,
                'total_amount' => (float) $pos->total_amount,
                'discount' => (float) $pos->discount,
                'final_amount' => (float) $pos->final_amount,
                'paid_amount' => (float) $pos->paid_amount,
                'change' => max(0, (float) $pos->paid_amount - (float) $pos->final_amount),
                'items' => $receiptItems,
                'warranties' => $issuedWarranties,
            ]);

            return back();
        } catch (\RuntimeException $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $e->getMessage(),
            ]);

            return back();
        } catch (\Throwable $e) {
            Log::error('Gagal memproses checkout POS: '.$e->getMessage());
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Terjadi kesalahan saat memproses transaksi POS. Silakan coba lagi.',
            ]);

            return back();
        }
    }
}
