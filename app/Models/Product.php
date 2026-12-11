<?php

namespace App\Models;

use App\Enums\ProductStatus;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\HasMany;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'slug',
    'name',
    'brand',
    'processor',
    'ram',
    'storage',
    'vga',
    'condition_notes',
    'purchase_price',
    'selling_price',
    'image_path',
    'warranty_days',
    'stock_qty',
    'booked_qty',
    'sold_qty',
    'status',
])]
class Product extends Model
{
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return [
            'purchase_price' => 'decimal:2',
            'selling_price' => 'decimal:2',
            'warranty_days' => 'integer',
            'stock_qty' => 'integer',
            'booked_qty' => 'integer',
            'sold_qty' => 'integer',
            'status' => ProductStatus::class,
        ];
    }

    public function variants(): HasMany
    {
        return $this->hasMany(ProductVariant::class)
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    public function purchaseOrders(): HasMany
    {
        return $this->hasMany(PurchaseOrder::class, 'catalog_product_id');
    }

    public function ensureDefaultVariant(): ProductVariant
    {
        $existing = $this->variants()->first();
        if ($existing) {
            return $existing;
        }

        $statusVal = $this->status instanceof ProductStatus
            ? $this->status->value
            : (string) ($this->status ?? ProductStatus::READY->value);

        $stockQty = $statusVal === ProductStatus::READY->value ? max(1, (int) ($this->stock_qty ?? 1)) : 0;
        $bookedQty = $statusVal === ProductStatus::BOOKED->value ? max(1, (int) ($this->booked_qty ?? 1)) : 0;
        $soldQty = $statusVal === ProductStatus::SOLD->value ? max(1, (int) ($this->sold_qty ?? 1)) : 0;

        $variant = $this->variants()->create([
            'label' => null,
            'processor' => $this->processor,
            'ram' => $this->ram,
            'storage' => $this->storage,
            'vga' => $this->vga,
            'condition_notes' => $this->condition_notes,
            'purchase_price' => $this->purchase_price ?? 0,
            'selling_price' => $this->selling_price ?? 0,
            'stock_qty' => $stockQty,
            'booked_qty' => $bookedQty,
            'sold_qty' => $soldQty,
            'sort_order' => 0,
        ]);

        $this->unsetRelation('variants');

        return $variant;
    }

    /**
     * Sinkronkan status, total stok, dan kolom ringkasan produk dari daftar varian spesifikasi.
     */
    public function syncFromVariants(): void
    {
        $variants = $this->variants()->get();

        if ($variants->isEmpty()) {
            return;
        }

        $totalReady = (int) $variants->sum('stock_qty');
        $totalBooked = (int) $variants->sum('booked_qty');
        $totalSold = (int) $variants->sum('sold_qty');

        if ($totalReady > 0) {
            $nextStatus = ProductStatus::READY;
        } elseif ($totalBooked > 0) {
            $nextStatus = ProductStatus::BOOKED;
        } else {
            $nextStatus = ProductStatus::SOLD;
        }

        // Pilih varian representatif: varian ready termurah, fallback varian booked termurah, fallback pertama
        $primaryVariant = $variants->filter(fn (ProductVariant $v) => $v->stock_qty > 0)
            ->sortBy('selling_price')
            ->first()
            ?? $variants->filter(fn (ProductVariant $v) => $v->booked_qty > 0)
                ->sortBy('selling_price')
                ->first()
            ?? $variants->first();

        $this->forceFill([
            'stock_qty' => $totalReady,
            'booked_qty' => $totalBooked,
            'sold_qty' => $totalSold,
            'status' => $nextStatus,
            'processor' => $primaryVariant->processor,
            'ram' => $primaryVariant->ram,
            'storage' => $primaryVariant->storage,
            'vga' => $primaryVariant->vga,
            'purchase_price' => $primaryVariant->purchase_price,
            'selling_price' => $primaryVariant->selling_price,
        ])->save();

        $this->setRelation('variants', $variants);
    }

    public function images(): HasMany
    {
        return $this->hasMany(ProductImage::class)
            ->orderByDesc('is_primary')
            ->orderBy('sort_order')
            ->orderBy('id');
    }

    /**
     * Sinkronkan kolom legacy `image_path` dengan foto utama (is_primary) atau foto pertama.
     */
    public function syncPrimaryImage(): void
    {
        $images = $this->images()->get();

        if ($images->isEmpty()) {
            if ($this->image_path !== null) {
                $this->forceFill(['image_path' => null])->save();
            }

            return;
        }

        $primary = $images->firstWhere('is_primary', true) ?? $images->first();

        // Pastikan hanya tepat satu baris yang berstatus is_primary = true
        $this->images()
            ->where('id', '!=', $primary->id)
            ->where('is_primary', true)
            ->update(['is_primary' => false]);

        if (! $primary->is_primary) {
            $primary->forceFill(['is_primary' => true])->save();
        }

        if ($this->image_path !== $primary->image_path) {
            $this->forceFill(['image_path' => $primary->image_path])->save();
        }
    }

    public function onlineBookings()
    {
        return $this->hasMany(OnlineBooking::class);
    }

    public function posTransactionItems()
    {
        return $this->hasMany(PosTransactionItem::class);
    }
}
