<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductVariant;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class ProductApiController extends Controller
{
    /**
     * Pencarian produk & varian spesifikasi yang masih READY untuk Kasir POS.
     */
    public function search(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('q', ''));

        $query = Product::query()
            ->where('status', 'ready')
            ->with(['variants' => fn ($q) => $q->where('stock_qty', '>', 0)->orderBy('sort_order')->orderBy('id')]);

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%")
                    ->orWhereHas('variants', function ($vq) use ($search) {
                        $vq->where('stock_qty', '>', 0)
                            ->where(function ($inner) use ($search) {
                                $inner->where('label', 'like', "%{$search}%")
                                    ->orWhere('processor', 'like', "%{$search}%")
                                    ->orWhere('ram', 'like', "%{$search}%")
                                    ->orWhere('storage', 'like', "%{$search}%")
                                    ->orWhere('vga', 'like', "%{$search}%");
                            });
                    });
            });
        }

        $products = $query->latest('id')->limit(30)->get();
        $results = [];

        foreach ($products as $product) {
            if ($product->variants->isEmpty()) {
                $results[] = [
                    'id' => $product->id,
                    'variant_id' => null,
                    'variant_label' => null,
                    'slug' => $product->slug,
                    'name' => $product->name,
                    'brand' => $product->brand,
                    'selling_price' => (string) $product->selling_price,
                    'stock' => max(1, (int) ($product->stock_qty ?? 1)),
                    'image_path' => $product->image_path,
                    'ram' => $product->ram,
                    'storage' => $product->storage,
                    'processor' => $product->processor,
                    'vga' => $product->vga,
                ];

                continue;
            }

            $isMultiVariant = $product->variants->count() > 1;

            /** @var ProductVariant $variant */
            foreach ($product->variants as $variant) {
                $results[] = [
                    'id' => $product->id,
                    'variant_id' => $variant->id,
                    'variant_label' => $isMultiVariant ? $variant->displayLabel() : ($variant->label ?: null),
                    'slug' => $product->slug,
                    'name' => $isMultiVariant
                        ? "{$product->name} — {$variant->displayLabel()}"
                        : $product->name,
                    'brand' => $product->brand,
                    'selling_price' => (string) $variant->selling_price,
                    'stock' => (int) $variant->stock_qty,
                    'image_path' => $product->image_path,
                    'ram' => $variant->ram,
                    'storage' => $variant->storage,
                    'processor' => $variant->processor,
                    'vga' => $variant->vga,
                ];
            }
        }

        return response()->json(array_slice($results, 0, 40));
    }
}
