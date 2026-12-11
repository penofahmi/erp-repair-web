<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Product;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\User;
use App\Support\ActivityLogger;
use Carbon\Carbon;
use Illuminate\Database\QueryException;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Pagination\LengthAwarePaginator;
use Illuminate\Pagination\Paginator;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class TrashController extends Controller
{
    /**
     * Normalisasi nomor telepon untuk pencarian (08... -> 628...).
     */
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
     * Menampilkan daftar semua data yang dihapus sementara (Soft Deletes):
     * Pegawai, Pelanggan, Pesanan Servis, Produk Laptop, dan Sparepart.
     */
    public function index(Request $request): Response
    {
        $search = trim((string) $request->input('search', ''));
        $normalizedPhone = $this->normalizePhone($search);
        $typeFilter = (string) $request->input('type', 'all');
        $perPage = $this->resolvePerPageParam($request);
        $limit = $this->resolvePerPage($request);

        $trashItems = collect();

        // 1. Pegawai (User)
        if ($typeFilter === 'all' || $typeFilter === 'pegawai') {
            $usersQuery = User::onlyTrashed();

            if ($search !== '') {
                $usersQuery->where(function ($q) use ($search, $normalizedPhone) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone_number', 'like', "%{$search}%");
                    if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                        $q->orWhere('phone_number', 'like', "%{$normalizedPhone}%");
                    }
                });
            }

            $users = $usersQuery->get()->map(fn (User $user) => [
                'id' => $user->id,
                'type' => 'pegawai',
                'category_label' => 'Pegawai',
                'data_info' => $user->name.' ('.$user->email.')',
                'deleted_timestamp' => $user->deleted_at,
                'deleted_at' => Carbon::parse($user->deleted_at)->locale('id')->translatedFormat('d M Y, H:i'),
            ]);
            $trashItems = $trashItems->merge($users);
        }

        // 2. Pelanggan (Customer)
        if ($typeFilter === 'all' || $typeFilter === 'customer') {
            $customerQuery = Customer::onlyTrashed();

            if ($search !== '') {
                $customerQuery->where(function ($q) use ($search, $normalizedPhone) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('phone', 'like', "%{$search}%");
                    if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                        $q->orWhere('phone', 'like', "%{$normalizedPhone}%");
                    }
                });
            }

            $customers = $customerQuery->get()->map(fn (Customer $customer) => [
                'id' => $customer->id,
                'type' => 'customer',
                'category_label' => 'Pelanggan',
                'data_info' => $customer->name.' (+'.$customer->phone.')',
                'deleted_timestamp' => $customer->deleted_at,
                'deleted_at' => Carbon::parse($customer->deleted_at)->locale('id')->translatedFormat('d M Y, H:i'),
            ]);
            $trashItems = $trashItems->merge($customers);
        }

        // 3. Pesanan Servis (ServiceOrder)
        if ($typeFilter === 'all' || $typeFilter === 'servis') {
            $serviceQuery = ServiceOrder::onlyTrashed()
                ->with([
                    'customer' => fn ($q) => $q->withTrashed(),
                    'device' => fn ($q) => $q->withTrashed(),
                ]);

            if ($search !== '') {
                $serviceQuery->where(function ($q) use ($search) {
                    $q->where('order_number', 'like', "%{$search}%")
                        ->orWhereHas('customer', function ($qCust) use ($search) {
                            $qCust->withTrashed()->where('name', 'like', "%{$search}%");
                        });
                });
            }

            $services = $serviceQuery->get()->map(function (ServiceOrder $service) {
                $deviceName = trim(($service->device?->brand ?? '').' '.($service->device?->model ?? ''));
                $suffix = $deviceName !== '' ? " — {$deviceName}" : '';

                return [
                    'id' => $service->id,
                    'type' => 'servis',
                    'category_label' => 'Servis',
                    'data_info' => $service->order_number.' ('.($service->customer?->name ?? 'N/A').')'.$suffix,
                    'deleted_timestamp' => $service->deleted_at,
                    'deleted_at' => Carbon::parse($service->deleted_at)->locale('id')->translatedFormat('d M Y, H:i'),
                ];
            });
            $trashItems = $trashItems->merge($services);
        }

        // 4. Produk Laptop / PC (Product)
        if ($typeFilter === 'all' || $typeFilter === 'product') {
            $productQuery = Product::onlyTrashed();

            if ($search !== '') {
                $productQuery->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('brand', 'like', "%{$search}%")
                        ->orWhere('slug', 'like', "%{$search}%");
                });
            }

            $products = $productQuery->get()->map(fn (Product $product) => [
                'id' => $product->id,
                'type' => 'product',
                'category_label' => 'Produk Laptop',
                'data_info' => $product->name.($product->brand ? " ({$product->brand})" : ''),
                'deleted_timestamp' => $product->deleted_at,
                'deleted_at' => Carbon::parse($product->deleted_at)->locale('id')->translatedFormat('d M Y, H:i'),
            ]);
            $trashItems = $trashItems->merge($products);
        }

        // 5. Sparepart (SparePart)
        if ($typeFilter === 'all' || $typeFilter === 'sparepart') {
            $sparePartQuery = SparePart::onlyTrashed();

            if ($search !== '') {
                $sparePartQuery->where(function ($q) use ($search) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('sku', 'like', "%{$search}%");
                });
            }

            $spareParts = $sparePartQuery->get()->map(fn (SparePart $part) => [
                'id' => $part->id,
                'type' => 'sparepart',
                'category_label' => 'Sparepart',
                'data_info' => $part->name.($part->sku ? " [SKU: {$part->sku}]" : ''),
                'deleted_timestamp' => $part->deleted_at,
                'deleted_at' => Carbon::parse($part->deleted_at)->locale('id')->translatedFormat('d M Y, H:i'),
            ]);
            $trashItems = $trashItems->merge($spareParts);
        }

        // Sorting global (terbaru dihapus di atas)
        $trashItems = $trashItems->sortByDesc('deleted_timestamp')->values();

        // Manual Pagination
        $page = Paginator::resolveCurrentPage() ?: 1;
        $paginatedItems = new LengthAwarePaginator(
            $trashItems->forPage($page, $limit)->values(),
            $trashItems->count(),
            $limit,
            $page,
            ['path' => Paginator::resolveCurrentPath(), 'query' => $request->query()]
        );

        // Ringkasan jumlah arsip per kategori
        $pegawaiCount = User::onlyTrashed()->count();
        $customerCount = Customer::onlyTrashed()->count();
        $servisCount = ServiceOrder::onlyTrashed()->count();
        $productCount = Product::onlyTrashed()->count();
        $sparepartCount = SparePart::onlyTrashed()->count();

        return Inertia::render('trash/index', [
            'trashItems' => $paginatedItems,
            'summary' => [
                'total' => $pegawaiCount + $customerCount + $servisCount + $productCount + $sparepartCount,
                'pegawai' => $pegawaiCount,
                'customer' => $customerCount,
                'servis' => $servisCount,
                'product' => $productCount,
                'sparepart' => $sparepartCount,
            ],
            'filters' => [
                'search' => $search,
                'type' => $typeFilter,
                'per_page' => $perPage,
            ],
        ]);
    }

    /**
     * Memulihkan data dari Arsip Data berdasarkan tipe entitasnya.
     */
    public function restore(Request $request, string $type, string|int $id): RedirectResponse
    {
        $message = '';

        switch ($type) {
            case 'pegawai':
                $record = User::onlyTrashed()->findOrFail($id);

                if ($record->hasRole('administrator') && ! $request->user()?->hasRole('administrator')) {
                    Inertia::flash('toast', [
                        'type' => 'error',
                        'message' => 'Hanya Administrator yang dapat memulihkan akun Administrator.',
                    ]);

                    return back();
                }

                if (User::where('email', $record->email)->exists()) {
                    Inertia::flash('toast', [
                        'type' => 'error',
                        'message' => 'Gagal memulihkan! Email pegawai ini sudah digunakan oleh akun lain yang aktif.',
                    ]);

                    return back();
                }

                if ($record->phone_number && User::where('phone_number', $record->phone_number)->exists()) {
                    Inertia::flash('toast', [
                        'type' => 'error',
                        'message' => 'Gagal memulihkan! Nomor WhatsApp pegawai ini sudah digunakan oleh akun lain yang aktif.',
                    ]);

                    return back();
                }

                $record->restore();
                $message = "Data Pegawai ({$record->name}) berhasil dipulihkan.";
                break;

            case 'customer':
                $record = Customer::onlyTrashed()->findOrFail($id);

                if ($record->phone && Customer::where('phone', $record->phone)->exists()) {
                    Inertia::flash('toast', [
                        'type' => 'error',
                        'message' => 'Gagal memulihkan! Nomor WhatsApp ini sudah dipakai oleh pelanggan lain yang aktif.',
                    ]);

                    return back();
                }

                $record->restore();
                $message = "Data Pelanggan ({$record->name}) berhasil dipulihkan.";
                break;

            case 'servis':
                $record = ServiceOrder::onlyTrashed()->findOrFail($id);
                $record->restore();
                $message = "Nota Servis ({$record->order_number}) berhasil dipulihkan.";
                break;

            case 'product':
                $record = Product::onlyTrashed()->findOrFail($id);

                if ($record->slug && Product::where('slug', $record->slug)->exists()) {
                    Inertia::flash('toast', [
                        'type' => 'error',
                        'message' => 'Gagal memulihkan! Slug produk ini sudah dipakai produk lain yang aktif.',
                    ]);

                    return back();
                }

                $record->restore();
                $message = "Produk ({$record->name}) berhasil dipulihkan ke katalog.";
                break;

            case 'sparepart':
                $record = SparePart::onlyTrashed()->findOrFail($id);

                if ($record->sku && SparePart::where('sku', $record->sku)->exists()) {
                    Inertia::flash('toast', [
                        'type' => 'error',
                        'message' => 'Gagal memulihkan! Kode SKU sparepart ini sudah dipakai sparepart lain yang aktif.',
                    ]);

                    return back();
                }

                $record->restore();
                $message = "Sparepart ({$record->name}) berhasil dipulihkan ke inventaris.";
                break;

            default:
                abort(404, 'Tipe data tidak dikenali sistem.');
        }

        ActivityLogger::record(
            'trash',
            'restore',
            $message,
            $record ?? null,
            ['type' => $type, 'id' => $id],
            'info',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $message,
        ]);

        return back();
    }

    /**
     * Menghapus data secara permanen dari basis data (Force Delete) dengan proteksi relasi FK.
     */
    public function forceDelete(Request $request, string $type, string|int $id): RedirectResponse
    {
        try {
            $message = '';

            switch ($type) {
                case 'pegawai':
                    $record = User::onlyTrashed()->findOrFail($id);
                    if ($record->hasRole('administrator') && ! $request->user()?->hasRole('administrator')) {
                        Inertia::flash('toast', [
                            'type' => 'error',
                            'message' => 'Hanya Administrator yang dapat menghapus permanen akun Administrator.',
                        ]);

                        return back();
                    }
                    $record->tokens()->delete();
                    $record->forceDelete();
                    $message = 'Data Pegawai telah dihapus secara permanen.';
                    break;

                case 'customer':
                    $record = Customer::onlyTrashed()->findOrFail($id);
                    if ($record->serviceOrders()->withTrashed()->exists() || $record->posTransactions()->exists() || $record->purchaseOrders()->withTrashed()->exists()) {
                        Inertia::flash('toast', [
                            'type' => 'error',
                            'message' => 'Pelanggan tidak dapat dihapus permanen karena masih terhubung dengan riwayat servis, POS, atau trade-in.',
                        ]);

                        return back();
                    }
                    $record->forceDelete();
                    $message = 'Data Pelanggan telah dihapus secara permanen.';
                    break;

                case 'servis':
                    $record = ServiceOrder::onlyTrashed()->findOrFail($id);
                    if ($record->transactions()->exists() || $record->warranty()->exists()) {
                        Inertia::flash('toast', [
                            'type' => 'error',
                            'message' => 'Nota servis tidak dapat dihapus permanen karena masih terhubung dengan riwayat kas atau kartu garansi.',
                        ]);

                        return back();
                    }
                    $record->forceDelete();
                    $message = 'Data Pesanan Servis telah dihapus secara permanen.';
                    break;

                case 'product':
                    $record = Product::onlyTrashed()->with('images')->findOrFail($id);
                    if ($record->posTransactionItems()->exists() || $record->onlineBookings()->withTrashed()->exists()) {
                        Inertia::flash('toast', [
                            'type' => 'error',
                            'message' => 'Produk tidak dapat dihapus permanen karena masih terhubung dengan riwayat transaksi POS atau booking online.',
                        ]);

                        return back();
                    }
                    $imagePaths = $record->images->pluck('image_path')->all();
                    if ($record->image_path) {
                        $imagePaths[] = $record->image_path;
                    }
                    $record->forceDelete();

                    foreach (array_unique(array_filter($imagePaths)) as $path) {
                        $cleanPath = ltrim(str_replace('/storage/', '', $path), '/');
                        Storage::disk('public')->delete($cleanPath);
                    }
                    $message = 'Data Produk telah dihapus secara permanen.';
                    break;

                case 'sparepart':
                    $record = SparePart::onlyTrashed()->findOrFail($id);
                    if ($record->serviceOrders()->withTrashed()->exists() || $record->posTransactionItems()->exists()) {
                        Inertia::flash('toast', [
                            'type' => 'error',
                            'message' => 'Sparepart tidak dapat dihapus permanen karena masih tercatat pada riwayat nota servis atau transaksi POS.',
                        ]);

                        return back();
                    }
                    $record->forceDelete();
                    $message = 'Data Sparepart telah dihapus secara permanen.';
                    break;

                default:
                    abort(404, 'Tipe data tidak dikenali sistem.');
            }

            ActivityLogger::record(
                'trash',
                'force_delete',
                $message,
                null,
                ['type' => $type, 'id' => $id],
                'danger',
            );

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $message,
            ]);
        } catch (QueryException $e) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Data tidak dapat dihapus permanen karena masih terhubung dengan riwayat nota servis atau transaksi keuangan.',
            ]);
        }

        return back();
    }
}
