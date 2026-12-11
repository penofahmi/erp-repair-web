<?php

namespace App\Http\Controllers\Services;

use App\Enums\ServiceStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Events\ServiceOrderCreated;
use App\Http\Controllers\Controller;
use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\Transaction;
use App\Models\Warranty;
use App\Services\ServiceOrderService;
use App\Support\ActivityLogger;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class WarrantyController extends Controller
{
    /**
     * Normalisasi nomor HP untuk pencarian (08... -> 628...).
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
     * Terapkan filter sumber garansi (Servis vs Penjualan POS).
     */
    private function applySourceFilter(Builder $query, string $source): void
    {
        match ($source) {
            'service' => $query->whereNotNull('service_order_id'),
            'pos' => $query->whereNull('service_order_id')->whereNotNull('pos_transaction_id'),
            default => null,
        };
    }

    /**
     * Bangun query garansi yang telah difilter (digunakan bersama oleh index & export).
     *
     * @param  array<string, mixed>  $filters
     */
    private function buildFilteredQuery(array $filters, CarbonInterface $today): Builder
    {
        $query = Warranty::with([
            'serviceOrder' => fn ($q) => $q->withTrashed(),
            'serviceOrder.customer' => fn ($q) => $q->withTrashed(),
            'serviceOrder.device' => fn ($q) => $q->withTrashed(),
            'serviceOrder.transactions',
            'posTransaction',
            'posTransaction.customer' => fn ($q) => $q->withTrashed(),
            'posTransaction.items.product' => fn ($q) => $q->withTrashed(),
            'posTransaction.items.sparePart' => fn ($q) => $q->withTrashed(),
        ]);

        $source = (string) ($filters['source'] ?? 'all');
        $this->applySourceFilter($query, $source);

        // Bungkus pencarian dalam closure agar tidak bocor menimpa filter status/sumber
        if (! empty($filters['search'])) {
            $search = trim((string) $filters['search']);
            $normalizedPhone = $this->normalizePhone($search);

            $query->where(function (Builder $q) use ($search, $normalizedPhone) {
                $q->where('warranty_code', 'like', "%{$search}%")
                    ->orWhere('notes', 'like', "%{$search}%")
                    ->orWhereHas('serviceOrder', function (Builder $qs) use ($search, $normalizedPhone) {
                        $qs->withTrashed()
                            ->where('order_number', 'like', "%{$search}%")
                            ->orWhereHas('device', function (Builder $qd) use ($search) {
                                $qd->withTrashed()
                                    ->where('brand', 'like', "%{$search}%")
                                    ->orWhere('model', 'like', "%{$search}%")
                                    ->orWhere('serial_number', 'like', "%{$search}%");
                            })
                            ->orWhereHas('customer', function (Builder $qc) use ($search, $normalizedPhone) {
                                $qc->withTrashed()
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('phone', 'like', "%{$search}%");
                                if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                                    $qc->orWhere('phone', 'like', "%{$normalizedPhone}%");
                                }
                            });
                    })
                    ->orWhereHas('posTransaction', function (Builder $qp) use ($search, $normalizedPhone) {
                        $qp->where('invoice_number', 'like', "%{$search}%")
                            ->orWhereHas('items.product', function (Builder $qprod) use ($search) {
                                $qprod->withTrashed()
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('brand', 'like', "%{$search}%");
                            })
                            ->orWhereHas('items.sparePart', function (Builder $qpart) use ($search) {
                                $qpart->withTrashed()
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('sku', 'like', "%{$search}%");
                            })
                            ->orWhereHas('customer', function (Builder $qc) use ($search, $normalizedPhone) {
                                $qc->withTrashed()
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('phone', 'like', "%{$search}%");
                                if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                                    $qc->orWhere('phone', 'like', "%{$normalizedPhone}%");
                                }
                            });
                    });
            });
        }

        if (! empty($filters['status']) && $filters['status'] !== 'all') {
            match ($filters['status']) {
                'active' => $query->where('status', WarrantyStatus::ACTIVE->value)
                    ->whereDate('end_date', '>=', $today),
                'expiring_soon' => $query->where('status', WarrantyStatus::ACTIVE->value)
                    ->whereDate('end_date', '>=', $today)
                    ->whereDate('end_date', '<=', $today->copy()->addDays(7)),
                'expired' => $query->where(function (Builder $q) use ($today) {
                    $q->where('status', WarrantyStatus::EXPIRED->value)
                        ->orWhere(function (Builder $q2) use ($today) {
                            $q2->where('status', WarrantyStatus::ACTIVE->value)
                                ->whereDate('end_date', '<', $today);
                        });
                }),
                'expired_or_void' => $query->where(function (Builder $q) use ($today) {
                    $q->whereIn('status', [WarrantyStatus::EXPIRED->value, WarrantyStatus::VOID->value])
                        ->orWhere(function (Builder $q2) use ($today) {
                            $q2->where('status', WarrantyStatus::ACTIVE->value)
                                ->whereDate('end_date', '<', $today);
                        });
                }),
                'claimed' => $query->where('claim_count', '>', 0),
                'void' => $query->where('status', WarrantyStatus::VOID->value),
                default => null,
            };
        }

        $sort = (string) ($filters['sort'] ?? 'latest');
        match ($sort) {
            'expiring_soon' => $query
                ->orderByRaw(
                    'CASE WHEN status = ? AND end_date >= ? THEN 0 ELSE 1 END ASC',
                    [WarrantyStatus::ACTIVE->value, $today->toDateString()]
                )
                ->orderBy('end_date', 'asc')
                ->latest('id'),
            'most_claimed' => $query->orderByDesc('claim_count')->latest('id'),
            default => $query->latest(),
        };

        return $query;
    }

    /**
     * Transformasi satu entitas Warranty menjadi array standar untuk frontend/export.
     *
     * @param  array<string, array<int, array<string, mixed>>>  $claimedOrdersByCode
     * @return array<string, mixed>
     */
    private function transformWarranty(Warranty $w, CarbonInterface $today, array $claimedOrdersByCode = []): array
    {
        $rawStatus = $w->status instanceof WarrantyStatus ? $w->status->value : (string) $w->status;
        $startDate = Carbon::parse($w->start_date)->startOfDay();
        $endDate = Carbon::parse($w->end_date)->startOfDay();
        $isExpired = $rawStatus === WarrantyStatus::ACTIVE->value && $endDate->lt($today);
        $currentStatus = $isExpired ? WarrantyStatus::EXPIRED->value : $rawStatus;

        $daysRemaining = (int) $today->diffInDays($endDate, false);
        $durationDays = max(1, (int) $startDate->diffInDays($endDate));
        $isPosWarranty = ! $w->service_order_id && (bool) $w->pos_transaction_id;

        $posProduct = $isPosWarranty
            ? $w->posTransaction?->items?->first(fn ($i) => $i->product !== null)?->product
            : null;
        $posItems = $isPosWarranty
            ? ($w->posTransaction?->items?->map(fn ($item) => [
                'name' => $item->product?->name ?? $item->sparePart?->name ?? 'Item POS',
                'quantity' => (int) $item->quantity,
                'subtotal' => (float) $item->subtotal,
                'type' => $item->product_id ? 'product' : 'sparepart',
            ])->values()->all() ?? [])
            : [];

        $refundableAmount = ServiceOrderService::getRefundableAmountForWarranty($w);

        return [
            'id' => $w->id,
            'warranty_code' => $w->warranty_code,
            'source_type' => $isPosWarranty ? 'pos' : 'service',
            'service_order_id' => $w->service_order_id,
            'pos_transaction_id' => $w->pos_transaction_id,
            'order_number' => $isPosWarranty
                ? ($w->posTransaction?->invoice_number ?? '-')
                : ($w->serviceOrder?->order_number ?? '-'),
            'customer_name' => $isPosWarranty
                ? ($w->posTransaction?->customer?->name ?? 'Pelanggan POS')
                : ($w->serviceOrder?->customer?->name ?? 'N/A'),
            'customer_phone' => $isPosWarranty
                ? ($w->posTransaction?->customer?->phone ?? '-')
                : ($w->serviceOrder?->customer?->phone ?? '-'),
            'device_name' => $isPosWarranty
                ? ($posProduct?->name ?? 'Unit Laptop POS')
                : (trim(($w->serviceOrder?->device?->brand ?? '').' '.($w->serviceOrder?->device?->model ?? '')) ?: '-'),
            'device_serial' => $isPosWarranty
                ? null
                : ($w->serviceOrder?->device?->serial_number ?: null),
            'service_complaint' => $isPosWarranty ? null : ($w->serviceOrder?->complaint ?: null),
            'pos_items' => $posItems,
            'start_date' => $startDate->copy()->locale('id')->translatedFormat('d M Y'),
            'end_date' => $endDate->copy()->locale('id')->translatedFormat('d M Y'),
            'start_date_raw' => $startDate->toDateString(),
            'end_date_raw' => $endDate->toDateString(),
            'duration_days' => $durationDays,
            'days_remaining' => $daysRemaining,
            'status' => $currentStatus,
            'raw_status' => $rawStatus,
            'claim_count' => (int) $w->claim_count,
            'notes' => $w->notes,
            'refundable_amount' => $refundableAmount,
            'claimed_orders' => $claimedOrdersByCode[$w->warranty_code] ?? [],
        ];
    }

    /**
     * Menampilkan daftar garansi (Garansi Servis & Garansi Penjualan Barang).
     */
    public function index(Request $request): Response
    {
        $source = in_array($request->query('source'), ['all', 'service', 'pos'], true)
            ? (string) $request->query('source')
            : 'all';
        $sort = in_array($request->query('sort'), ['latest', 'expiring_soon', 'most_claimed'], true)
            ? (string) $request->query('sort')
            : 'latest';

        $filters = [
            'search' => (string) $request->query('search', ''),
            'source' => $source,
            'status' => (string) $request->query('status', 'all'),
            'sort' => $sort,
            'per_page' => $this->resolvePerPageParam($request),
        ];

        $today = today();
        $limit = $this->resolvePerPage($request);
        $warranties = $this->buildFilteredQuery($filters, $today)
            ->paginate($limit)
            ->withQueryString();

        // Batch load riwayat nota servis klaim garansi untuk halaman aktif (tanpa N+1)
        $codesWithClaims = $warranties->getCollection()
            ->filter(fn (Warranty $w) => (int) $w->claim_count > 0 && ! empty($w->warranty_code))
            ->pluck('warranty_code')
            ->unique()
            ->values();

        $claimedOrdersByCode = [];
        if ($codesWithClaims->isNotEmpty()) {
            $claimOrders = ServiceOrder::withTrashed()
                ->select(['id', 'order_number', 'status', 'complaint', 'created_at'])
                ->where(function (Builder $q) use ($codesWithClaims) {
                    foreach ($codesWithClaims as $code) {
                        $q->orWhere('complaint', 'like', "%({$code})%");
                    }
                })
                ->latest()
                ->get();

            foreach ($codesWithClaims as $code) {
                $claimedOrdersByCode[$code] = $claimOrders
                    ->filter(fn (ServiceOrder $order) => str_contains((string) $order->complaint, "({$code})"))
                    ->map(fn (ServiceOrder $order) => [
                        'id' => $order->id,
                        'order_number' => $order->order_number,
                        'status' => $order->status instanceof ServiceStatus ? $order->status->value : (string) $order->status,
                        'status_label' => $order->status instanceof ServiceStatus ? $order->status->label() : (string) $order->status,
                        'created_at' => Carbon::parse($order->created_at)->locale('id')->translatedFormat('d M Y'),
                    ])
                    ->values()
                    ->all();
            }
        }

        $warranties->through(
            fn (Warranty $w) => $this->transformWarranty($w, $today, $claimedOrdersByCode)
        );

        // Ringkasan KPI dinamis mengikuti tab sumber garansi (Semua / Servis / Penjualan)
        $baseSummaryQuery = fn (): Builder => Warranty::query()->tap(
            fn (Builder $q) => $this->applySourceFilter($q, $source)
        );

        $summary = [
            'all_count' => Warranty::count(),
            'service_count' => Warranty::whereNotNull('service_order_id')->count(),
            'pos_count' => Warranty::whereNull('service_order_id')->whereNotNull('pos_transaction_id')->count(),
            'active_count' => $baseSummaryQuery()
                ->where('status', WarrantyStatus::ACTIVE->value)
                ->whereDate('end_date', '>=', $today)
                ->count(),
            'expiring_soon_count' => $baseSummaryQuery()
                ->where('status', WarrantyStatus::ACTIVE->value)
                ->whereDate('end_date', '>=', $today)
                ->whereDate('end_date', '<=', $today->copy()->addDays(7))
                ->count(),
            'claimed_count' => $baseSummaryQuery()
                ->where('claim_count', '>', 0)
                ->count(),
            'expired_or_void_count' => $baseSummaryQuery()
                ->where(function (Builder $q) use ($today) {
                    $q->where('status', WarrantyStatus::VOID->value)
                        ->orWhere('status', WarrantyStatus::EXPIRED->value)
                        ->orWhere(function (Builder $q2) use ($today) {
                            $q2->where('status', WarrantyStatus::ACTIVE->value)
                                ->whereDate('end_date', '<', $today);
                        });
                })
                ->count(),
        ];

        return Inertia::render('warranties/index', [
            'warranties' => $warranties,
            'summary' => $summary,
            'filters' => $filters,
        ]);
    }

    /**
     * Ekspor daftar garansi ke CSV (mengikuti filter sumber, status, pencarian & urutan).
     */
    public function export(Request $request): StreamedResponse
    {
        $source = in_array($request->query('source'), ['all', 'service', 'pos'], true)
            ? (string) $request->query('source')
            : 'all';
        $sort = in_array($request->query('sort'), ['latest', 'expiring_soon', 'most_claimed'], true)
            ? (string) $request->query('sort')
            : 'latest';

        $filters = [
            'search' => (string) $request->query('search', ''),
            'source' => $source,
            'status' => (string) $request->query('status', 'all'),
            'sort' => $sort,
        ];

        $today = today();
        $rows = $this->buildFilteredQuery($filters, $today)->get();
        $filename = 'data-garansi-'.now()->format('Ymd-His').'.csv';

        $sanitizeCsv = static function (?string $value): string {
            $str = (string) ($value ?? '');
            if ($str !== '' && in_array($str[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
                return "'".$str;
            }

            return $str;
        };

        return response()->streamDownload(function () use ($rows, $today, $sanitizeCsv) {
            $handle = fopen('php://output', 'w');
            if ($handle === false) {
                return;
            }

            // UTF-8 BOM agar Excel membaca karakter dengan benar
            fwrite($handle, "\xEF\xBB\xBF");

            fputcsv($handle, [
                'Kode Garansi',
                'Jenis Garansi',
                'No Nota / Struk',
                'Nama Pelanggan',
                'No WhatsApp',
                'Perangkat / Produk',
                'Serial Number',
                'Mulai Garansi',
                'Berakhir Garansi',
                'Durasi (Hari)',
                'Sisa Hari',
                'Status',
                'Jumlah Klaim',
                'Catatan',
            ]);

            foreach ($rows as $warranty) {
                $item = $this->transformWarranty($warranty, $today);
                $statusLabel = match ($item['status']) {
                    'active' => 'Aktif',
                    'expired' => 'Kedaluwarsa',
                    'void' => 'Hangus (Void)',
                    default => (string) $item['status'],
                };

                fputcsv($handle, [
                    $sanitizeCsv($item['warranty_code']),
                    $item['source_type'] === 'pos' ? 'Garansi Penjualan (POS)' : 'Garansi Servis',
                    $sanitizeCsv($item['order_number']),
                    $sanitizeCsv($item['customer_name']),
                    $sanitizeCsv($item['customer_phone']),
                    $sanitizeCsv($item['device_name']),
                    $sanitizeCsv($item['device_serial'] ?? '-'),
                    $item['start_date_raw'],
                    $item['end_date_raw'],
                    $item['duration_days'],
                    $item['days_remaining'],
                    $statusLabel,
                    $item['claim_count'],
                    $sanitizeCsv($item['notes'] ?? ''),
                ]);
            }

            fclose($handle);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }

    /**
     * Memperbarui status garansi (Void / Aktifkan kembali) serta opsi perpanjangan masa berlaku.
     */
    public function update(Request $request, Warranty $warranty): RedirectResponse
    {
        $minEndDate = Carbon::parse($warranty->start_date)->toDateString();

        $validated = $request->validate([
            'status' => ['required', 'in:active,void'],
            'notes' => ['required', 'string', 'max:1000'],
            'end_date' => ['nullable', 'date', "after_or_equal:{$minEndDate}"],
        ], [
            'notes.required' => 'Catatan alasan perubahan garansi wajib diisi.',
            'end_date.after_or_equal' => 'Tanggal berakhir garansi tidak boleh lebih awal dari tanggal mulai.',
        ]);

        $payload = [
            'status' => $validated['status'],
            'notes' => trim($validated['notes']),
        ];

        $isExtended = false;
        if (! empty($validated['end_date'])) {
            $newEndDate = Carbon::parse($validated['end_date'])->startOfDay();
            $currentEndDate = Carbon::parse($warranty->end_date)->startOfDay();
            $isExtended = ! $newEndDate->equalTo($currentEndDate);
            $payload['end_date'] = $newEndDate->toDateString();
        }

        $warranty->update($payload);

        $actionLabel = match (true) {
            $validated['status'] === 'void' => 'dihanguskan (Void)',
            $isExtended => 'diperpanjang masa berlakunya',
            default => 'diaktifkan kembali',
        };

        $auditAction = match (true) {
            $validated['status'] === 'void' => 'void',
            $isExtended => 'extend',
            default => 'reactivate',
        };

        ActivityLogger::record(
            'warranty',
            $auditAction,
            "Garansi {$warranty->warranty_code} {$actionLabel}",
            $warranty,
            [
                'warranty_code' => $warranty->warranty_code,
                'status' => $validated['status'],
                'end_date' => $warranty->end_date?->toDateString(),
                'notes' => $payload['notes'],
            ],
            $validated['status'] === 'void' ? 'warning' : 'info',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Garansi {$warranty->warranty_code} berhasil {$actionLabel}.",
        ]);

        return back();
    }

    /**
     * Memproses klaim garansi (divalidasi masih aktif & belum kedaluwarsa).
     * Menerbitkan pesanan servis (Service Order) baru dengan biaya Rp 0.
     */
    public function claim(Request $request, Warranty $warranty): RedirectResponse
    {
        $request->validate([
            'complaint' => ['required', 'string', 'max:1000'],
        ], [
            'complaint.required' => 'Keluhan klaim garansi wajib diisi.',
        ]);

        // Validasi status & masa berlaku garansi di backend
        $rawStatus = $warranty->status instanceof WarrantyStatus ? $warranty->status->value : (string) $warranty->status;
        $isExpired = Carbon::parse($warranty->end_date)->startOfDay()->lt(today());

        if ($rawStatus !== WarrantyStatus::ACTIVE->value || $isExpired) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => "Klaim ditolak! Garansi {$warranty->warranty_code} sudah tidak aktif atau telah kedaluwarsa.",
            ]);

            return back();
        }

        try {
            $newOrder = null;

            DB::transaction(function () use ($warranty, $request, &$newOrder) {
                $lockedWarranty = Warranty::whereKey($warranty->id)->lockForUpdate()->firstOrFail();
                $lockedStatus = $lockedWarranty->status instanceof WarrantyStatus ? $lockedWarranty->status->value : (string) $lockedWarranty->status;
                if ($lockedStatus !== WarrantyStatus::ACTIVE->value || Carbon::parse($lockedWarranty->end_date)->startOfDay()->lt(today())) {
                    throw new \RuntimeException("Garansi {$lockedWarranty->warranty_code} sudah tidak aktif atau telah kedaluwarsa.");
                }

                $lockedWarranty->increment('claim_count');

                if ($lockedWarranty->service_order_id) {
                    $oldOrder = $lockedWarranty->serviceOrder()->withTrashed()->firstOrFail();
                    $customerId = $oldOrder->customer_id;
                    $deviceId = $oldOrder->device_id;
                    $equipments = $oldOrder->equipments;
                } else {
                    $posTx = $lockedWarranty->posTransaction()->with([
                        'customer' => fn ($q) => $q->withTrashed(),
                        'items.product' => fn ($q) => $q->withTrashed(),
                    ])->firstOrFail();

                    $customer = $posTx->customer ?? Customer::firstOrCreate(
                        ['phone' => '620000000000'],
                        ['name' => 'Pelanggan POS']
                    );
                    $posProduct = $posTx->items->first(fn ($i) => $i->product !== null)?->product;
                    $device = $customer->devices()->create([
                        'device_type' => 'Laptop',
                        'brand' => $posProduct?->brand,
                        'model' => $posProduct?->name ?? 'Unit Laptop POS',
                    ]);

                    $customerId = $customer->id;
                    $deviceId = $device->id;
                    $equipments = [];
                }

                $datePrefix = 'SRV-'.now()->format('Ymd').'-';
                $lastOrder = ServiceOrder::withTrashed()
                    ->where('order_number', 'like', $datePrefix.'%')
                    ->orderBy('order_number', 'desc')
                    ->lockForUpdate()
                    ->first();

                $nextSequence = $lastOrder ? (int) substr($lastOrder->order_number, -3) + 1 : 1;
                $orderNumber = $datePrefix.str_pad((string) $nextSequence, 3, '0', STR_PAD_LEFT);

                $newOrder = ServiceOrder::create([
                    'order_number' => $orderNumber,
                    'customer_id' => $customerId,
                    'device_id' => $deviceId,
                    'complaint' => 'KLAIM GARANSI ('.$lockedWarranty->warranty_code.'): '.$request->complaint,
                    'equipments' => $equipments,
                    'status' => ServiceStatus::WAITING_CHECKING,
                    'is_technician_on_site' => false,
                    'is_unit_left_at_store' => true,
                    'estimated_cost' => 0,
                    'down_payment' => 0,
                    'created_by' => auth()->id(),
                ]);
            });

            if ($newOrder) {
                ServiceOrderCreated::dispatch($newOrder, false);

                ActivityLogger::record(
                    'warranty',
                    'claim',
                    "Klaim garansi {$warranty->warranty_code} menerbitkan nota {$newOrder->order_number}",
                    $warranty,
                    [
                        'warranty_code' => $warranty->warranty_code,
                        'service_order_number' => $newOrder->order_number,
                    ],
                );
            }

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => 'Klaim garansi berhasil diproses. Nota servis baru (Rp 0) telah diterbitkan.',
            ]);

            return redirect()->route('services.index');
        } catch (\Exception $e) {
            Log::error('Gagal memproses klaim garansi: '.$e->getMessage());

            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Terjadi kesalahan sistem saat memproses klaim garansi.',
            ]);

            return back();
        }
    }

    /**
     * Memproses Refund Garansi penuh/sebagian langsung dari Modul Garansi (Skenario A).
     * Mencatat Kas Keluar (TransactionCategory::REFUND) tertaut ke nota asal dan otomatis
     * menutup (VOID) kartu garansi agar tidak dapat diklaim ulang.
     */
    public function refund(Request $request, Warranty $warranty): RedirectResponse
    {
        $validated = $request->validate([
            'refund_amount' => ['required', 'numeric', 'min:1'],
            'payment_method' => ['required', 'string', 'in:cash,transfer,qris'],
            'notes' => ['required', 'string', 'max:1000'],
        ], [
            'refund_amount.required' => 'Nominal pengembalian dana wajib diisi.',
            'refund_amount.min' => 'Nominal refund harus lebih dari Rp 0.',
            'notes.required' => 'Alasan refund garansi wajib diisi.',
        ]);

        $refundAmount = (float) $validated['refund_amount'];

        try {
            $errorMsg = null;

            DB::transaction(function () use ($warranty, $validated, $refundAmount, &$errorMsg) {
                $lockedWarranty = Warranty::whereKey($warranty->id)->lockForUpdate()->firstOrFail();
                $rawStatus = $lockedWarranty->status instanceof WarrantyStatus ? $lockedWarranty->status->value : (string) $lockedWarranty->status;
                $isExpired = Carbon::parse($lockedWarranty->end_date)->startOfDay()->lt(today());

                if ($rawStatus !== WarrantyStatus::ACTIVE->value || $isExpired) {
                    $errorMsg = "Refund ditolak! Garansi {$lockedWarranty->warranty_code} sudah tidak aktif atau telah kedaluwarsa.";

                    return;
                }

                $lockedWarranty->loadMissing([
                    'serviceOrder' => fn ($q) => $q->withTrashed(),
                    'serviceOrder.transactions',
                    'posTransaction',
                ]);

                $isPosWarranty = ! $lockedWarranty->service_order_id && (bool) $lockedWarranty->pos_transaction_id;
                $maxRefundable = ServiceOrderService::getRefundableAmountForWarranty($lockedWarranty);

                if ($maxRefundable <= 0) {
                    $errorMsg = 'Transaksi asal tidak memiliki sisa pembayaran yang dapat di-refund.';

                    return;
                }

                if ($refundAmount > $maxRefundable) {
                    $errorMsg = 'Nominal refund melebihi total pembayaran transaksi asal (Maks: Rp '.number_format($maxRefundable, 0, ',', '.').').';

                    return;
                }

                $refNumber = $isPosWarranty
                    ? ($lockedWarranty->posTransaction?->invoice_number ?? '-')
                    : ($lockedWarranty->serviceOrder?->order_number ?? '-');

                // 1. Catat Kas Keluar di Buku Kas (Cash-Basis pada tanggal refund)
                Transaction::create([
                    'service_order_id' => $lockedWarranty->service_order_id,
                    'pos_transaction_id' => $lockedWarranty->pos_transaction_id,
                    'user_id' => auth()->id(),
                    'type' => TransactionType::EXPENSE,
                    'category' => TransactionCategory::REFUND,
                    'amount' => $refundAmount,
                    'payment_method' => $validated['payment_method'],
                    'notes' => "Refund Garansi ({$lockedWarranty->warranty_code} / {$refNumber}): ".trim($validated['notes']),
                    'transaction_date' => now(),
                ]);

                // 2. Tutup permanen kartu garansi (VOID) agar tidak bisa diklaim dua kali
                $lockedWarranty->update([
                    'status' => WarrantyStatus::VOID,
                    'claim_count' => (int) $lockedWarranty->claim_count + 1,
                    'notes' => 'REFUND GARANSI Rp '.number_format($refundAmount, 0, ',', '.').' — '.trim($validated['notes']),
                ]);
            });

            if ($errorMsg !== null) {
                Inertia::flash('toast', [
                    'type' => 'error',
                    'message' => $errorMsg,
                ]);

                return back();
            }

            ActivityLogger::record(
                'warranty',
                'refund',
                "Refund garansi {$warranty->warranty_code} sebesar Rp ".number_format($refundAmount, 0, ',', '.'),
                $warranty,
                [
                    'warranty_code' => $warranty->warranty_code,
                    'refund_amount' => $refundAmount,
                    'payment_method' => $validated['payment_method'],
                    'notes' => trim($validated['notes']),
                ],
                'warning',
            );

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Refund Garansi {$warranty->warranty_code} sebesar Rp ".number_format($refundAmount, 0, ',', '.').' berhasil dicatat di Buku Kas & garansi ditutup.',
            ]);
        } catch (\Exception $e) {
            Log::error('Gagal memproses refund garansi: '.$e->getMessage());
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Terjadi kesalahan saat memproses refund garansi.',
            ]);
        }

        return back();
    }
}
