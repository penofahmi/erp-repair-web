<?php

namespace App\Http\Controllers\Sales;

use App\Enums\BookingStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Events\OnlineBookingBroadcast;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\OnlineBooking;
use App\Models\PosTransaction;
use App\Models\PosTransactionItem;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\Transaction;
use App\Models\Warranty;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;
use Illuminate\Validation\ValidationException;
use Inertia\Inertia;
use Inertia\Response;

class OnlineBookingController extends Controller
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
     * Menampilkan daftar antrean Pesanan Daring (Booking Online) beserta KPI & filter.
     */
    public function index(Request $request): Response
    {
        $query = OnlineBooking::with([
            'product' => fn ($q) => $q->withTrashed(),
            'productVariant:id,product_id,label,processor,ram,storage,vga,selling_price',
        ]);

        if ($search = trim((string) $request->input('search', ''))) {
            $normalizedPhone = $this->normalizePhone($search);
            $query->where(function ($q) use ($search, $normalizedPhone) {
                $q->where('customer_name', 'like', "%{$search}%")
                    ->orWhere('booking_number', 'like', "%{$search}%")
                    ->orWhere('customer_phone', 'like', "%{$search}%")
                    ->orWhereHas('product', fn ($qp) => $qp->withTrashed()->where('name', 'like', "%{$search}%"));

                if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                    $q->orWhere('customer_phone', 'like', "%{$normalizedPhone}%");
                }
            });
        }

        if ($status = $request->input('status')) {
            if ($status !== 'all') {
                $query->where('status', $status);
            }
        }

        $bookings = $query->latest()
            ->paginate($this->resolvePerPage($request))
            ->withQueryString()
            ->through(function (OnlineBooking $item) {
                $statusVal = $item->status instanceof BookingStatus ? $item->status->value : (string) $item->status;
                $statusLabel = $item->status instanceof BookingStatus ? $item->status->label() : $statusVal;
                $isActive = in_array($statusVal, [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value], true);
                $isExpired = $isActive && $item->expires_at && Carbon::parse($item->expires_at)->isPast();

                return [
                    'id' => $item->id,
                    'booking_number' => $item->booking_number,
                    'customer_name' => $item->customer_name,
                    'customer_phone' => $item->customer_phone,
                    'product_id' => $item->product_id,
                    'status' => $statusVal,
                    'status_label' => $statusLabel,
                    'is_expired' => $isExpired,
                    'expires_at' => $item->expires_at?->toISOString(),
                    'expires_at_formatted' => $item->expires_at
                        ? Carbon::parse($item->expires_at)->locale('id')->translatedFormat('d M Y, H:i')
                        : '-',
                    'created_at' => $item->created_at?->toISOString(),
                    'created_at_formatted' => $item->created_at
                        ? Carbon::parse($item->created_at)->locale('id')->translatedFormat('d M Y, H:i')
                        : '-',
                    'product' => $item->product ? [
                        'id' => $item->product->id,
                        'name' => $item->productVariant
                            ? "{$item->product->name} ({$item->productVariant->displayLabel()})"
                            : $item->product->name,
                        'brand' => $item->product->brand,
                        'selling_price' => (string) ($item->productVariant?->selling_price ?? $item->product->selling_price),
                        'status' => $item->product->status->value,
                        'image_path' => $item->product->image_path,
                    ] : null,
                ];
            });

        $summary = [
            'pending_count' => OnlineBooking::where('status', BookingStatus::PENDING->value)->count(),
            'confirmed_count' => OnlineBooking::where('status', BookingStatus::CONFIRMED->value)->count(),
            'success_count' => OnlineBooking::where('status', BookingStatus::SUCCESS->value)->count(),
            'cancelled_count' => OnlineBooking::where('status', BookingStatus::CANCELLED->value)->count(),
        ];

        return Inertia::render('sales/online-booking/index', [
            'bookings' => $bookings,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'status' => $request->input('status', 'all'),
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    /**
     * Memperbarui status Pesanan Daring:
     * - confirmed: Konfirmasi booking (unit tetap booked)
     * - cancelled: Batalkan booking & otomatis kembalikan status produk menjadi ready
     * - success: Selesaikan penjualan (produk -> sold, buat POS invoice & catat Arus Kas)
     */
    public function updateStatus(Request $request, OnlineBooking $onlineBooking): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:confirmed,success,cancelled'],
            'payment_method' => ['nullable', 'in:cash,transfer,qris'],
            'discount' => ['nullable', 'numeric', 'min:0'],
        ]);

        $currentStatus = $onlineBooking->status instanceof BookingStatus
            ? $onlineBooking->status->value
            : (string) $onlineBooking->status;
        $targetStatus = $validated['status'];

        if (in_array($currentStatus, [BookingStatus::SUCCESS->value, BookingStatus::CANCELLED->value], true)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Pesanan ini sudah selesai/dibatalkan dan tidak dapat diubah lagi.',
            ]);

            return back();
        }

        try {
            $message = '';

            DB::transaction(function () use ($onlineBooking, $targetStatus, $validated, &$message) {
                $lockedBooking = OnlineBooking::whereKey($onlineBooking->id)->lockForUpdate()->firstOrFail();
                $lockedStatus = $lockedBooking->status instanceof BookingStatus
                    ? $lockedBooking->status->value
                    : (string) $lockedBooking->status;

                if (in_array($lockedStatus, [BookingStatus::SUCCESS->value, BookingStatus::CANCELLED->value], true)) {
                    throw new \RuntimeException('Pesanan ini sudah selesai/dibatalkan dan tidak dapat diubah lagi.');
                }

                $product = $lockedBooking->product_id
                    ? Product::lockForUpdate()->find($lockedBooking->product_id)
                    : null;

                $variant = null;
                if ($product) {
                    if ($lockedBooking->product_variant_id) {
                        $variant = ProductVariant::where('product_id', $product->id)
                            ->lockForUpdate()
                            ->find($lockedBooking->product_variant_id);
                    }
                    if (! $variant) {
                        $variant = $product->variants()
                            ->orderByDesc('booked_qty')
                            ->orderBy('sort_order')
                            ->lockForUpdate()
                            ->first() ?? $product->ensureDefaultVariant();
                    }
                }

                if ($targetStatus === BookingStatus::CONFIRMED->value) {
                    if (! $product || ! $variant) {
                        throw new \RuntimeException('Produk terkait sudah dihapus atau tidak ditemukan sehingga booking tidak dapat dikonfirmasi.');
                    }

                    if ($variant->booked_qty === 0 && $variant->stock_qty === 0) {
                        throw new \RuntimeException("Produk {$product->name} sudah berstatus Terjual (Sold) sehingga booking tidak dapat dikonfirmasi.");
                    }

                    $lockedBooking->update([
                        'status' => BookingStatus::CONFIRMED,
                        'expires_at' => now()->addHours(24),
                    ]);

                    if ($variant->booked_qty === 0 && $variant->stock_qty > 0) {
                        $variant->decrement('stock_qty', 1);
                        $variant->increment('booked_qty', 1);
                    }
                    $product->syncFromVariants();

                    $message = "Booking {$lockedBooking->booking_number} berhasil dikonfirmasi.";
                } elseif ($targetStatus === BookingStatus::CANCELLED->value) {
                    $lockedBooking->update(['status' => BookingStatus::CANCELLED]);

                    if ($product && $variant) {
                        if ($variant->booked_qty > 0) {
                            $variant->decrement('booked_qty', 1);
                            $variant->increment('stock_qty', 1);
                        }
                        $product->syncFromVariants();
                    }

                    $message = "Booking {$lockedBooking->booking_number} dibatalkan dan stok unit dikembalikan ke Tersedia.";
                } elseif ($targetStatus === BookingStatus::SUCCESS->value) {
                    if (! $product || ! $variant) {
                        throw new \RuntimeException('Produk terkait tidak ditemukan.');
                    }

                    if ($variant->booked_qty === 0 && $variant->stock_qty === 0) {
                        throw new \RuntimeException("Produk {$product->name} sudah berstatus Terjual (Sold).");
                    }

                    $sellingPrice = (float) $variant->selling_price;
                    $discount = (float) ($validated['discount'] ?? 0);
                    if ($discount > $sellingPrice) {
                        throw ValidationException::withMessages([
                            'discount' => 'Nominal diskon tidak boleh melebihi harga jual produk.',
                        ]);
                    }
                    $finalAmount = max(0.0, $sellingPrice - $discount);
                    $paymentMethod = $validated['payment_method'] ?? 'cash';

                    $normalizedPhone = $this->normalizePhone($lockedBooking->customer_phone);
                    $customer = $normalizedPhone !== ''
                        ? Customer::firstOrCreate(
                            ['phone' => $normalizedPhone],
                            ['name' => $lockedBooking->customer_name]
                        )
                        : null;

                    $invoiceNumber = 'INV-'.date('Ymd').'-'.strtoupper(Str::random(5));
                    $displayUnitName = $product->variants()->count() > 1
                        ? "{$product->name} ({$variant->displayLabel()})"
                        : $product->name;

                    $pos = PosTransaction::create([
                        'invoice_number' => $invoiceNumber,
                        'user_id' => auth()->id(),
                        'customer_id' => $customer?->id,
                        'total_amount' => $sellingPrice,
                        'discount' => $discount,
                        'final_amount' => $finalAmount,
                        'paid_amount' => $finalAmount,
                        'payment_method' => $paymentMethod,
                    ]);

                    PosTransactionItem::create([
                        'pos_transaction_id' => $pos->id,
                        'product_id' => $product->id,
                        'product_variant_id' => $variant->id,
                        'quantity' => 1,
                        'price' => $sellingPrice,
                        'subtotal' => $sellingPrice,
                    ]);

                    if ($finalAmount > 0) {
                        Transaction::create([
                            'pos_transaction_id' => $pos->id,
                            'user_id' => auth()->id(),
                            'type' => TransactionType::INCOME,
                            'category' => TransactionCategory::POS_RETAIL,
                            'amount' => $finalAmount,
                            'payment_method' => $paymentMethod,
                            'notes' => "Penjualan Booking Online ({$lockedBooking->booking_number} / {$invoiceNumber}) - {$displayUnitName}",
                            'transaction_date' => now(),
                        ]);
                    }

                    if ((int) ($product->warranty_days ?? 0) > 0) {
                        $prefix = 'GAR-'.now()->format('Ymd').'-';
                        $lastWarranty = Warranty::where('warranty_code', 'like', $prefix.'%')
                            ->orderBy('warranty_code', 'desc')
                            ->lockForUpdate()
                            ->first();

                        $nextSeq = $lastWarranty ? (int) substr($lastWarranty->warranty_code, -3) + 1 : 1;
                        $warrantyCode = $prefix.str_pad((string) $nextSeq, 3, '0', STR_PAD_LEFT);

                        Warranty::create([
                            'pos_transaction_id' => $pos->id,
                            'warranty_code' => $warrantyCode,
                            'start_date' => now(),
                            'end_date' => now()->addDays((int) $product->warranty_days),
                            'status' => WarrantyStatus::ACTIVE,
                            'notes' => "Garansi Penjualan Booking Online ({$invoiceNumber}) - {$displayUnitName}",
                        ]);
                    }

                    if ($variant->booked_qty > 0) {
                        $variant->decrement('booked_qty', 1);
                    } elseif ($variant->stock_qty > 0) {
                        $variant->decrement('stock_qty', 1);
                    }
                    $variant->increment('sold_qty', 1);
                    $product->syncFromVariants();

                    $lockedBooking->update(['status' => BookingStatus::SUCCESS]);

                    // Batalkan booking aktif lain pada varian ini hanya bila stok booked & ready varian benar-benar habis
                    $freshVariant = $variant->fresh();
                    if ($freshVariant && $freshVariant->stock_qty === 0 && $freshVariant->booked_qty === 0) {
                        OnlineBooking::where('product_id', $product->id)
                            ->where(function ($q) use ($freshVariant) {
                                $q->where('product_variant_id', $freshVariant->id)
                                    ->orWhereNull('product_variant_id');
                            })
                            ->where('id', '!=', $lockedBooking->id)
                            ->whereIn('status', [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value])
                            ->update(['status' => BookingStatus::CANCELLED]);
                    }

                    $message = "Penjualan booking {$lockedBooking->booking_number} selesai ({$invoiceNumber}) dan masuk ke Arus Kas!";
                }
            });

            try {
                $onlineBooking->refresh();
                broadcast(new OnlineBookingBroadcast(
                    $onlineBooking,
                    'updated',
                    $onlineBooking->product()->withTrashed()->value('name'),
                ))->toOthers();
            } catch (\Throwable $broadcastError) {
                Log::warning('Gagal broadcast update booking online: '.$broadcastError->getMessage());
            }

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $message,
            ]);
        } catch (ValidationException $e) {
            throw $e;
        } catch (\RuntimeException $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $e->getMessage(),
            ]);
        } catch (\Throwable $e) {
            Log::error('Gagal memperbarui status booking online: '.$e->getMessage());
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Terjadi kesalahan saat memproses status booking. Silakan coba lagi.',
            ]);
        }

        return back();
    }
}
