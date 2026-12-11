<?php

namespace App\Http\Controllers;

use App\Enums\BookingStatus;
use App\Enums\ProductStatus;
use App\Events\OnlineBookingBroadcast;
use App\Models\OnlineBooking;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\ProductVariant;
use App\Models\StoreSetting;
use App\Models\Testimonial;
use App\Models\User;
use App\Notifications\OnlineBookingNotification;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

/**
 * Public Landing Page Controller
 * Manages the public-facing website, including the homepage, catalog, product detail, and testimonials.
 * Requires no authentication.
 */
class LandingController extends Controller
{
    /**
     * Format ringkas kartu produk untuk Beranda, Katalog, dan Rekomendasi.
     *
     * @return array<string, mixed>
     */
    private function formatCardProduct(Product $product): array
    {
        $variants = $product->relationLoaded('variants') ? $product->variants : $product->variants()->get();

        $primaryImage = $product->images->first()?->image_path ?? $product->image_path;
        $imagesCount = $product->images->count();
        if ($imagesCount === 0 && $product->image_path) {
            $imagesCount = 1;
        }

        if ($variants->isEmpty()) {
            $specs = collect([$product->processor, $product->ram, $product->storage, $product->vga])
                ->filter()
                ->join(' • ');

            return [
                'id' => $product->id,
                'slug' => $product->slug,
                'name' => $product->name,
                'brand' => $product->brand,
                'specs' => $specs ?: 'Spesifikasi tidak tersedia',
                'price' => 'Rp '.number_format((float) $product->selling_price, 0, ',', '.'),
                'status' => $product->status->value,
                'warranty_days' => (int) $product->warranty_days,
                'stock_qty' => $product->status === ProductStatus::READY ? max(1, (int) ($product->stock_qty ?? 1)) : 0,
                'variants_count' => 1,
                'image' => $primaryImage ? asset('storage/'.$primaryImage) : null,
                'images_count' => $imagesCount,
            ];
        }

        $readyVariants = $variants->filter(fn (ProductVariant $v) => $v->stock_qty > 0);
        $pricingPool = $readyVariants->isNotEmpty() ? $readyVariants : $variants;
        $minPrice = (float) $pricingPool->min('selling_price');
        $maxPrice = (float) $pricingPool->max('selling_price');
        $firstVariant = $pricingPool->sortBy('selling_price')->first() ?? $variants->first();

        $specs = $variants->count() > 1
            ? $variants->map(fn (ProductVariant $v) => $v->displayLabel())->unique()->take(3)->join(' • ')
            : ($firstVariant->specSummary() ?: 'Spesifikasi tidak tersedia');

        $formattedPrice = $maxPrice > $minPrice
            ? 'Mulai Rp '.number_format($minPrice, 0, ',', '.')
            : 'Rp '.number_format($minPrice, 0, ',', '.');

        return [
            'id' => $product->id,
            'slug' => $product->slug,
            'name' => $product->name,
            'brand' => $product->brand,
            'specs' => $specs,
            'price' => $formattedPrice,
            'status' => $product->status->value,
            'warranty_days' => (int) $product->warranty_days,
            'stock_qty' => (int) $variants->sum('stock_qty'),
            'variants_count' => $variants->count(),
            'image' => $primaryImage ? asset('storage/'.$primaryImage) : null,
            'images_count' => $imagesCount,
        ];
    }

    /**
     * Display the landing page with products.
     */
    public function index()
    {
        $products = Product::query()
            ->with(['images', 'variants'])
            ->orderByRaw("
                CASE
                    WHEN status = 'ready' THEN 1
                    WHEN status = 'booked' THEN 2
                    ELSE 3
                END
            ")
            ->latest()
            ->take(6)
            ->get();

        $formattedProducts = $products
            ->map(fn (Product $product) => $this->formatCardProduct($product))
            ->values()
            ->all();

        $store = StoreSetting::first();
        $testimonials = Testimonial::where('status', 'approved')->latest()->get();

        return Inertia::render('welcome', [
            'products' => $formattedProducts,
            'store' => $store,
            'testimonials' => $testimonials,
        ]);
    }

    /**
     * Display the catalog page with search, filters, and pagination.
     */
    public function catalog(Request $request)
    {
        $query = Product::query()->with(['images', 'variants']);

        // Filter: Search
        if ($request->filled('q')) {
            $search = $request->q;
            $query->where(function ($q) use ($search) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('brand', 'like', "%{$search}%")
                    ->orWhere('processor', 'like', "%{$search}%")
                    ->orWhere('ram', 'like', "%{$search}%")
                    ->orWhere('vga', 'like', "%{$search}%")
                    ->orWhere('storage', 'like', "%{$search}%")
                    ->orWhereHas('variants', function ($vq) use ($search) {
                        $vq->where('label', 'like', "%{$search}%")
                            ->orWhere('processor', 'like', "%{$search}%")
                            ->orWhere('ram', 'like', "%{$search}%")
                            ->orWhere('storage', 'like', "%{$search}%")
                            ->orWhere('vga', 'like', "%{$search}%");
                    });
            });
        }

        // Filter: Brand
        if ($request->filled('brand') && $request->brand !== 'all') {
            $query->where('brand', $request->brand);
        }

        // Filter: Status
        if ($request->filled('status') && in_array($request->status, ['ready', 'booked', 'sold'], true)) {
            $query->where('status', $request->status);
        }

        // Order by Status (READY first, then others) and Latest
        $products = $query->orderByRaw("
                CASE 
                    WHEN status = 'ready' THEN 1
                    WHEN status = 'booked' THEN 2
                    ELSE 3
                END
            ")
            ->latest()
            ->paginate(12)
            ->withQueryString();

        // Transform the collection items while keeping pagination intact
        $products->through(fn (Product $product) => $this->formatCardProduct($product));

        // Get unique brands for the filter dropdown
        $brands = Product::select('brand')
            ->distinct()
            ->whereNotNull('brand')
            ->where('brand', '!=', '')
            ->orderBy('brand')
            ->pluck('brand');

        $store = StoreSetting::first();

        return Inertia::render('catalog', [
            'products' => $products,
            'brands' => $brands,
            'filters' => $request->only(['q', 'brand', 'status']),
            'store' => $store,
        ]);
    }

    /**
     * Display the public product detail page with multi-angle swipe gallery, full specs,
     * and Web Booking + WhatsApp ordering options.
     */
    public function showProduct(string $slug): Response
    {
        $product = Product::query()
            ->with(['images', 'variants'])
            ->where('slug', $slug)
            ->firstOrFail();

        $gallery = $product->images->map(fn (ProductImage $img) => [
            'id' => $img->id,
            'url' => asset('storage/'.$img->image_path),
            'caption' => $img->caption,
            'is_primary' => (bool) $img->is_primary,
        ])->values()->all();

        if (empty($gallery) && $product->image_path) {
            $gallery = [[
                'id' => 0,
                'url' => asset('storage/'.$product->image_path),
                'caption' => 'Tampak Depan',
                'is_primary' => true,
            ]];
        }

        $variants = $product->variants->map(fn (ProductVariant $v) => [
            'id' => $v->id,
            'label' => $v->displayLabel(),
            'specs' => $v->specSummary() ?: 'Spesifikasi standar',
            'processor' => $v->processor,
            'ram' => $v->ram,
            'storage' => $v->storage,
            'vga' => $v->vga,
            'condition_notes' => $v->condition_notes,
            'price' => 'Rp '.number_format((float) $v->selling_price, 0, ',', '.'),
            'raw_price' => (float) $v->selling_price,
            'stock_qty' => (int) $v->stock_qty,
            'booked_qty' => (int) $v->booked_qty,
            'status' => $v->statusValue(),
        ])->values()->all();

        $specs = collect([$product->processor, $product->ram, $product->storage, $product->vga])
            ->filter()
            ->join(' • ');

        $relatedProducts = Product::query()
            ->with(['images', 'variants'])
            ->where('id', '!=', $product->id)
            ->where('status', ProductStatus::READY)
            ->orderByRaw('CASE WHEN brand = ? THEN 0 ELSE 1 END', [$product->brand ?? ''])
            ->latest()
            ->take(3)
            ->get()
            ->map(fn (Product $item) => $this->formatCardProduct($item));

        $store = StoreSetting::first();

        return Inertia::render('catalog-detail', [
            'product' => [
                'id' => $product->id,
                'slug' => $product->slug,
                'name' => $product->name,
                'brand' => $product->brand,
                'processor' => $product->processor,
                'ram' => $product->ram,
                'storage' => $product->storage,
                'vga' => $product->vga,
                'specs' => $specs ?: 'Spesifikasi tidak tersedia',
                'condition_notes' => $product->condition_notes,
                'price' => 'Rp '.number_format((float) $product->selling_price, 0, ',', '.'),
                'raw_price' => (float) $product->selling_price,
                'warranty_days' => (int) $product->warranty_days,
                'stock_qty' => $product->variants->isNotEmpty()
                    ? (int) $product->variants->sum('stock_qty')
                    : ($product->status === ProductStatus::READY ? max(1, (int) ($product->stock_qty ?? 1)) : 0),
                'variants_count' => max(1, count($variants)),
                'variants' => $variants,
                'status' => $product->status->value,
                'image' => $gallery[0]['url'] ?? null,
                'images_count' => count($gallery),
                'images' => $gallery,
            ],
            'relatedProducts' => $relatedProducts,
            'store' => $store,
        ]);
    }

    /**
     * Memproses booking online laptop dari halaman publik (/katalog atau /).
     * Mengunci stok unit dengan status BOOKED selama 24 jam.
     */
    public function bookProduct(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'product_id' => ['required', 'integer', Rule::exists('products', 'id')->whereNull('deleted_at')],
            'product_variant_id' => ['nullable', 'integer', Rule::exists('product_variants', 'id')],
            'customer_name' => ['required', 'string', 'min:2', 'max:150'],
            'customer_phone' => ['required', 'string', 'min:9', 'max:25'],
        ], [
            'product_id.required' => 'Unit laptop tidak valid.',
            'product_id.exists' => 'Unit laptop tidak ditemukan.',
            'customer_name.required' => 'Nama lengkap wajib diisi.',
            'customer_name.min' => 'Nama lengkap minimal 2 karakter.',
            'customer_phone.required' => 'Nomor WhatsApp wajib diisi.',
        ]);

        $normalizedPhone = $this->normalizePhone($validated['customer_phone']);
        if (strlen($normalizedPhone) < 10 || strlen($normalizedPhone) > 15) {
            return back()->withErrors([
                'customer_phone' => 'Nomor WhatsApp tidak valid (gunakan 10–15 digit nomor aktif).',
            ]);
        }

        try {
            $result = DB::transaction(function () use ($validated, $normalizedPhone) {
                $product = Product::lockForUpdate()->findOrFail($validated['product_id']);
                $variantId = isset($validated['product_variant_id']) ? (int) $validated['product_variant_id'] : null;

                if ($variantId) {
                    $variant = ProductVariant::where('product_id', $product->id)
                        ->lockForUpdate()
                        ->find($variantId);

                    if (! $variant) {
                        throw new \RuntimeException('Varian spesifikasi yang dipilih tidak valid.');
                    }
                } else {
                    $variant = $product->variants()
                        ->where('stock_qty', '>', 0)
                        ->orderBy('sort_order')
                        ->orderBy('id')
                        ->lockForUpdate()
                        ->first();

                    if (! $variant && ! $product->variants()->exists()) {
                        $variant = $product->ensureDefaultVariant();
                    }
                }

                if (! $variant || $variant->stock_qty < 1) {
                    throw new \RuntimeException('Maaf, varian laptop ini baru saja di-booking atau terjual.');
                }

                $datePart = now()->format('Ymd');
                $prefix = "BKG-{$datePart}-";

                $lastBooking = OnlineBooking::withTrashed()
                    ->where('booking_number', 'like', $prefix.'%')
                    ->lockForUpdate()
                    ->orderByDesc('booking_number')
                    ->first();

                $nextSeq = $lastBooking
                    ? ((int) substr($lastBooking->booking_number, strlen($prefix))) + 1
                    : 1;

                $bookingNumber = $prefix.str_pad((string) $nextSeq, 3, '0', STR_PAD_LEFT);
                $expiresAt = now()->addHours(24);

                $booking = OnlineBooking::create([
                    'booking_number' => $bookingNumber,
                    'product_id' => $product->id,
                    'product_variant_id' => $variant->id,
                    'customer_name' => trim($validated['customer_name']),
                    'customer_phone' => $normalizedPhone,
                    'status' => BookingStatus::PENDING,
                    'expires_at' => $expiresAt,
                ]);

                $variant->decrement('stock_qty', 1);
                $variant->increment('booked_qty', 1);
                $product->syncFromVariants();

                return [
                    'booking' => $booking,
                    'product' => $product->fresh(),
                    'variant' => $variant->fresh(),
                    'expires_at' => $expiresAt,
                ];
            });

            /** @var OnlineBooking $booking */
            $booking = $result['booking'];
            /** @var Product $product */
            $product = $result['product'];
            /** @var ProductVariant $variant */
            $variant = $result['variant'];
            $expiresAt = $result['expires_at'];
            $displayUnitName = $product->variants()->count() > 1
                ? "{$product->name} ({$variant->displayLabel()})"
                : $product->name;

            // Kirim notifikasi lonceng (database + Reverb broadcast) ke Administrator & Pegawai aktif
            // serta broadcast event real-time ke halaman /sales/online (aman bila Reverb sedang offline).
            try {
                $recipients = User::where('is_active', true)
                    ->where(function ($q) {
                        $q->whereHas('roles', fn ($qr) => $qr->where('name', 'administrator'))
                            ->orWhereHas('roles.permissions', fn ($qp) => $qp->where('name', 'sales.online_booking'))
                            ->orWhereHas('permissions', fn ($qp) => $qp->where('name', 'sales.online_booking'));
                    })
                    ->get();

                if ($recipients->isNotEmpty()) {
                    Notification::send(
                        $recipients,
                        new OnlineBookingNotification($booking, $displayUnitName)
                    );
                }

                broadcast(new OnlineBookingBroadcast($booking, 'created', $displayUnitName));
            } catch (\Throwable $notifyError) {
                Log::warning('Gagal mengirim notifikasi real-time booking online: '.$notifyError->getMessage());
            }

            Inertia::flash('booking_success', [
                'booking_number' => $booking->booking_number,
                'product_name' => $displayUnitName,
                'product_price' => 'Rp '.number_format((float) $variant->selling_price, 0, ',', '.'),
                'customer_name' => $booking->customer_name,
                'customer_phone' => $booking->customer_phone,
                'expires_at' => $expiresAt->translatedFormat('d M Y, H:i').' WIB',
            ]);

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Booking {$booking->booking_number} berhasil! Unit diamankan selama 24 jam.",
            ]);
        } catch (\RuntimeException $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => $e->getMessage(),
            ]);
        } catch (\Throwable $e) {
            Log::error('Gagal memproses booking online publik: '.$e->getMessage());
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Gagal memproses booking saat ini. Silakan coba lagi atau hubungi admin via WhatsApp.',
            ]);
        }

        return back();
    }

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
}
