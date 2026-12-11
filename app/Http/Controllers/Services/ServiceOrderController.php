<?php

namespace App\Http\Controllers\Services;

use App\Enums\ServiceStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Events\ServiceOrderBroadcast;
use App\Exports\ServiceOrderExport;
use App\Http\Controllers\Controller;
use App\Http\Requests\StoreServiceOrderRequest;
use App\Http\Requests\UpdateServiceOrderRequest;
use App\Imports\ServiceOrderImport;
use App\Models\Customer;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\User;
use App\Services\ServiceOrderService;
use App\Services\WaGateway;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Log;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Maatwebsite\Excel\Facades\Excel;

/**
 * [THESIS: SERVICE MANAGEMENT INFORMATION SYSTEM]
 * Controller utama untuk mengelola transisi status perbaikan perangkat lunak dan keras.
 * Modul ini mendigitalisasi beban administratif dan mengeliminasi redudansi data.
 * Memiliki integrasi langsung dengan Event Broadcasting dan WhatsApp Gateway
 * untuk mentransmisikan notifikasi tanda terima secara otomatis.
 */
class ServiceOrderController extends Controller
{
    public function __construct(
        private readonly ServiceOrderService $serviceOrderService
    ) {}

    /**
     * Menampilkan daftar pesanan servis (Data Table Front Office).
     */
    public function index(Request $request): Response
    {
        $filters = $request->only(['search', 'status', 'date', 'type', 'technician_id', 'per_page']);
        $perPage = $this->resolvePerPageParam($request);
        $limit = $this->resolvePerPage($request);

        $query = ServiceOrder::query()->with([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'technician:id,name',
            'spareParts' => fn ($q) => $q->withTrashed(),
            'transactions',
        ]);

        // OPTIMASI: Menggunakan Local Scope `scopeSearch` dari Model ServiceOrder!
        if (! empty($filters['search'])) {
            $query->search($filters['search']);
        }

        if (! empty($filters['date']) && $filters['date'] !== 'all') {
            match ($filters['date']) {
                'today' => $query->whereDate('created_at', today()),
                'this_week' => $query->whereBetween('created_at', [now()->startOfWeek(), now()->endOfWeek()]),
                'this_month' => $query->whereMonth('created_at', now()->month)->whereYear('created_at', now()->year),
                'overdue' => $query->whereIn('status', [
                    ServiceStatus::WAITING_CHECKING->value,
                    ServiceStatus::WAITING_APPROVAL->value,
                    ServiceStatus::APPROVED->value,
                    ServiceStatus::IN_PROGRESS->value,
                ])->where('created_at', '<', now()->subDays(3)),
                default => null,
            };
        }

        if (! empty($filters['type']) && $filters['type'] !== 'all') {
            $typeFilter = strtolower((string) $filters['type']);
            $query->whereHas('device', fn ($q) => $q->withTrashed()->whereRaw('LOWER(device_type) LIKE ?', ["%{$typeFilter}%"]));
        }

        if (! empty($filters['technician_id']) && $filters['technician_id'] !== 'all') {
            if ($filters['technician_id'] === 'unassigned') {
                $query->whereNull('technician_id');
            } else {
                $query->where('technician_id', (int) $filters['technician_id']);
            }
        }

        if (! empty($filters['status']) && $filters['status'] !== 'all') {
            if ($filters['status'] === 'cancelled_all') {
                $query->whereIn('status', [
                    ServiceStatus::CANCELLED->value,
                    ServiceStatus::RETURNED->value,
                ]);
            } else {
                $query->where('status', $filters['status']);
            }
        }

        $services = $query->latest('created_at')->latest('id')->paginate($limit)->withQueryString();

        $services->through(function (ServiceOrder $service) {
            $isCancelFlow = in_array($service->status, [ServiceStatus::CANCELLED, ServiceStatus::RETURNED], true);
            $baseCost = $isCancelFlow
                ? (float) ($service->final_cost ?? 0)
                : (float) ($service->final_cost ?? $service->estimated_cost ?? 0);
            $downPayment = (float) ($service->down_payment ?? 0);

            $isTaken = $service->status === ServiceStatus::TAKEN;
            $isReturned = $service->status === ServiceStatus::RETURNED;
            $isPaid = $isTaken || (! $isCancelFlow && $baseCost > 0 && $downPayment >= $baseCost);

            // Jika sudah diambil (TAKEN) atau dikembalikan batal (RETURNED), tidak ada lagi sisa tagihan
            $remaining = ($isTaken || $isReturned) ? 0 : max(0, $baseCost - $downPayment);

            $refundTransaction = $service->transactions->firstWhere('category', TransactionCategory::REFUND);
            $refundAmount = $refundTransaction ? (float) $refundTransaction->amount : 0;
            $createdAt = Carbon::parse($service->created_at);
            $daysInStore = (int) $createdAt->startOfDay()->diffInDays(today());

            $linkedWarranty = ServiceOrderService::extractWarrantyFromComplaint($service->complaint);
            $warrantyRefundInfo = $linkedWarranty ? [
                'warranty_code' => $linkedWarranty->warranty_code,
                'original_order_number' => $linkedWarranty->serviceOrder?->order_number ?? '-',
                'max_refundable' => ServiceOrderService::getRefundableAmountForWarranty($linkedWarranty),
            ] : null;

            return [
                'id' => $service->id,
                'order_number' => $service->order_number,
                'customer_name' => $service->customer?->name ?? 'N/A',
                'customer_phone' => $service->customer?->phone ?? '-',
                'device_name' => trim(($service->device?->brand ?? '').' '.($service->device?->model ?? '')) ?: '-',
                'device_type' => $service->device?->device_type ?? null,
                'technician_id' => $service->technician_id,
                'technician_name' => $service->technician?->name ?? null,
                'complaint' => $service->complaint,
                'status' => $service->status->value,
                'status_label' => $service->status->label(),
                'estimated_cost' => $service->estimated_cost,
                'final_cost' => $service->final_cost,
                'down_payment' => $service->down_payment,
                'refund_amount' => $refundAmount,
                'warranty_refund_info' => $warrantyRefundInfo,
                'technician_notes' => $service->technician_notes,
                'is_unit_left_at_store' => $service->is_unit_left_at_store,
                'created_at' => $createdAt->locale('id')->translatedFormat('d M Y, H:i'),
                'days_in_store' => $daysInStore,
                'spare_parts' => $service->spareParts->map(fn ($sp) => [
                    'id' => $sp->id,
                    'pivot_id' => $sp->pivot->id,
                    'name' => $sp->name,
                    'price' => $sp->pivot->price,
                    'quantity' => $sp->pivot->quantity,
                    'subtotal' => $sp->pivot->price * $sp->pivot->quantity,
                ]),
                'financials' => [
                    'estimated' => $service->estimated_cost,
                    'final' => $service->final_cost,
                    'dp' => $service->down_payment,
                    'remaining' => $remaining,
                    'refund' => $refundAmount,
                    'is_paid' => $isPaid,
                ],
            ];
        });

        // Ringkasan KPI & Counter Tab Status
        $statusCounts = ServiceOrder::selectRaw('status, COUNT(*) as total')
            ->groupBy('status')
            ->pluck('total', 'status');

        $summary = [
            'total_count' => (int) $statusCounts->sum(),
            'at_store_count' => ServiceOrder::whereNotIn('status', [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value])
                ->where('is_unit_left_at_store', true)
                ->count(),
            'overdue_count' => ServiceOrder::whereIn('status', [
                ServiceStatus::WAITING_CHECKING->value,
                ServiceStatus::WAITING_APPROVAL->value,
                ServiceStatus::APPROVED->value,
                ServiceStatus::IN_PROGRESS->value,
            ])->where('created_at', '<', now()->subDays(3))->count(),
            'counts' => [
                'all' => (int) $statusCounts->sum(),
                'waiting_checking' => (int) ($statusCounts[ServiceStatus::WAITING_CHECKING->value] ?? 0),
                'waiting_approval' => (int) ($statusCounts[ServiceStatus::WAITING_APPROVAL->value] ?? 0),
                'approved' => (int) ($statusCounts[ServiceStatus::APPROVED->value] ?? 0),
                'in_progress' => (int) ($statusCounts[ServiceStatus::IN_PROGRESS->value] ?? 0),
                'completed' => (int) ($statusCounts[ServiceStatus::COMPLETED->value] ?? 0),
                'taken' => (int) ($statusCounts[ServiceStatus::TAKEN->value] ?? 0),
                'cancelled' => (int) ($statusCounts[ServiceStatus::CANCELLED->value] ?? 0),
                'returned' => (int) ($statusCounts[ServiceStatus::RETURNED->value] ?? 0),
            ],
        ];

        $technicians = $this->getAssignableTechnicians();

        return Inertia::render('services/index', [
            'serviceOrders' => $services,
            'summary' => $summary,
            'technicians' => $technicians,
            'filters' => [
                'search' => $filters['search'] ?? '',
                'status' => $filters['status'] ?? 'all',
                'date' => $filters['date'] ?? 'all',
                'type' => $filters['type'] ?? 'all',
                'technician_id' => $filters['technician_id'] ?? 'all',
                'per_page' => $perPage,
            ],
        ]);
    }

    /**
     * Download Excel template or export existing data.
     */
    public function exportExcel(Request $request)
    {
        if ($request->query('template')) {
            // Provide a quick empty template structure
            return response()->streamDownload(function () {
                $file = fopen('php://output', 'w');
                fputcsv($file, [
                    'Customer Name', 'Customer Phone', 'Device Brand', 'Device Model',
                    'Complaint', 'Status', 'Estimated Cost', 'Down Payment',
                    'Final Cost', 'Technician Notes', 'Created At',
                ]);
                fputcsv($file, [
                    'Budi Santoso', '081234567890', 'Asus', 'ROG Zephyrus',
                    'Mati total kena air', 'completed', '1500000', '500000',
                    '1500000', 'Ganti motherboard', '2023-12-01 14:00:00',
                ]);
                fclose($file);
            }, 'Template_Import_Servisan.csv');
        }

        return Excel::download(new ServiceOrderExport, 'Data_Servisan.xlsx');
    }

    /**
     * Handle the Excel file import.
     */
    public function importExcel(Request $request): RedirectResponse
    {
        $request->validate([
            'file' => 'required|mimes:xlsx,xls,csv|max:10240',
        ]);

        try {
            Excel::import(new ServiceOrderImport, $request->file('file'));

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => 'Data dari Excel berhasil diimpor!',
            ]);
        } catch (\Exception $e) {
            Log::error('Excel Import Error: '.$e->getMessage());

            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Gagal mengimpor data. Pastikan format file sesuai template. ('.$e->getMessage().')',
            ]);
        }

        return back();
    }

    /**
     * Menyimpan data servis baru, pelanggan, dan memicu notifikasi (via ServiceOrderService).
     */
    public function store(StoreServiceOrderRequest $request): RedirectResponse
    {
        try {
            $data = $request->validated();
            $data['send_wa'] = $request->has('send_wa') ? $request->boolean('send_wa') : true;

            $this->serviceOrderService->createOrder($data, auth()->user());

            Inertia::flash('toast', [
                'type' => 'success',
                'message' => $data['send_wa']
                    ? 'Servisan baru berhasil didaftarkan. Pesan & nota PDF sedang dikirim ke WhatsApp pelanggan.'
                    : 'Servisan baru berhasil didaftarkan (tanpa kirim WhatsApp).',
            ]);

            return redirect()->route('services.index');
        } catch (\Exception $e) {
            Log::error('ServiceOrder Store Error: '.$e->getMessage());

            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Gagal mendaftarkan servis. Silakan coba lagi.',
            ]);

            return back()->withInput();
        }
    }

    /**
     * Menampilkan detail spesifik dari pesanan servis.
     */
    public function show(ServiceOrder $serviceOrder): Response
    {
        $serviceOrder->load([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'createdBy:id,name',
            'technician:id,name',
            'handedOverBy:id,name',
            'warranty',
            'spareParts' => fn ($q) => $q->withTrashed(),
            'transactions' => fn ($q) => $q->orderBy('transaction_date', 'desc'),
        ]);

        // Hitung data finansial & garansi aktual dari relasi transaksi/garansi agar form edit akurat
        $refundTx = $serviceOrder->transactions->firstWhere('category', TransactionCategory::REFUND);
        $paymentTx = $serviceOrder->transactions->firstWhere('category', TransactionCategory::FINAL_SERVICE)
            ?? $serviceOrder->transactions->firstWhere('category', TransactionCategory::DP_SERVICE)
            ?? $refundTx;

        $warrantyDays = 0;
        if ($serviceOrder->warranty && $serviceOrder->warranty->start_date && $serviceOrder->warranty->end_date) {
            $warrantyDays = max(
                0,
                (int) $serviceOrder->warranty->start_date->diffInDays($serviceOrder->warranty->end_date)
            );
        }

        $serviceData = array_merge($serviceOrder->toArray(), [
            'status' => $serviceOrder->status instanceof ServiceStatus ? $serviceOrder->status->value : (string) $serviceOrder->status,
            'status_label' => $serviceOrder->status instanceof ServiceStatus ? $serviceOrder->status->label() : (string) $serviceOrder->status,
            'created_at_formatted' => $serviceOrder->created_at?->translatedFormat('d M Y, H:i') ?? '-',
            'created_by_name' => $serviceOrder->createdBy?->name ?? '-',
            'technician_name' => $serviceOrder->technician?->name ?? null,
            'handed_over_by_name' => $serviceOrder->handedOverBy?->name ?? null,
            'refund_amount' => $refundTx ? (float) $refundTx->amount : 0,
            'payment_method' => $paymentTx?->payment_method ?? 'cash',
            'warranty_days' => $warrantyDays,
            'spare_parts' => $serviceOrder->spareParts->map(fn ($sp) => [
                'id' => $sp->id,
                'pivot_id' => $sp->pivot->id,
                'name' => $sp->name,
                'sku' => $sp->sku,
                'quantity' => (int) $sp->pivot->quantity,
                'price' => (float) $sp->pivot->price,
            ])->values(),
            'transactions' => $serviceOrder->transactions->map(fn ($tx) => [
                'id' => $tx->id,
                'type' => $tx->type instanceof TransactionType ? $tx->type->value : (string) $tx->type,
                'category' => $tx->category instanceof TransactionCategory ? $tx->category->value : (string) $tx->category,
                'category_label' => $tx->category instanceof TransactionCategory ? $tx->category->label() : (string) $tx->category,
                'amount' => (float) $tx->amount,
                'payment_method' => $tx->payment_method ?? 'cash',
                'notes' => $tx->notes,
                'transaction_date' => $tx->transaction_date?->translatedFormat('d M Y, H:i') ?? '-',
            ])->values(),
            'warranty' => $serviceOrder->warranty ? [
                'id' => $serviceOrder->warranty->id,
                'warranty_code' => $serviceOrder->warranty->warranty_code,
                'status' => $serviceOrder->warranty->status instanceof \BackedEnum
                    ? $serviceOrder->warranty->status->value
                    : (string) $serviceOrder->warranty->status,
                'start_date' => $serviceOrder->warranty->start_date?->translatedFormat('d M Y'),
                'end_date' => $serviceOrder->warranty->end_date?->translatedFormat('d M Y'),
                'is_expired' => $serviceOrder->warranty->end_date
                    ? $serviceOrder->warranty->end_date->copy()->startOfDay()->lt(today())
                    : false,
                'claim_count' => (int) ($serviceOrder->warranty->claim_count ?? 0),
                'void_reason' => $serviceOrder->warranty->notes,
            ] : null,
        ]);

        $technicians = $this->getAssignableTechnicians();

        return Inertia::render('services/show', [
            'serviceOrder' => $serviceData,
            'technicians' => $technicians,
        ]);
    }

    /**
     * Memperbarui status, biaya, atau data penuh servis (via ServiceOrderService).
     */
    public function update(UpdateServiceOrderRequest $request, ServiceOrder $serviceOrder): RedirectResponse
    {
        $validated = $request->validated();
        $validated['send_wa'] = $request->has('send_wa') ? $request->boolean('send_wa') : true;

        $this->serviceOrderService->updateOrder($serviceOrder, $validated, auth()->user());

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Data nota '.$serviceOrder->order_number.' berhasil diperbarui.',
        ]);

        return back();
    }

    /**
     * Menghapus pesanan servis (khusus Administrator + pulihkan stok sparepart).
     */
    public function destroy(ServiceOrder $serviceOrder): RedirectResponse
    {
        if (! auth()->user()->can('services.delete')) {
            Inertia::flash('toast', ['type' => 'error', 'message' => 'Anda tidak memiliki izin untuk menghapus data servisan.']);

            return back();
        }

        // Mencegah penghapusan jika servis masih aktif diproses atau sudah selesai diambil
        $blockedStatuses = [
            ServiceStatus::IN_PROGRESS->value,
            ServiceStatus::COMPLETED->value,
            ServiceStatus::TAKEN->value,
            ServiceStatus::RETURNED->value,
        ];

        if (in_array($serviceOrder->status->value, $blockedStatuses)) {
            Inertia::flash('toast', ['type' => 'error', 'message' => 'Servisan yang sedang diproses atau sudah selesai tidak dapat dihapus.']);

            return back();
        }

        $orderNumber = $serviceOrder->order_number;

        // Pulihkan stok sparepart terpasang, bersihkan kas & garansi, lalu soft-delete
        $this->serviceOrderService->deleteOrder($serviceOrder);

        event(new ServiceOrderBroadcast($serviceOrder, 'deleted'));

        Inertia::flash('toast', ['type' => 'info', 'message' => "Servisan {$orderNumber} telah dihapus."]);

        return redirect()->route('services.index');
    }

    /**
     * API: Mencari pelanggan berdasarkan nomor telepon (Autofill form Front Office).
     */
    public function searchCustomer(Request $request): JsonResponse
    {
        $rawPhone = (string) $request->query('phone', '');
        $digits = preg_replace('/[^0-9]/', '', $rawPhone) ?? '';
        if (strlen($digits) < 4) {
            return response()->json([]);
        }

        $variants = array_unique(array_filter([
            $digits,
            str_starts_with($digits, '62') ? '0'.substr($digits, 2) : null,
            str_starts_with($digits, '0') ? '62'.substr($digits, 1) : null,
            str_starts_with($digits, '8') ? '62'.$digits : null,
            str_starts_with($digits, '8') ? '0'.$digits : null,
        ]));

        $customers = Customer::with('devices')
            ->where(function ($query) use ($variants) {
                foreach ($variants as $variant) {
                    $query->orWhere('phone', 'like', "%{$variant}%");
                }
            })
            ->limit(5)
            ->get();

        return response()->json($customers);
    }

    /**
     * Memicu pengiriman pesan WhatsApp ke pelanggan (Cerdas Sesuai Status).
     */
    public function triggerWhatsappOffer(Request $request, ServiceOrder $serviceOrder): RedirectResponse
    {
        $status = $serviceOrder->status->value;

        // ==========================================
        // KONDISI 1: AWAL SERVIS (KIRIM PENAWARAN HARGA)
        // ==========================================
        if (in_array($status, [ServiceStatus::WAITING_CHECKING->value, ServiceStatus::WAITING_APPROVAL->value])) {

            $isWarranty = str_starts_with($serviceOrder->complaint ?? '', 'KLAIM GARANSI');
            if ($serviceOrder->estimated_cost <= 0 && ! $isWarranty) {
                Inertia::flash('toast', ['type' => 'error', 'message' => 'Gagal: Estimasi biaya harus diisi terlebih dahulu sebelum mengirim penawaran. (Kecuali klaim garansi)']);

                return back();
            }

            $isSent = WaGateway::sendOffer($serviceOrder);

            if ($isSent) {
                // HANYA ubah status jika sebelumnya masih "Menunggu Pengecekan"
                if ($status === ServiceStatus::WAITING_CHECKING->value) {
                    $serviceOrder->update(['status' => ServiceStatus::WAITING_APPROVAL->value]);
                }
                Inertia::flash('toast', ['type' => 'success', 'message' => 'Penawaran WA terkirim! Sistem AI kini siaga menunggu balasan pelanggan.']);
            } else {
                Inertia::flash('toast', ['type' => 'error', 'message' => 'GAGAL MENGIRIM WA! Pastikan server API Baileys Anda menyala.']);
            }

            return back();
        }

        // ==========================================
        // KONDISI 2: PROSES / SELESAI / BATAL (KIRIM UPDATE STATUS)
        // ==========================================
        $isSent = WaGateway::sendStatusUpdate($serviceOrder);

        if ($isSent) {
            Inertia::flash('toast', ['type' => 'success', 'message' => 'Pesan update status berhasil dikirim ke WhatsApp pelanggan!']);
        } else {
            Inertia::flash('toast', ['type' => 'error', 'message' => 'GAGAL MENGIRIM WA! Pastikan server API Baileys Anda menyala.']);
        }

        return back();
    }

    /**
     * Cetak PDF Nota Servis secara langsung (Stream).
     */
    public function printTicketPDF(ServiceOrder $serviceOrder): \Illuminate\Http\Response
    {
        $pdf = ServiceOrderService::buildReceiptPdf($serviceOrder);

        return $pdf->stream("nota-{$serviceOrder->order_number}.pdf");
    }

    /**
     * KANBAN BOARD: Menampilkan papan operasi teknisi secara real-time.
     */
    public function kanban(): Response
    {
        $services = ServiceOrder::with([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'technician:id,name',
            'spareParts' => fn ($q) => $q->withTrashed(),
            'transactions',
        ])
            ->whereNotIn('status', [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value])
            ->orderBy('updated_at', 'desc')
            ->get()
            ->map(function (ServiceOrder $service) {
                $isCancelFlow = $service->status === ServiceStatus::CANCELLED;
                $baseCost = $isCancelFlow
                    ? (float) ($service->final_cost ?? 0)
                    : (float) ($service->final_cost ?? $service->estimated_cost ?? 0);
                $downPayment = (float) ($service->down_payment ?? 0);
                $remaining = max(0, $baseCost - $downPayment);
                $refundTransaction = $service->transactions->firstWhere('category', TransactionCategory::REFUND);
                $refundAmount = $refundTransaction ? (float) $refundTransaction->amount : 0;
                $createdAt = Carbon::parse($service->created_at);
                $daysInStore = (int) $createdAt->startOfDay()->diffInDays(today());

                $linkedWarranty = ServiceOrderService::extractWarrantyFromComplaint($service->complaint);
                $warrantyRefundInfo = $linkedWarranty ? [
                    'warranty_code' => $linkedWarranty->warranty_code,
                    'original_order_number' => $linkedWarranty->serviceOrder?->order_number ?? '-',
                    'max_refundable' => ServiceOrderService::getRefundableAmountForWarranty($linkedWarranty),
                ] : null;

                return [
                    'id' => $service->id,
                    'order_number' => $service->order_number,
                    'customer_name' => $service->customer?->name ?? 'N/A',
                    'customer_phone' => $service->customer?->phone ?? '-',
                    'device_name' => trim(($service->device?->brand ?? '').' '.($service->device?->model ?? '')) ?: '-',
                    'device_type' => $service->device?->device_type ?? null,
                    'technician_id' => $service->technician_id,
                    'technician_name' => $service->technician?->name ?? null,
                    'complaint' => $service->complaint,
                    'status' => $service->status->value,
                    'status_label' => $service->status->label(),
                    'estimated_cost' => $service->estimated_cost,
                    'final_cost' => $service->final_cost,
                    'down_payment' => $service->down_payment,
                    'refund_amount' => $refundAmount,
                    'warranty_refund_info' => $warrantyRefundInfo,
                    'spare_parts' => $service->spareParts->map(fn ($sp) => [
                        'id' => $sp->id,
                        'pivot_id' => $sp->pivot->id,
                        'name' => $sp->name,
                        'price' => $sp->pivot->price,
                        'quantity' => $sp->pivot->quantity,
                        'subtotal' => $sp->pivot->price * $sp->pivot->quantity,
                    ]),
                    'financials' => [
                        'estimated' => $service->estimated_cost,
                        'final' => $service->final_cost,
                        'dp' => $service->down_payment,
                        'remaining' => $remaining,
                        'refund' => $refundAmount,
                    ],
                    'technician_notes' => $service->technician_notes,
                    'is_unit_left_at_store' => $service->is_unit_left_at_store,
                    'created_at' => $createdAt->locale('id')->diffForHumans(),
                    'created_at_formatted' => $createdAt->locale('id')->translatedFormat('d M Y, H:i'),
                    'days_in_store' => $daysInStore,
                ];
            });

        $technicians = $this->getAssignableTechnicians();

        return Inertia::render('services/kanban', [
            'services' => $services,
            'technicians' => $technicians,
        ]);
    }

    /**
     * Memasukkan sparepart dari katalog ke dalam nota servis (via ServiceOrderService).
     */
    public function attachSparepart(Request $request, ServiceOrder $serviceOrder): RedirectResponse
    {
        if (in_array($serviceOrder->status->value, [
            ServiceStatus::TAKEN->value,
            ServiceStatus::RETURNED->value,
            ServiceStatus::CANCELLED->value,
        ], true)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Tidak dapat memasang sparepart pada servisan yang sudah diambil, dikembalikan, atau dibatalkan.',
            ]);

            return back();
        }

        $request->validate([
            'spare_part_id' => ['required', Rule::exists('spare_parts', 'id')->whereNull('deleted_at')],
            'quantity' => ['required', 'integer', 'min:1'],
        ]);

        $result = $this->serviceOrderService->attachSparepart(
            $serviceOrder,
            (int) $request->spare_part_id,
            (int) $request->quantity
        );

        /** @var SparePart $sparePart */
        $sparePart = $result['spare_part'];

        if ($result['is_stock_minus_warning']) {
            Inertia::flash('toast', [
                'type' => 'warning',
                'message' => "Berhasil ditambahkan, TAPI stok {$sparePart->name} sekarang MINUS ({$sparePart->stock}). Harap lapor Admin untuk merapikan stok.",
            ]);
        } else {
            Inertia::flash('toast', [
                'type' => 'success',
                'message' => "Berhasil menambahkan {$sparePart->name} ke dalam nota servis.",
            ]);
        }

        return back();
    }

    /**
     * Menghapus sparepart dari nota servis dan mengembalikan stok (via ServiceOrderService).
     */
    public function detachSparepart(Request $request, ServiceOrder $serviceOrder, $pivotId): RedirectResponse
    {
        if (in_array($serviceOrder->status->value, [
            ServiceStatus::TAKEN->value,
            ServiceStatus::RETURNED->value,
        ], true)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Tidak dapat melepas sparepart pada servisan yang sudah diserahterimakan.',
            ]);

            return back();
        }

        $sparePart = $this->serviceOrderService->detachSparepart($serviceOrder, (int) $pivotId);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Berhasil menghapus {$sparePart->name} dari nota servis & stok dikembalikan.",
        ]);

        return back();
    }

    /**
     * Daftar staf aktif yang berhak menangani/ditugaskan pada servisan
     * (mendukung role bawaan maupun role kustom yang memiliki izin `services.process`).
     *
     * @return Collection<int, User>
     */
    protected function getAssignableTechnicians()
    {
        return User::where('is_active', true)
            ->where(function ($q) {
                $q->whereHas('roles', fn ($qr) => $qr->whereIn('name', ['administrator', 'teknisi']))
                    ->orWhereHas('roles.permissions', fn ($qp) => $qp->where('name', 'services.process'))
                    ->orWhereHas('permissions', fn ($qp) => $qp->where('name', 'services.process'));
            })
            ->orderBy('name')
            ->get(['id', 'name']);
    }
}
