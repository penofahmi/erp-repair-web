<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Database\Eloquent\Relations\BelongsTo;

#[Fillable([
    'product_id',
    'label',
    'processor',
    'ram',
    'storage',
    'vga',
    'condition_notes',
    'purchase_price',
    'selling_price',
    'stock_qty',
    'booked_qty',
    'sold_qty',
    'sort_order',
])]
class ProductVariant extends Model
{
    use HasFactory;

    protected function casts(): array
    {
        return [
            'purchase_price' => 'decimal:2',
            'selling_price' => 'decimal:2',
            'stock_qty' => 'integer',
            'booked_qty' => 'integer',
            'sold_qty' => 'integer',
            'sort_order' => 'integer',
        ];
    }

    public function product(): BelongsTo
    {
        return $this->belongsTo(Product::class);
    }

    public function specSummary(): string
    {
        return collect([$this->processor, $this->ram, $this->storage, $this->vga])
            ->filter(fn ($part) => is_string($part) && trim($part) !== '')
            ->join(' • ');
    }

    public function displayLabel(): string
    {
        $custom = trim((string) ($this->label ?? ''));
        if ($custom !== '') {
            return $custom;
        }

        $shortSpecs = collect([$this->processor, $this->ram, $this->storage])
            ->filter(fn ($part) => is_string($part) && trim($part) !== '')
            ->join(' / ');

        if ($shortSpecs !== '') {
            return $shortSpecs;
        }

        return $this->vga ? trim($this->vga) : 'Standar';
    }

    public function statusValue(): string
    {
        if ($this->stock_qty > 0) {
            return 'ready';
        }

        if ($this->booked_qty > 0) {
            return 'booked';
        }

        return 'sold';
    }
}
