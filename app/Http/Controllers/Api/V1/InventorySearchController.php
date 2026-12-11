<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\SparePart;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class InventorySearchController extends Controller
{
    use ApiResponse;

    /**
     * Pencarian cepat sparepart untuk modul Servis & POS Mobile.
     */
    public function searchSpareparts(Request $request): JsonResponse
    {
        $search = (string) $request->query('q', '');

        $query = SparePart::select('id', 'sku', 'name', 'selling_price', 'stock', 'is_always_indent');

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        $items = $query->limit(30)->get()->map(fn ($sp) => [
            'id' => $sp->id,
            'sku' => $sp->sku,
            'name' => $sp->name,
            'selling_price' => (float) $sp->selling_price,
            'stock' => (int) $sp->stock,
            'is_always_indent' => (bool) $sp->is_always_indent,
        ]);

        return $this->successResponse($items, 'Hasil pencarian sparepart.');
    }

    /**
     * Pencarian cepat produk (Laptop/PC) berstatus ready untuk POS Mobile.
     */
    public function searchProducts(Request $request): JsonResponse
    {
        $search = (string) $request->query('q', '');

        $query = Product::where('status', 'ready')
            ->with(['variants' => fn ($q) => $q->where('stock_qty', '>', 0)->orderBy('sort_order')->orderBy('id')]);

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('slug', 'like', "%{$search}%")
                    ->orWhereHas('variants', function ($vq) use ($search) {
                        $vq->where('stock_qty', '>', 0)
                            ->where(function ($inner) use ($search) {
                                $inner->where('label', 'like', "%{$search}%")
                                    ->orWhere('processor', 'like', "%{$search}%")
                                    ->orWhere('ram', 'like', "%{$search}%")
                                    ->orWhere('storage', 'like', "%{$search}%");
                            });
                    });
            });
        }

        $items = collect();
        foreach ($query->limit(30)->get() as $p) {
            if ($p->variants->isEmpty()) {
                $items->push([
                    'id' => $p->id,
                    'variant_id' => null,
                    'variant_label' => null,
                    'slug' => $p->slug,
                    'name' => $p->name,
                    'selling_price' => (float) $p->selling_price,
                    'stock' => max(1, (int) ($p->stock_qty ?? 1)),
                    'ram' => $p->ram,
                    'storage' => $p->storage,
                    'image_url' => $p->image_path ? asset('storage/'.ltrim($p->image_path, '/')) : null,
                ]);

                continue;
            }

            $isMulti = $p->variants->count() > 1;
            foreach ($p->variants as $v) {
                $items->push([
                    'id' => $p->id,
                    'variant_id' => $v->id,
                    'variant_label' => $v->displayLabel(),
                    'slug' => $p->slug,
                    'name' => $isMulti ? "{$p->name} — {$v->displayLabel()}" : $p->name,
                    'selling_price' => (float) $v->selling_price,
                    'stock' => (int) $v->stock_qty,
                    'ram' => $v->ram,
                    'storage' => $v->storage,
                    'image_url' => $p->image_path ? asset('storage/'.ltrim($p->image_path, '/')) : null,
                ]);
            }
        }

        return $this->successResponse($items->take(40)->values(), 'Hasil pencarian produk.');
    }
}
