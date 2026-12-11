<?php

namespace App\Http\Controllers\Api\V1;

use App\Enums\ServiceStatus;
use App\Enums\WarrantyStatus;
use App\Events\ServiceOrderCreated;
use App\Http\Controllers\Controller;
use App\Http\Resources\V1\ServiceOrderResource;
use App\Http\Resources\V1\WarrantyResource;
use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\Warranty;
use App\Traits\ApiResponse;
use Carbon\Carbon;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;

class WarrantyController extends Controller
{
    use ApiResponse;

    /**
     * Daftar garansi dengan filter status & pencarian.
     */
    public function index(Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->query('per_page', 15), 1), 100);
        $search = trim((string) $request->query('search', ''));
        $status = $request->query('status', 'all');
        $source = $request->query('source', 'all');

        $query = Warranty::with([
            'serviceOrder' => fn ($q) => $q->withTrashed(),
            'serviceOrder.customer' => fn ($q) => $q->withTrashed(),
            'serviceOrder.device' => fn ($q) => $q->withTrashed(),
            'posTransaction.customer' => fn ($q) => $q->withTrashed(),
            'posTransaction.items.product' => fn ($q) => $q->withTrashed(),
        ]);

        if ($source === 'service') {
            $query->whereNotNull('service_order_id');
        } elseif ($source === 'pos') {
            $query->whereNull('service_order_id')->whereNotNull('pos_transaction_id');
        }

        if ($search !== '') {
            $digits = preg_replace('/\D+/', '', $search) ?? '';
            $normalizedPhone = str_starts_with($digits, '0') ? '62'.substr($digits, 1) : $digits;

            $query->where(function ($q) use ($search, $normalizedPhone) {
                $q->where('warranty_code', 'like', "%{$search}%")
                    ->orWhereHas('serviceOrder', function ($qs) use ($search, $normalizedPhone) {
                        $qs->withTrashed()
                            ->where('order_number', 'like', "%{$search}%")
                            ->orWhereHas('device', function ($qd) use ($search) {
                                $qd->withTrashed()
                                    ->where('brand', 'like', "%{$search}%")
                                    ->orWhere('model', 'like', "%{$search}%")
                                    ->orWhere('serial_number', 'like', "%{$search}%");
                            })
                            ->orWhereHas('customer', function ($qc) use ($search, $normalizedPhone) {
                                $qc->withTrashed()
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('phone', 'like', "%{$search}%");
                                if ($normalizedPhone !== '' && $normalizedPhone !== $search) {
                                    $qc->orWhere('phone', 'like', "%{$normalizedPhone}%");
                                }
                            });
                    })
                    ->orWhereHas('posTransaction', function ($qp) use ($search, $normalizedPhone) {
                        $qp->where('invoice_number', 'like', "%{$search}%")
                            ->orWhereHas('items.product', function ($qprod) use ($search) {
                                $qprod->withTrashed()
                                    ->where('name', 'like', "%{$search}%")
                                    ->orWhere('brand', 'like', "%{$search}%");
                            })
                            ->orWhereHas('customer', function ($qc) use ($search, $normalizedPhone) {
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

        if (! empty($status) && $status !== 'all') {
            if ($status === 'expired') {
                $query->where(function ($q) {
                    $q->where('status', WarrantyStatus::EXPIRED->value)
                        ->orWhere(function ($q2) {
                            $q2->where('status', WarrantyStatus::ACTIVE->value)
                                ->whereDate('end_date', '<', today());
                        });
                });
            } elseif ($status === 'claimed') {
                $query->where('claim_count', '>', 0);
            } elseif ($status === 'expiring_soon') {
                $query->where('status', WarrantyStatus::ACTIVE->value)
                    ->whereDate('end_date', '>=', today())
                    ->whereDate('end_date', '<=', today()->addDays(7));
            } else {
                $query->where('status', $status);
                if ($status === WarrantyStatus::ACTIVE->value) {
                    $query->whereDate('end_date', '>=', today());
                }
            }
        }

        $warranties = $query->latest()->paginate($perPage);

        return $this->paginatedResponse(
            WarrantyResource::collection($warranties),
            'Daftar garansi berhasil dimuat.'
        );
    }

    /**
     * Perbarui status garansi (misal: hanguskan / void).
     */
    public function update(Request $request, Warranty $warranty): JsonResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'in:active,void'],
            'notes' => ['required', 'string', 'max:1000'],
        ]);

        $warranty->update($validated);
        $warranty->load([
            'serviceOrder' => fn ($q) => $q->withTrashed(),
            'serviceOrder.customer' => fn ($q) => $q->withTrashed(),
            'serviceOrder.device' => fn ($q) => $q->withTrashed(),
            'posTransaction.customer' => fn ($q) => $q->withTrashed(),
            'posTransaction.items.product' => fn ($q) => $q->withTrashed(),
        ]);

        return $this->successResponse(
            new WarrantyResource($warranty),
            'Status garansi '.$warranty->warranty_code.' berhasil diperbarui.'
        );
    }

    /**
     * Proses klaim garansi (membuat pesanan servis baru Rp 0).
     */
    public function claim(Request $request, Warranty $warranty): JsonResponse
    {
        $validated = $request->validate([
            'complaint' => ['required', 'string', 'max:1000'],
        ]);

        $rawStatus = $warranty->status instanceof WarrantyStatus ? $warranty->status->value : (string) $warranty->status;
        $isExpired = $warranty->end_date && Carbon::parse($warranty->end_date)->startOfDay()->lt(today());

        if ($rawStatus !== WarrantyStatus::ACTIVE->value || $isExpired) {
            return $this->errorResponse(
                'Garansi tidak aktif atau sudah kedaluwarsa.',
                422,
                null,
                'WARRANTY_NOT_ACTIVE'
            );
        }

        try {
            $newOrder = DB::transaction(function () use ($warranty, $validated, $request) {
                $lockedWarranty = Warranty::whereKey($warranty->id)->lockForUpdate()->firstOrFail();
                $lockedStatus = $lockedWarranty->status instanceof WarrantyStatus
                    ? $lockedWarranty->status->value
                    : (string) $lockedWarranty->status;
                if ($lockedStatus !== WarrantyStatus::ACTIVE->value || ($lockedWarranty->end_date && Carbon::parse($lockedWarranty->end_date)->startOfDay()->lt(today()))) {
                    throw new \RuntimeException('Garansi tidak aktif atau sudah kedaluwarsa.');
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

                return ServiceOrder::create([
                    'order_number' => $orderNumber,
                    'customer_id' => $customerId,
                    'device_id' => $deviceId,
                    'complaint' => 'KLAIM GARANSI ('.$lockedWarranty->warranty_code.'): '.$validated['complaint'],
                    'equipments' => $equipments,
                    'status' => ServiceStatus::WAITING_CHECKING,
                    'is_technician_on_site' => false,
                    'is_unit_left_at_store' => true,
                    'estimated_cost' => 0,
                    'down_payment' => 0,
                    'created_by' => $request->user()->id,
                ]);
            });

            ServiceOrderCreated::dispatch($newOrder, false);

            $newOrder->load([
                'customer' => fn ($q) => $q->withTrashed(),
                'device' => fn ($q) => $q->withTrashed(),
                'spareParts' => fn ($q) => $q->withTrashed(),
                'transactions',
            ]);

            return $this->successResponse(
                new ServiceOrderResource($newOrder),
                'Klaim garansi berhasil. Nota servisan baru telah diterbitkan.',
                201
            );
        } catch (\Exception $e) {
            Log::error('API Claim Warranty Error: '.$e->getMessage());

            return $this->errorResponse('Gagal memproses klaim garansi.', 500);
        }
    }
}
