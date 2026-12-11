<?php

namespace App\Models;

use App\Enums\TradeInDisposition;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;
use Illuminate\Database\Eloquent\Relations\HasOne;
use Illuminate\Database\Eloquent\SoftDeletes;

#[Fillable([
    'purchase_number',
    'customer_id',
    'item_name',
    'brand',
    'serial_number',
    'specification_summary',
    'condition_notes',
    'purchase_price',
    'disposition',
    'catalog_product_id',
    'catalog_variant_id',
    'ktp_image_path',
    'user_id',
])]
class PurchaseOrder extends Model
{
    use HasFactory, SoftDeletes;

    protected function casts(): array
    {
        return [
            'purchase_price' => 'decimal:2',
            'disposition' => TradeInDisposition::class,
        ];
    }

    public function customer(): BelongsTo
    {
        return $this->belongsTo(Customer::class);
    }

    public function user(): BelongsTo
    {
        return $this->belongsTo(User::class);
    }

    public function transaction(): HasOne
    {
        return $this->hasOne(Transaction::class);
    }

    public function catalogProduct(): BelongsTo
    {
        return $this->belongsTo(Product::class, 'catalog_product_id')->withTrashed();
    }

    public function catalogVariant(): BelongsTo
    {
        return $this->belongsTo(ProductVariant::class, 'catalog_variant_id');
    }
}
