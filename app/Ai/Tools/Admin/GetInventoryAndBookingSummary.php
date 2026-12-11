<?php

namespace App\Ai\Tools\Admin;

use App\Enums\BookingStatus;
use App\Enums\ProductStatus;
use App\Models\OnlineBooking;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\SparePart;
use Carbon\Carbon;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

/**
 * Tool Read-Only untuk memantau stok sparepart kritis/minus, etalase laptop, dan booking online.
 * Nilai aset HPP hanya ditampilkan bila `$isAdmin = true`.
 */
class GetInventoryAndBookingSummary implements Tool
{
    public function __construct(
        protected bool $isAdmin = false,
        protected bool $canViewBookings = true,
    ) {}

    public function description(): Stringable|string
    {
        return 'Mengambil data inventaris & pesanan online: sparepart stok kritis/minus/habis, ringkasan katalog laptop ready/booked/sold, serta daftar booking online yang menunggu konfirmasi.';
    }

    public function handle(Request $request): Stringable|string
    {
        $focus = (string) ($request['focus'] ?? 'overview');

        if ($focus === 'low_stock') {
            $parts = SparePart::where('is_always_indent', false)
                ->where('stock', '<=', 5)
                ->orderBy('stock')
                ->take(12)
                ->get(['sku', 'name', 'stock', 'selling_price']);

            if ($parts->isEmpty()) {
                return 'DATA STOK SPAREPART: Seluruh sparepart non-inden berada dalam kondisi aman (> 5 pcs).';
            }

            $lines = $parts->map(function (SparePart $p) {
                $status = $p->stock < 0 ? "MINUS ({$p->stock})" : ($p->stock === 0 ? 'HABIS (0)' : "Menipis ({$p->stock})");

                return "- {$p->name} [SKU: ".($p->sku ?: '-')."] | Stok: {$status} | Harga Jual: Rp ".number_format((float) $p->selling_price, 0, ',', '.');
            })->implode("\n");

            return "DAFTAR SPAREPART STOK KRITIS / MINUS ({$parts->count()} item):\n{$lines}";
        }

        if ($focus === 'pending_bookings') {
            if (! $this->canViewBookings) {
                return 'AKSES DITOLAK: Data detail pelanggan booking online hanya dapat diakses oleh Administrator dan Pegawai (Kasir).';
            }

            $bookings = OnlineBooking::with(['product' => fn ($q) => $q->withTrashed()])
                ->whereIn('status', [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value])
                ->latest()
                ->take(10)
                ->get();

            if ($bookings->isEmpty()) {
                return 'DATA PESANAN DARING: Tidak ada booking online aktif (pending/confirmed) saat ini.';
            }

            $lines = $bookings->map(function (OnlineBooking $b) {
                $exp = $b->expires_at ? Carbon::parse($b->expires_at)->translatedFormat('d M H:i') : '-';
                $isExp = $b->expires_at && Carbon::parse($b->expires_at)->isPast() ? ' [KEDALUWARSA]' : '';

                return "- {$b->booking_number} | {$b->customer_name} (+{$b->customer_phone}) | Unit: ".($b->product?->name ?? '-')." | Status: {$b->status->label()} | Exp: {$exp}{$isExp}";
            })->implode("\n");

            return "DAFTAR BOOKING ONLINE AKTIF ({$bookings->count()} pesanan):\n{$lines}";
        }

        $readyLaptops = (int) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))->sum('stock_qty')
            + Product::whereDoesntHave('variants')->where('status', ProductStatus::READY)->count();
        $bookedLaptops = (int) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))->sum('booked_qty')
            + Product::whereDoesntHave('variants')->where('status', ProductStatus::BOOKED)->count();
        $soldLaptops = (int) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))->sum('sold_qty')
            + Product::whereDoesntHave('variants')->where('status', ProductStatus::SOLD)->count();
        $pendingBookings = OnlineBooking::where('status', BookingStatus::PENDING->value)->count();
        $minusParts = SparePart::where('is_always_indent', false)->where('stock', '<', 0)->count();
        $lowParts = SparePart::where('is_always_indent', false)->whereBetween('stock', [0, 5])->count();

        $assetLine = '';
        if ($this->isAdmin) {
            $readyAsset = (float) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))
                ->selectRaw('COALESCE(SUM(purchase_price * stock_qty), 0) as total')
                ->value('total')
                + (float) Product::whereDoesntHave('variants')->where('status', ProductStatus::READY)->sum('purchase_price');
            $assetLine = "\n- Estimasi Nilai Aset Laptop Ready (HPP): Rp ".number_format($readyAsset, 0, ',', '.');
        }

        return "RINGKASAN INVENTARIS & BOOKING ONLINE:\n"
            ."- Katalog Laptop: {$readyLaptops} Ready | {$bookedLaptops} Di-Booking | {$soldLaptops} Terjual{$assetLine}\n"
            ."- Booking Online Pending (Butuh Konfirmasi): {$pendingBookings} pesanan\n"
            ."- Sparepart Non-Inden Kritis: {$minusParts} stok minus, {$lowParts} stok habis/menipis (<= 5 pcs)";
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'focus' => $schema->string()
                ->description('Jenis fokus: "overview", "low_stock" (sparepart menipis/minus), atau "pending_bookings" (booking online aktif).'),
        ];
    }
}
