<?php

namespace App\Http\Controllers\Api;

use App\Http\Controllers\Controller;
use App\Models\SparePart;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class SparePartApiController extends Controller
{
    /**
     * Endpoint untuk mencari sparepart secara dinamis (Async Select untuk Servis, POS & Pengadaan).
     */
    public function search(Request $request): JsonResponse
    {
        $search = trim((string) $request->query('q', ''));

        $columns = ['id', 'sku', 'name', 'selling_price', 'stock', 'is_always_indent'];
        if (auth()->user()?->can('inventory.view_cost_price')) {
            $columns[] = 'purchase_price';
        }

        $query = SparePart::select($columns);

        if ($search !== '') {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('sku', 'like', "%{$search}%");
            });
        }

        $spareparts = $query->orderBy('name')->limit(30)->get();

        return response()->json($spareparts);
    }
}
