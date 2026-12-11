<?php

namespace App\Http\Controllers\CRM;

use App\Enums\ServiceStatus;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\Device;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class CustomerController extends Controller
{
    /**
     * Normalisasi nomor telepon ke format internasional 62... (sama dengan mutator Customer).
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
     * Query builder bersama untuk halaman index dan export CSV.
     */
    private function buildFilteredQuery(Request $request): Builder
    {
        $query = Customer::query()
            ->withCount(['serviceOrders', 'devices', 'posTransactions', 'purchaseOrders'])
            ->withMax('serviceOrders', 'created_at');

        // Pencarian pintar: nama, alamat, nomor mentah, & nomor ternormalisasi (08... -> 628...)
        if ($request->filled('search')) {
            $search = trim((string) $request->input('search'));
            $normalizedPhone = $this->normalizePhone($search);

            $query->where(function (Builder $q) use ($search, $normalizedPhone) {
                $q->where('name', 'like', "%{$search}%")
                    ->orWhere('address', 'like', "%{$search}%")
                    ->orWhere('phone', 'like', "%{$search}%");

                if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                    $q->orWhere('phone', 'like', "%{$normalizedPhone}%");
                }
            });
        }

        // Filter segmen pelanggan
        $segment = (string) $request->input('segment', 'all');
        match ($segment) {
            'loyal' => $query->has('serviceOrders', '>=', 2),
            'has_service' => $query->has('serviceOrders', '>=', 1),
            'no_service' => $query->doesntHave('serviceOrders'),
            'has_pos' => $query->has('posTransactions', '>=', 1),
            default => null,
        };

        // Pengurutan dinamis
        $sort = (string) $request->input('sort', 'latest');
        match ($sort) {
            'most_services' => $query->orderByDesc('service_orders_count')->latest(),
            'last_visit' => $query->orderByRaw('service_orders_max_created_at IS NULL, service_orders_max_created_at DESC')->latest(),
            'name_asc' => $query->orderBy('name'),
            default => $query->latest(),
        };

        return $query;
    }

    /**
     * Menampilkan daftar pelanggan dengan KPI, filter segmen, sorting, dan paginasi standar.
     */
    public function index(Request $request): Response
    {
        $perPage = $this->resolvePerPageParam($request);
        $limit = $this->resolvePerPage($request);

        $customers = $this->buildFilteredQuery($request)
            ->paginate($limit)
            ->withQueryString()
            ->through(fn (Customer $customer) => [
                'id' => $customer->id,
                'name' => $customer->name,
                'phone' => $customer->phone,
                'address' => $customer->address ?? '',
                'devices_count' => (int) $customer->devices_count,
                'service_orders_count' => (int) $customer->service_orders_count,
                'pos_transactions_count' => (int) $customer->pos_transactions_count,
                'purchase_orders_count' => (int) $customer->purchase_orders_count,
                'last_service_date' => $customer->service_orders_max_created_at
                    ? Carbon::parse($customer->service_orders_max_created_at)->locale('id')->translatedFormat('d M Y')
                    : 'Belum ada servis',
                'created_at_formatted' => $customer->created_at
                    ? Carbon::parse($customer->created_at)->locale('id')->translatedFormat('d M Y')
                    : '-',
            ]);

        $summary = [
            'total_customers' => Customer::count(),
            'new_this_month' => Customer::whereYear('created_at', now()->year)
                ->whereMonth('created_at', now()->month)
                ->count(),
            'loyal_customers' => Customer::has('serviceOrders', '>=', 2)->count(),
            'total_devices' => Device::count(),
        ];

        return Inertia::render('customers/index', [
            'customers' => $customers,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'segment' => $request->input('segment', 'all'),
                'sort' => $request->input('sort', 'latest'),
                'per_page' => $perPage,
            ],
        ]);
    }

    /**
     * Menambahkan data pelanggan baru secara manual.
     */
    public function store(Request $request): RedirectResponse
    {
        $normalizedPhone = $this->normalizePhone($request->input('phone'));
        $request->merge(['phone' => $normalizedPhone]);

        if ($normalizedPhone !== '' && Customer::onlyTrashed()->where('phone', $normalizedPhone)->exists()) {
            return back()->withErrors([
                'phone' => 'Nomor WhatsApp ini sudah ada di Arsip Data (Tempat Sampah). Silakan pulihkan data lama terlebih dahulu.',
            ])->withInput();
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => ['required', 'string', 'min:9', 'max:20', Rule::unique('customers', 'phone')],
            'address' => ['nullable', 'string', 'max:500'],
        ], [
            'name.required' => 'Nama pelanggan wajib diisi.',
            'phone.required' => 'Nomor WhatsApp wajib diisi.',
            'phone.min' => 'Nomor WhatsApp minimal 9 digit.',
            'phone.unique' => 'Nomor WhatsApp ini sudah terdaftar pada pelanggan lain.',
        ]);

        $customer = Customer::create([
            'name' => trim($validated['name']),
            'phone' => $validated['phone'],
            'address' => $validated['address'] ? trim($validated['address']) : null,
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Pelanggan {$customer->name} berhasil ditambahkan.",
        ]);

        return back();
    }

    /**
     * Memperbarui data profil pelanggan (nama, nomor WA, alamat).
     */
    public function update(Request $request, Customer $customer): RedirectResponse
    {
        $normalizedPhone = $this->normalizePhone($request->input('phone'));
        $request->merge(['phone' => $normalizedPhone]);

        if ($normalizedPhone !== '' && Customer::onlyTrashed()->where('phone', $normalizedPhone)->exists()) {
            return back()->withErrors([
                'phone' => 'Nomor WhatsApp ini sudah terdaftar pada pelanggan di Arsip Data (Tempat Sampah).',
            ])->withInput();
        }

        $validated = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'phone' => [
                'required',
                'string',
                'min:9',
                'max:20',
                Rule::unique('customers', 'phone')->ignore($customer->id),
            ],
            'address' => ['nullable', 'string', 'max:500'],
        ], [
            'name.required' => 'Nama pelanggan wajib diisi.',
            'phone.required' => 'Nomor WhatsApp wajib diisi.',
            'phone.min' => 'Nomor WhatsApp minimal 9 digit.',
            'phone.unique' => 'Nomor WhatsApp ini sudah digunakan oleh pelanggan lain.',
        ]);

        $customer->update([
            'name' => trim($validated['name']),
            'phone' => $validated['phone'],
            'address' => $validated['address'] ? trim($validated['address']) : null,
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Data pelanggan {$customer->name} berhasil diperbarui.",
        ]);

        return back();
    }

    /**
     * Mengambil profil lengkap 360° pelanggan (Perangkat, Servis, POS, Trade-In) dalam format JSON.
     */
    public function show(Customer $customer): JsonResponse
    {
        $customer->load([
            'devices' => fn ($q) => $q->withCount('serviceOrders')->latest(),
            'serviceOrders' => fn ($q) => $q->with(['device' => fn ($dq) => $dq->withTrashed()])->latest()->limit(30),
            'posTransactions' => fn ($q) => $q->withCount('items')->latest()->limit(30),
            'purchaseOrders' => fn ($q) => $q->latest()->limit(30),
        ]);

        $totalServiceSpent = (float) $customer->serviceOrders()
            ->where('status', ServiceStatus::TAKEN->value)
            ->sum('final_cost');

        $totalPosSpent = (float) $customer->posTransactions()->sum('final_amount');
        $totalTradeIn = (float) $customer->purchaseOrders()->sum('purchase_price');

        return response()->json([
            'customer' => [
                'id' => $customer->id,
                'name' => $customer->name,
                'phone' => $customer->phone,
                'address' => $customer->address ?? '',
                'created_at' => $customer->created_at
                    ? Carbon::parse($customer->created_at)->locale('id')->translatedFormat('d M Y')
                    : '-',
            ],
            'stats' => [
                'total_spent' => $totalServiceSpent + $totalPosSpent,
                'total_service_spent' => $totalServiceSpent,
                'total_pos_spent' => $totalPosSpent,
                'total_trade_in' => $totalTradeIn,
                'service_count' => $customer->serviceOrders()->count(),
                'pos_count' => $customer->posTransactions()->count(),
                'trade_in_count' => $customer->purchaseOrders()->count(),
                'device_count' => $customer->devices()->count(),
            ],
            'devices' => $customer->devices->map(fn (Device $device) => [
                'id' => $device->id,
                'device_type' => $device->device_type ?? 'Perangkat',
                'brand' => $device->brand ?? '-',
                'model' => $device->model ?? '-',
                'serial_number' => $device->serial_number,
                'service_orders_count' => (int) $device->service_orders_count,
            ])->values(),
            'service_orders' => $customer->serviceOrders->map(fn ($order) => [
                'id' => $order->id,
                'order_number' => $order->order_number,
                'device_name' => trim(($order->device?->brand ?? '').' '.($order->device?->model ?? '')) ?: '-',
                'complaint' => $order->complaint,
                'status' => $order->status->value,
                'status_label' => $order->status->label(),
                'cost' => in_array($order->status->value, ['cancelled', 'returned'], true)
                    ? (float) ($order->final_cost ?? 0)
                    : (float) ($order->final_cost > 0 ? $order->final_cost : ($order->estimated_cost ?? 0)),
                'date' => $order->created_at
                    ? Carbon::parse($order->created_at)->locale('id')->translatedFormat('d M Y')
                    : '-',
            ])->values(),
            'pos_transactions' => $customer->posTransactions->map(fn ($pos) => [
                'id' => $pos->id,
                'invoice_number' => $pos->invoice_number,
                'items_count' => (int) $pos->items_count,
                'final_amount' => (float) $pos->final_amount,
                'payment_method' => $pos->payment_method,
                'date' => $pos->created_at
                    ? Carbon::parse($pos->created_at)->locale('id')->translatedFormat('d M Y, H:i')
                    : '-',
            ])->values(),
            'purchase_orders' => $customer->purchaseOrders->map(fn ($po) => [
                'id' => $po->id,
                'purchase_number' => $po->purchase_number,
                'item_name' => $po->item_name,
                'purchase_price' => (float) $po->purchase_price,
                'date' => $po->created_at
                    ? Carbon::parse($po->created_at)->locale('id')->translatedFormat('d M Y')
                    : '-',
            ])->values(),
        ]);
    }

    /**
     * Export daftar pelanggan (mengikuti filter aktif) ke format Excel (CSV UTF-8 BOM).
     */
    public function export(Request $request): StreamedResponse
    {
        $customers = $this->buildFilteredQuery($request)->get();
        $fileName = 'Daftar-Pelanggan-'.now()->format('Y-m-d').'.csv';

        return response()->streamDownload(function () use ($customers) {
            $handle = fopen('php://output', 'w');
            // UTF-8 BOM agar Excel langsung membaca karakter Indonesia dengan benar
            fprintf($handle, chr(0xEF).chr(0xBB).chr(0xBF));

            fputcsv($handle, [
                'No',
                'Nama Pelanggan',
                'No. WhatsApp',
                'Alamat',
                'Jumlah Perangkat',
                'Riwayat Servis',
                'Transaksi POS',
                'Trade-In',
                'Kunjungan Terakhir',
                'Terdaftar Sejak',
            ]);

            foreach ($customers as $index => $customer) {
                $safeName = (string) ($customer->name ?? '-');
                if ($safeName !== '' && in_array($safeName[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                    $safeName = "'".$safeName;
                }
                $safeAddress = (string) ($customer->address ?: '-');
                if ($safeAddress !== '' && in_array($safeAddress[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                    $safeAddress = "'".$safeAddress;
                }

                fputcsv($handle, [
                    $index + 1,
                    $safeName,
                    $customer->phone ? "'".$customer->phone : '-',
                    $safeAddress,
                    (int) $customer->devices_count,
                    (int) $customer->service_orders_count,
                    (int) $customer->pos_transactions_count,
                    (int) $customer->purchase_orders_count,
                    $customer->service_orders_max_created_at
                        ? Carbon::parse($customer->service_orders_max_created_at)->locale('id')->translatedFormat('d M Y')
                        : 'Belum ada servis',
                    $customer->created_at
                        ? Carbon::parse($customer->created_at)->locale('id')->translatedFormat('d M Y')
                        : '-',
                ]);
            }

            fclose($handle);
        }, $fileName, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Menghapus (Soft Delete) data pelanggan secara aman (Khusus Administrator).
     */
    public function destroy(Customer $customer): RedirectResponse
    {
        $customer->delete();

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Pelanggan {$customer->name} berhasil dipindahkan ke Arsip Data.",
        ]);

        return back();
    }
}
