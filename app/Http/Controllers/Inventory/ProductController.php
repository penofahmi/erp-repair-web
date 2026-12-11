<?php

namespace App\Http\Controllers\Inventory;

use App\Enums\ProductStatus;
use App\Http\Controllers\Controller;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use App\Support\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Support\Str;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Inventory Product Controller
 * Mengelola katalog produk fleksibel (1 unit atau multi-unit dengan varian spesifikasi & harga berbeda).
 */
class ProductController extends Controller
{
    private const MAX_IMAGES = 8;

    private const MAX_VARIANTS = 20;

    public function index(Request $request): Response
    {
        $isAdmin = (bool) auth()->user()?->can('inventory.view_cost_price');

        $query = Product::query()->with(['images', 'variants']);

        if ($search = trim((string) $request->input('search', ''))) {
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('processor', 'like', "%{$search}%")
                    ->orWhere('ram', 'like', "%{$search}%")
                    ->orWhere('storage', 'like', "%{$search}%")
                    ->orWhere('vga', 'like', "%{$search}%")
                    ->orWhereHas('variants', function ($vq) use ($search) {
                        $vq->where('label', 'like', "%{$search}%")
                            ->orWhere('processor', 'like', "%{$search}%")
                            ->orWhere('ram', 'like', "%{$search}%")
                            ->orWhere('storage', 'like', "%{$search}%")
                            ->orWhere('vga', 'like', "%{$search}%");
                    });
            });
        }

        if ($filterStatus = $request->input('filter_status')) {
            if ($filterStatus !== 'all') {
                $query->where('status', $filterStatus);
            }
        }

        $products = $query->latest('id')
            ->paginate($this->resolvePerPage($request))
            ->withQueryString()
            ->through(fn (Product $product) => $this->serializeProduct($product, $isAdmin));

        $readyUnitsCount = (int) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))
            ->sum('stock_qty');
        $bookedUnitsCount = (int) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))
            ->sum('booked_qty');
        $soldUnitsCount = (int) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))
            ->sum('sold_qty');

        // Fallback bila ada produk legacy tanpa baris di product_variants
        $orphanReadyCount = (int) Product::whereDoesntHave('variants')
            ->where('status', ProductStatus::READY->value)
            ->count();
        $orphanBookedCount = (int) Product::whereDoesntHave('variants')
            ->where('status', ProductStatus::BOOKED->value)
            ->count();
        $orphanSoldCount = (int) Product::whereDoesntHave('variants')
            ->where('status', ProductStatus::SOLD->value)
            ->count();

        $readyAssetValue = null;
        if ($isAdmin) {
            $variantAsset = (float) ProductVariant::whereHas('product', fn ($q) => $q->whereNull('deleted_at'))
                ->selectRaw('COALESCE(SUM(purchase_price * stock_qty), 0) as total')
                ->value('total');
            $orphanAsset = (float) Product::whereDoesntHave('variants')
                ->where('status', ProductStatus::READY->value)
                ->sum('purchase_price');
            $readyAssetValue = $variantAsset + $orphanAsset;
        }

        $summary = [
            'total_models' => Product::count(),
            'total_units' => $readyUnitsCount + $orphanReadyCount + $bookedUnitsCount + $orphanBookedCount + $soldUnitsCount + $orphanSoldCount,
            'ready_count' => $readyUnitsCount + $orphanReadyCount,
            'booked_count' => $bookedUnitsCount + $orphanBookedCount,
            'sold_count' => $soldUnitsCount + $orphanSoldCount,
            'ready_asset_value' => $readyAssetValue,
        ];

        return Inertia::render('inventory/products/index', [
            'products' => $products,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'filter_status' => $request->input('filter_status', 'all'),
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    public function create(): Response
    {
        return Inertia::render('inventory/products/form', [
            'mode' => 'create',
            'product' => null,
        ]);
    }

    public function edit(Product $product): Response
    {
        $isAdmin = (bool) auth()->user()?->can('inventory.view_cost_price');
        $product->load(['images', 'variants']);

        return Inertia::render('inventory/products/form', [
            'mode' => 'edit',
            'product' => $this->serializeProduct($product, $isAdmin),
        ]);
    }

    public function store(Request $request): RedirectResponse
    {
        $hasVariantsPayload = is_array($request->input('variants')) && count($request->input('variants')) > 0;

        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'brand' => ['nullable', 'string', 'max:50'],
            'condition_notes' => ['nullable', 'string'],
            'warranty_days' => ['required', 'integer', 'min:0'],
            'image' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:4096'],
            'new_images' => ['nullable', 'array', 'max:'.self::MAX_IMAGES],
            'new_images.*' => ['image', 'mimes:jpeg,png,jpg,webp', 'max:4096'],
            'new_images_meta' => ['nullable', 'array'],
            'new_images_meta.*.caption' => ['nullable', 'string', 'max:80'],
            'new_images_meta.*.sort_order' => ['nullable', 'integer', 'min:0'],
            'new_images_meta.*.is_primary' => ['nullable', 'boolean'],
        ];

        if ($hasVariantsPayload) {
            $rules = array_merge($rules, [
                'variants' => ['required', 'array', 'min:1', 'max:'.self::MAX_VARIANTS],
                'variants.*.label' => ['nullable', 'string', 'max:120'],
                'variants.*.processor' => ['nullable', 'string', 'max:100'],
                'variants.*.ram' => ['nullable', 'string', 'max:50'],
                'variants.*.storage' => ['nullable', 'string', 'max:100'],
                'variants.*.vga' => ['nullable', 'string', 'max:100'],
                'variants.*.condition_notes' => ['nullable', 'string'],
                'variants.*.purchase_price' => ['required', 'numeric', 'min:0'],
                'variants.*.selling_price' => ['required', 'numeric', 'min:0'],
                'variants.*.stock_qty' => ['required', 'integer', 'min:0'],
            ]);
        } else {
            $rules = array_merge($rules, [
                'processor' => ['nullable', 'string', 'max:100'],
                'ram' => ['nullable', 'string', 'max:50'],
                'storage' => ['nullable', 'string', 'max:100'],
                'vga' => ['nullable', 'string', 'max:100'],
                'purchase_price' => ['required', 'numeric', 'min:0'],
                'selling_price' => ['required', 'numeric', 'min:0'],
                'stock_qty' => ['nullable', 'integer', 'min:0'],
                'status' => ['nullable', 'string', 'in:ready,booked,sold'],
            ]);
        }

        $validated = $request->validate($rules);
        $slug = Str::slug($validated['name']).'-'.strtolower(Str::random(6));
        $uploadedPaths = [];

        try {
            $createdProduct = DB::transaction(function () use ($request, $validated, $hasVariantsPayload, $slug, &$uploadedPaths) {
                $variantsInput = $hasVariantsPayload
                    ? $validated['variants']
                    : [[
                        'label' => null,
                        'processor' => $validated['processor'] ?? null,
                        'ram' => $validated['ram'] ?? null,
                        'storage' => $validated['storage'] ?? null,
                        'vga' => $validated['vga'] ?? null,
                        'condition_notes' => $validated['condition_notes'] ?? null,
                        'purchase_price' => $validated['purchase_price'],
                        'selling_price' => $validated['selling_price'],
                        'stock_qty' => isset($validated['stock_qty'])
                            ? (int) $validated['stock_qty']
                            : (($validated['status'] ?? 'ready') === 'ready' ? 1 : 0),
                        'booked_qty' => ($validated['status'] ?? 'ready') === 'booked' ? 1 : 0,
                        'sold_qty' => ($validated['status'] ?? 'ready') === 'sold' ? 1 : 0,
                    ]];

                $firstVariant = $variantsInput[0];

                $product = Product::create([
                    'slug' => $slug,
                    'name' => $validated['name'],
                    'brand' => $validated['brand'] ?? null,
                    'processor' => $firstVariant['processor'] ?? null,
                    'ram' => $firstVariant['ram'] ?? null,
                    'storage' => $firstVariant['storage'] ?? null,
                    'vga' => $firstVariant['vga'] ?? null,
                    'condition_notes' => $validated['condition_notes'] ?? null,
                    'purchase_price' => $firstVariant['purchase_price'] ?? 0,
                    'selling_price' => $firstVariant['selling_price'] ?? 0,
                    'warranty_days' => (int) $validated['warranty_days'],
                    'status' => ProductStatus::READY,
                ]);

                foreach ($variantsInput as $idx => $variantData) {
                    $product->variants()->create([
                        'label' => isset($variantData['label']) && trim((string) $variantData['label']) !== ''
                            ? trim((string) $variantData['label'])
                            : null,
                        'processor' => $variantData['processor'] ?? null,
                        'ram' => $variantData['ram'] ?? null,
                        'storage' => $variantData['storage'] ?? null,
                        'vga' => $variantData['vga'] ?? null,
                        'condition_notes' => $variantData['condition_notes'] ?? null,
                        'purchase_price' => $variantData['purchase_price'] ?? 0,
                        'selling_price' => $variantData['selling_price'] ?? 0,
                        'stock_qty' => (int) ($variantData['stock_qty'] ?? 1),
                        'booked_qty' => (int) ($variantData['booked_qty'] ?? 0),
                        'sold_qty' => (int) ($variantData['sold_qty'] ?? 0),
                        'sort_order' => $idx,
                    ]);
                }

                $product->syncFromVariants();

                $newFiles = $request->file('new_images', []);
                $newMeta = $request->input('new_images_meta', []);

                if (is_array($newFiles) && count($newFiles) > 0) {
                    foreach ($newFiles as $idx => $file) {
                        if (! $file) {
                            continue;
                        }
                        $path = $file->store('products', 'public');
                        $uploadedPaths[] = $path;

                        $meta = $newMeta[$idx] ?? [];
                        $product->images()->create([
                            'image_path' => $path,
                            'caption' => isset($meta['caption']) && trim((string) $meta['caption']) !== ''
                                ? trim((string) $meta['caption'])
                                : null,
                            'sort_order' => isset($meta['sort_order']) ? (int) $meta['sort_order'] : $idx,
                            'is_primary' => filter_var($meta['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN),
                        ]);
                    }
                    $product->syncPrimaryImage();
                } elseif ($request->hasFile('image')) {
                    $path = $request->file('image')->store('products', 'public');
                    $uploadedPaths[] = $path;
                    $product->images()->create([
                        'image_path' => $path,
                        'caption' => 'Tampak Depan',
                        'sort_order' => 0,
                        'is_primary' => true,
                    ]);
                    $product->syncPrimaryImage();
                }

                return $product;
            });

            ActivityLogger::record(
                action: 'product.created',
                module: 'inventory',
                description: "Menambahkan katalog produk {$createdProduct->name}",
                subject: $createdProduct,
                properties: [
                    'variants_count' => $createdProduct->variants()->count(),
                    'stock_qty' => $createdProduct->stock_qty,
                ],
            );
        } catch (\Throwable $e) {
            foreach ($uploadedPaths as $path) {
                Storage::disk('public')->delete($path);
            }
            throw $e;
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Katalog produk berhasil ditambahkan.',
        ]);

        return redirect()->route('products.index');
    }

    public function update(Request $request, Product $product): RedirectResponse
    {
        $isAdmin = (bool) auth()->user()?->can('inventory.view_cost_price');
        $hasVariantsPayload = is_array($request->input('variants')) && count($request->input('variants')) > 0;

        $rules = [
            'name' => ['required', 'string', 'max:255'],
            'brand' => ['nullable', 'string', 'max:50'],
            'condition_notes' => ['nullable', 'string'],
            'warranty_days' => ['required', 'integer', 'min:0'],
            'image' => ['nullable', 'image', 'mimes:jpeg,png,jpg,webp', 'max:4096'],
            'sync_gallery' => ['nullable', 'boolean'],
            'existing_images' => ['nullable', 'array', 'max:'.self::MAX_IMAGES],
            'existing_images.*.id' => ['required', 'integer'],
            'existing_images.*.caption' => ['nullable', 'string', 'max:80'],
            'existing_images.*.sort_order' => ['nullable', 'integer', 'min:0'],
            'existing_images.*.is_primary' => ['nullable', 'boolean'],
            'new_images' => ['nullable', 'array', 'max:'.self::MAX_IMAGES],
            'new_images.*' => ['image', 'mimes:jpeg,png,jpg,webp', 'max:4096'],
            'new_images_meta' => ['nullable', 'array'],
            'new_images_meta.*.caption' => ['nullable', 'string', 'max:80'],
            'new_images_meta.*.sort_order' => ['nullable', 'integer', 'min:0'],
            'new_images_meta.*.is_primary' => ['nullable', 'boolean'],
        ];

        if ($hasVariantsPayload) {
            $rules = array_merge($rules, [
                'variants' => ['required', 'array', 'min:1', 'max:'.self::MAX_VARIANTS],
                'variants.*.id' => ['nullable', 'integer'],
                'variants.*.label' => ['nullable', 'string', 'max:120'],
                'variants.*.processor' => ['nullable', 'string', 'max:100'],
                'variants.*.ram' => ['nullable', 'string', 'max:50'],
                'variants.*.storage' => ['nullable', 'string', 'max:100'],
                'variants.*.vga' => ['nullable', 'string', 'max:100'],
                'variants.*.condition_notes' => ['nullable', 'string'],
                'variants.*.purchase_price' => [$isAdmin ? 'required' : 'nullable', 'numeric', 'min:0'],
                'variants.*.selling_price' => ['required', 'numeric', 'min:0'],
                'variants.*.stock_qty' => ['required', 'integer', 'min:0'],
            ]);
        } else {
            $rules = array_merge($rules, [
                'processor' => ['nullable', 'string', 'max:100'],
                'ram' => ['nullable', 'string', 'max:50'],
                'storage' => ['nullable', 'string', 'max:100'],
                'vga' => ['nullable', 'string', 'max:100'],
                'purchase_price' => [$isAdmin ? 'required' : 'nullable', 'numeric', 'min:0'],
                'selling_price' => ['required', 'numeric', 'min:0'],
                'stock_qty' => ['nullable', 'integer', 'min:0'],
                'status' => ['nullable', 'string', 'in:ready,booked,sold'],
            ]);
        }

        $validated = $request->validate($rules);

        $syncGallery = filter_var($request->input('sync_gallery', false), FILTER_VALIDATE_BOOLEAN);
        $existingInput = $request->input('existing_images', []);
        $newFiles = $request->file('new_images', []);
        $totalCount = (is_array($existingInput) ? count($existingInput) : 0)
            + (is_array($newFiles) ? count($newFiles) : 0);

        if ($syncGallery && $totalCount > self::MAX_IMAGES) {
            return back()->withErrors([
                'new_images' => 'Maksimal '.self::MAX_IMAGES.' foto per produk.',
            ]);
        }

        $newSlug = $product->name !== $validated['name']
            ? Str::slug($validated['name']).'-'.strtolower(Str::random(6))
            : $product->slug;

        $uploadedPaths = [];
        $pathsToDelete = [];

        try {
            DB::transaction(function () use (
                $request,
                $product,
                $validated,
                $isAdmin,
                $hasVariantsPayload,
                $newSlug,
                $syncGallery,
                $existingInput,
                $newFiles,
                &$uploadedPaths,
                &$pathsToDelete
            ) {
                $product->update([
                    'slug' => $newSlug,
                    'name' => $validated['name'],
                    'brand' => $validated['brand'] ?? null,
                    'condition_notes' => $validated['condition_notes'] ?? null,
                    'warranty_days' => (int) $validated['warranty_days'],
                ]);

                if ($hasVariantsPayload) {
                    $keptVariantIds = [];

                    foreach ($validated['variants'] as $idx => $variantData) {
                        $variantId = isset($variantData['id']) ? (int) $variantData['id'] : 0;
                        $payload = [
                            'label' => isset($variantData['label']) && trim((string) $variantData['label']) !== ''
                                ? trim((string) $variantData['label'])
                                : null,
                            'processor' => $variantData['processor'] ?? null,
                            'ram' => $variantData['ram'] ?? null,
                            'storage' => $variantData['storage'] ?? null,
                            'vga' => $variantData['vga'] ?? null,
                            'condition_notes' => $variantData['condition_notes'] ?? null,
                            'selling_price' => $variantData['selling_price'],
                            'stock_qty' => (int) $variantData['stock_qty'],
                            'sort_order' => $idx,
                        ];

                        if ($isAdmin) {
                            $payload['purchase_price'] = $variantData['purchase_price'] ?? 0;
                        }

                        if ($variantId > 0) {
                            $existingVariant = $product->variants()->where('id', $variantId)->first();
                            if ($existingVariant) {
                                $existingVariant->update($payload);
                                $keptVariantIds[] = $existingVariant->id;

                                continue;
                            }
                        }

                        if (! isset($payload['purchase_price'])) {
                            $payload['purchase_price'] = $product->purchase_price ?? 0;
                        }

                        $createdVariant = $product->variants()->create([
                            ...$payload,
                            'booked_qty' => 0,
                            'sold_qty' => 0,
                        ]);
                        $keptVariantIds[] = $createdVariant->id;
                    }

                    // Hapus varian yang dihapus dari form hanya jika tidak sedang di-booking
                    $removableVariants = $product->variants()
                        ->when(count($keptVariantIds) > 0, fn ($q) => $q->whereNotIn('id', $keptVariantIds))
                        ->get();

                    foreach ($removableVariants as $removedVariant) {
                        if ($removedVariant->booked_qty > 0) {
                            throw new \RuntimeException(
                                "Varian {$removedVariant->displayLabel()} sedang memiliki unit di-booking sehingga tidak dapat dihapus."
                            );
                        }
                        $removedVariant->delete();
                    }
                } else {
                    $defaultVariant = $product->ensureDefaultVariant();
                    $statusVal = $validated['status'] ?? $product->status->value;
                    $updatePayload = [
                        'processor' => $validated['processor'] ?? null,
                        'ram' => $validated['ram'] ?? null,
                        'storage' => $validated['storage'] ?? null,
                        'vga' => $validated['vga'] ?? null,
                        'condition_notes' => $validated['condition_notes'] ?? null,
                        'selling_price' => $validated['selling_price'],
                        'stock_qty' => isset($validated['stock_qty'])
                            ? (int) $validated['stock_qty']
                            : ($statusVal === 'ready' ? max(1, (int) $defaultVariant->stock_qty) : 0),
                    ];
                    if ($isAdmin && isset($validated['purchase_price'])) {
                        $updatePayload['purchase_price'] = $validated['purchase_price'];
                    }
                    if ($statusVal === 'booked' && $defaultVariant->booked_qty === 0) {
                        $updatePayload['booked_qty'] = 1;
                    } elseif ($statusVal === 'sold' && $defaultVariant->sold_qty === 0) {
                        $updatePayload['booked_qty'] = 0;
                        $updatePayload['sold_qty'] = 1;
                    }
                    $defaultVariant->update($updatePayload);
                }

                $product->syncFromVariants();

                if ($syncGallery) {
                    $keptIds = [];
                    foreach ((array) $existingInput as $idx => $item) {
                        $imgId = (int) ($item['id'] ?? 0);
                        $caption = isset($item['caption']) && trim((string) $item['caption']) !== ''
                            ? trim((string) $item['caption'])
                            : null;
                        $sortOrder = isset($item['sort_order']) ? (int) $item['sort_order'] : $idx;
                        $isPrimary = filter_var($item['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN);

                        if ($imgId > 0) {
                            $existingImage = $product->images()->where('id', $imgId)->first();
                            if ($existingImage) {
                                $existingImage->update([
                                    'caption' => $caption,
                                    'sort_order' => $sortOrder,
                                    'is_primary' => $isPrimary,
                                ]);
                                $keptIds[] = $imgId;
                            }
                        } elseif ($imgId === 0 && $product->image_path && $product->images()->count() === 0) {
                            $migrated = $product->images()->create([
                                'image_path' => $product->image_path,
                                'caption' => $caption,
                                'sort_order' => $sortOrder,
                                'is_primary' => $isPrimary,
                            ]);
                            $keptIds[] = $migrated->id;
                        }
                    }

                    $removedImages = $product->images()
                        ->when(count($keptIds) > 0, fn ($q) => $q->whereNotIn('id', $keptIds))
                        ->get();

                    foreach ($removedImages as $removed) {
                        $pathsToDelete[] = $removed->image_path;
                        $removed->delete();
                    }

                    if (count($keptIds) === 0 && $removedImages->isEmpty() && $product->image_path) {
                        $pathsToDelete[] = $product->image_path;
                    }

                    $newMeta = $request->input('new_images_meta', []);
                    if (is_array($newFiles) && count($newFiles) > 0) {
                        foreach ($newFiles as $idx => $file) {
                            if (! $file) {
                                continue;
                            }
                            $path = $file->store('products', 'public');
                            $uploadedPaths[] = $path;

                            $meta = $newMeta[$idx] ?? [];
                            $product->images()->create([
                                'image_path' => $path,
                                'caption' => isset($meta['caption']) && trim((string) $meta['caption']) !== ''
                                    ? trim((string) $meta['caption'])
                                    : null,
                                'sort_order' => isset($meta['sort_order']) ? (int) $meta['sort_order'] : (count($keptIds) + $idx),
                                'is_primary' => filter_var($meta['is_primary'] ?? false, FILTER_VALIDATE_BOOLEAN),
                            ]);
                        }
                    }

                    $product->syncPrimaryImage();
                } elseif ($request->hasFile('image')) {
                    if ($product->image_path) {
                        $pathsToDelete[] = $product->image_path;
                    }
                    $path = $request->file('image')->store('products', 'public');
                    $uploadedPaths[] = $path;

                    $primary = $product->images()->where('is_primary', true)->first();
                    if ($primary) {
                        $pathsToDelete[] = $primary->image_path;
                        $primary->update(['image_path' => $path]);
                    } else {
                        $product->images()->create([
                            'image_path' => $path,
                            'caption' => 'Tampak Depan',
                            'sort_order' => 0,
                            'is_primary' => true,
                        ]);
                    }
                    $product->syncPrimaryImage();
                }
            });
        } catch (\RuntimeException $e) {
            foreach ($uploadedPaths as $path) {
                Storage::disk('public')->delete($path);
            }

            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $e->getMessage(),
            ]);

            return back()->withInput();
        } catch (\Throwable $e) {
            foreach ($uploadedPaths as $path) {
                Storage::disk('public')->delete($path);
            }
            throw $e;
        }

        foreach (array_unique(array_filter($pathsToDelete)) as $oldPath) {
            $cleanPath = ltrim(str_replace('/storage/', '', $oldPath), '/');
            Storage::disk('public')->delete($cleanPath);
        }

        ActivityLogger::record(
            action: 'product.updated',
            module: 'inventory',
            description: "Memperbarui katalog produk {$product->name}",
            subject: $product,
            properties: [
                'variants_count' => $product->variants()->count(),
                'stock_qty' => $product->stock_qty,
            ],
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Data produk berhasil diperbarui.',
        ]);

        return redirect()->route('products.index');
    }

    public function destroy(Product $product): RedirectResponse
    {
        $hasBooked = (int) $product->booked_qty > 0 || $product->variants()->where('booked_qty', '>', 0)->exists();
        $hasSold = (int) $product->sold_qty > 0 || $product->variants()->where('sold_qty', '>', 0)->exists();

        if ($product->status->value !== 'ready' || $hasBooked || $hasSold) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Tidak dapat menghapus produk yang memiliki unit di-booking atau sudah terjual.',
            ]);

            return back();
        }

        $product->delete();

        ActivityLogger::record(
            action: 'product.deleted',
            module: 'inventory',
            description: "Memindahkan produk {$product->name} ke Arsip Data",
            subject: $product,
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Produk {$product->name} berhasil dipindahkan ke Arsip Data.",
        ]);

        return back();
    }

    /**
     * @return array<string, mixed>
     */
    private function serializeProduct(Product $product, bool $isAdmin): array
    {
        $images = $product->images->map(fn (ProductImage $img) => [
            'id' => $img->id,
            'image_path' => $img->image_path,
            'url' => asset('storage/'.$img->image_path),
            'caption' => $img->caption,
            'sort_order' => (int) $img->sort_order,
            'is_primary' => (bool) $img->is_primary,
        ])->values()->all();

        if (empty($images) && $product->image_path) {
            $images = [[
                'id' => 0,
                'image_path' => $product->image_path,
                'url' => asset('storage/'.$product->image_path),
                'caption' => 'Tampak Depan',
                'sort_order' => 0,
                'is_primary' => true,
            ]];
        }

        $variantsCollection = $product->variants;
        $variants = $variantsCollection->map(fn (ProductVariant $variant) => [
            'id' => $variant->id,
            'label' => $variant->label,
            'display_label' => $variant->displayLabel(),
            'specs' => $variant->specSummary(),
            'processor' => $variant->processor,
            'ram' => $variant->ram,
            'storage' => $variant->storage,
            'vga' => $variant->vga,
            'condition_notes' => $variant->condition_notes,
            'purchase_price' => $isAdmin ? (string) $variant->purchase_price : null,
            'selling_price' => (string) $variant->selling_price,
            'stock_qty' => (int) $variant->stock_qty,
            'booked_qty' => (int) $variant->booked_qty,
            'sold_qty' => (int) $variant->sold_qty,
            'status' => $variant->statusValue(),
            'sort_order' => (int) $variant->sort_order,
        ])->values()->all();

        if (empty($variants)) {
            $statusVal = $product->status->value;
            $variants = [[
                'id' => 0,
                'label' => null,
                'display_label' => collect([$product->processor, $product->ram, $product->storage])->filter()->join(' / ') ?: 'Standar',
                'specs' => collect([$product->processor, $product->ram, $product->storage, $product->vga])->filter()->join(' • '),
                'processor' => $product->processor,
                'ram' => $product->ram,
                'storage' => $product->storage,
                'vga' => $product->vga,
                'condition_notes' => $product->condition_notes,
                'purchase_price' => $isAdmin ? (string) $product->purchase_price : null,
                'selling_price' => (string) $product->selling_price,
                'stock_qty' => $statusVal === 'ready' ? max(1, (int) ($product->stock_qty ?? 1)) : 0,
                'booked_qty' => $statusVal === 'booked' ? max(1, (int) ($product->booked_qty ?? 1)) : 0,
                'sold_qty' => $statusVal === 'sold' ? max(1, (int) ($product->sold_qty ?? 1)) : 0,
                'status' => $statusVal,
                'sort_order' => 0,
            ]];
        }

        $sellingPrices = array_map(fn (array $v) => (float) $v['selling_price'], $variants);
        $purchasePrices = $isAdmin
            ? array_map(fn (array $v) => (float) ($v['purchase_price'] ?? 0), $variants)
            : [];

        return [
            'id' => $product->id,
            'slug' => $product->slug,
            'name' => $product->name,
            'brand' => $product->brand,
            'processor' => $product->processor,
            'ram' => $product->ram,
            'storage' => $product->storage,
            'vga' => $product->vga,
            'condition_notes' => $product->condition_notes,
            'purchase_price' => $isAdmin ? (string) $product->purchase_price : null,
            'selling_price' => (string) $product->selling_price,
            'min_selling_price' => count($sellingPrices) > 0 ? min($sellingPrices) : (float) $product->selling_price,
            'max_selling_price' => count($sellingPrices) > 0 ? max($sellingPrices) : (float) $product->selling_price,
            'min_purchase_price' => $isAdmin && count($purchasePrices) > 0 ? min($purchasePrices) : null,
            'max_purchase_price' => $isAdmin && count($purchasePrices) > 0 ? max($purchasePrices) : null,
            'image_path' => $product->image_path,
            'images' => $images,
            'warranty_days' => (int) $product->warranty_days,
            'stock_qty' => array_sum(array_column($variants, 'stock_qty')),
            'booked_qty' => array_sum(array_column($variants, 'booked_qty')),
            'sold_qty' => array_sum(array_column($variants, 'sold_qty')),
            'variants_count' => count($variants),
            'variants' => $variants,
            'status' => $product->status->value,
        ];
    }
}
