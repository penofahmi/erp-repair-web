<?php

namespace App\Services;

use App\Enums\ServiceStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Events\ServiceOrderBroadcast;
use App\Events\ServiceOrderCreated;
use App\Jobs\SendFinalReceiptPdf;
use App\Jobs\SendWaNotification;
use App\Models\Customer;
use App\Models\Device;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\StoreSetting;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warranty;
use Barryvdh\DomPDF\Facade\Pdf;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\ModelNotFoundException;
use Illuminate\Support\Facades\DB;

/**
 * Single Source of Truth untuk seluruh logika bisnis Layanan Servis (Web & Mobile API).
 * Mengacu pada SOP Alur Bisnis Servis (`docs/SOP_ALUR_SERVIS.md`):
 * - Two-Step Financial Gate (Operasional Fast-Track vs Gerbang Kasir TAKEN/RETURNED)
 * - Cash-Basis Accounting (kas akhir hanya dicatat saat serah terima TAKEN/RETURNED)
 * - Proteksi Metode Bayar DP (DP lama tidak pernah ditimpa metode pelunasan)
 * - Auto-Refund Kelebihan Bayar DP saat TAKEN
 * - Integritas Stok Sparepart (termasuk pemulihan stok saat hapus nota)
 */
class ServiceOrderService
{
    /**
     * Ekstrak kartu garansi asal dari keluhan tiket berformat "KLAIM GARANSI (GAR-...)".
     */
    public static function extractWarrantyFromComplaint(?string $complaint): ?Warranty
    {
        if (! $complaint || ! str_starts_with($complaint, 'KLAIM GARANSI')) {
            return null;
        }

        if (! preg_match('/\((GAR-[A-Z0-9-]+)\)/i', $complaint, $matches)) {
            return null;
        }

        return Warranty::with([
            'serviceOrder' => fn ($q) => $q->withTrashed(),
            'serviceOrder.transactions',
        ])->where('warranty_code', strtoupper($matches[1]))->first();
    }

    /**
     * Menghitung batas maksimal nominal yang dapat di-refund dari nota servis asal kartu garansi
     * (Total pemasukan DP + Pelunasan dikurangi refund yang pernah keluar sebelumnya).
     */
    public static function getRefundableAmountForWarranty(Warranty $warranty): float
    {
        if ($warranty->status === WarrantyStatus::VOID) {
            return 0.0;
        }

        if (! $warranty->service_order_id && $warranty->pos_transaction_id) {
            $posTx = $warranty->relationLoaded('posTransaction')
                ? $warranty->posTransaction
                : $warranty->posTransaction()->first();

            if (! $posTx) {
                return 0.0;
            }

            $paidTotal = (float) ($posTx->final_amount ?? 0);
            $alreadyRefunded = (float) Transaction::where('pos_transaction_id', $posTx->id)
                ->where('type', TransactionType::EXPENSE)
                ->where('category', TransactionCategory::REFUND)
                ->sum('amount');

            return max(0.0, $paidTotal - $alreadyRefunded);
        }

        $originOrder = $warranty->relationLoaded('serviceOrder')
            ? $warranty->serviceOrder
            : $warranty->serviceOrder()->withTrashed()->with('transactions')->first();

        if (! $originOrder) {
            return 0.0;
        }

        $transactions = $originOrder->relationLoaded('transactions')
            ? $originOrder->transactions
            : $originOrder->transactions()->get();

        $paidTotal = (float) $transactions
            ->where('type', TransactionType::INCOME)
            ->whereIn('category', [TransactionCategory::DP_SERVICE, TransactionCategory::FINAL_SERVICE])
            ->sum('amount');

        // Fallback jika nota lama hasil impor tidak memiliki riwayat transaksi di tabel transactions
        if ($paidTotal <= 0) {
            $paidTotal = (float) ($originOrder->final_cost ?? $originOrder->estimated_cost ?? 0);
        }

        $alreadyRefunded = (float) $transactions
            ->where('type', TransactionType::EXPENSE)
            ->where('category', TransactionCategory::REFUND)
            ->sum('amount');

        // Hitung juga refund garansi yang pernah dicatat pada tiket klaim terpisah (Skenario B)
        $claimTicketRefunds = (float) Transaction::where('type', TransactionType::EXPENSE)
            ->where('category', TransactionCategory::REFUND)
            ->where(function ($q) use ($originOrder) {
                $q->whereNull('service_order_id')
                    ->orWhere('service_order_id', '!=', $originOrder->id);
            })
            ->where('notes', 'like', "%{$warranty->warranty_code}%")
            ->sum('amount');

        return max(0.0, $paidTotal - $alreadyRefunded - $claimTicketRefunds);
    }

    /**
     * Normalisasi nomor telepon ke format 628...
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
     * Daftarkan pesanan servis baru secara atomik beserta dukungan backdate tanggal & pencatatan DP.
     */
    public function createOrder(array $data, User $actor): ServiceOrder
    {
        $serviceOrder = DB::transaction(function () use ($data, $actor) {
            $normalizedPhone = $this->normalizePhone($data['phone'] ?? '');

            // 1. Buat atau ambil pelanggan
            if (! empty($data['customer_id'])) {
                $customer = Customer::findOrFail($data['customer_id']);
            } else {
                $customer = Customer::firstOrCreate(
                    ['phone' => $normalizedPhone ?: ($data['phone'] ?? '')],
                    ['name' => $data['name'] ?? 'Tanpa Nama']
                );
            }

            // 2. Buat atau ambil perangkat
            if (! empty($data['device_id'])) {
                $device = Device::findOrFail($data['device_id']);
            } else {
                $device = $customer->devices()->create([
                    'device_type' => $data['device_type'] ?? 'Laptop',
                    'brand' => $data['brand'] ?? null,
                    'model' => $data['model'] ?? null,
                ]);
            }

            // 3. Tanggal masuk servis (mendukung backdate servisan lama)
            $entryDate = ! empty($data['service_date'])
                ? Carbon::parse($data['service_date'])
                : now();

            // 4. Generate Nomor Nota Unik sesuai tanggal masuk (SRV-YYYYMMDD-XXX)
            $datePrefix = 'SRV-'.$entryDate->format('Ymd').'-';
            $lastOrder = ServiceOrder::withTrashed()
                ->where('order_number', 'like', $datePrefix.'%')
                ->orderBy('order_number', 'desc')
                ->lockForUpdate()
                ->first();

            $nextSequence = $lastOrder ? (int) substr($lastOrder->order_number, -3) + 1 : 1;
            $orderNumber = $datePrefix.str_pad((string) $nextSequence, 3, '0', STR_PAD_LEFT);

            $isTechnicianOnSite = (bool) ($data['is_technician_on_site'] ?? false);
            $status = $isTechnicianOnSite ? ServiceStatus::APPROVED : ServiceStatus::WAITING_CHECKING;

            $estimatedCost = $isTechnicianOnSite ? (float) ($data['estimated_cost'] ?? 0) : 0;
            $downPayment = $isTechnicianOnSite ? (float) ($data['down_payment'] ?? 0) : 0;
            $isUnitLeftAtStore = array_key_exists('is_unit_left_at_store', $data)
                ? (bool) $data['is_unit_left_at_store']
                : true;

            $order = ServiceOrder::create([
                'order_number' => $orderNumber,
                'customer_id' => $customer->id,
                'device_id' => $device->id,
                'complaint' => $data['complaint'],
                'equipments' => $data['equipments'] ?? [],
                'status' => $status,
                'is_technician_on_site' => $isTechnicianOnSite,
                'is_unit_left_at_store' => $isUnitLeftAtStore,
                'estimated_cost' => $estimatedCost,
                'down_payment' => $downPayment,
                'created_by' => $actor->id,
            ]);

            // Terapkan tanggal masuk kustom (backdate) jika diisi
            if (! empty($data['service_date'])) {
                $order->created_at = $entryDate;
                $order->updated_at = $entryDate;
                $order->save();
            }

            if ($downPayment > 0) {
                Transaction::create([
                    'service_order_id' => $order->id,
                    'user_id' => $actor->id,
                    'type' => TransactionType::INCOME,
                    'category' => TransactionCategory::DP_SERVICE,
                    'amount' => $downPayment,
                    'payment_method' => $data['payment_method'] ?? 'cash',
                    'notes' => 'Uang Muka (DP) Servis Nota: '.$order->order_number,
                    'transaction_date' => $entryDate,
                ]);
            }

            return $order;
        });

        $sendWa = array_key_exists('send_wa', $data) ? (bool) $data['send_wa'] : true;
        $appBaseUrl = rtrim((string) config('app.url'), '/');

        ServiceOrderCreated::dispatch($serviceOrder, $sendWa, $appBaseUrl);
        event(new ServiceOrderBroadcast($serviceOrder, 'created'));

        return $serviceOrder->fresh([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'spareParts' => fn ($q) => $q->withTrashed(),
            'transactions',
            'warranty',
        ]);
    }

    /**
     * Perbarui status, biaya, data lengkap, pembukuan kas cash-basis idempoten, garansi, & notifikasi WA.
     */
    public function updateOrder(ServiceOrder $serviceOrder, array $validated, User $actor): ServiceOrder
    {
        $oldStatus = $serviceOrder->status->value;
        $newStatus = $validated['status'];

        $postCommitAction = null;

        DB::transaction(function () use ($validated, $serviceOrder, $actor, $oldStatus, $newStatus, &$postCommitAction) {
            $isFullUpdate = ! empty($validated['is_full_update']) && $actor->can('services.edit_full');

            // A. Update Penuh Data Master (Khusus Admin / Pegawai)
            if ($isFullUpdate) {
                $normalizedPhone = $this->normalizePhone($validated['phone'] ?? '');
                $serviceOrder->customer()->withTrashed()->first()?->update([
                    'name' => $validated['name'],
                    'phone' => $normalizedPhone ?: $validated['phone'],
                ]);

                $serviceOrder->device()->withTrashed()->first()?->update([
                    'device_type' => $validated['device_type'] ?? 'Laptop',
                    'brand' => $validated['brand'] ?? null,
                    'model' => $validated['model'] ?? null,
                ]);

                $updateData = [
                    'complaint' => $validated['complaint'],
                    'equipments' => $validated['equipments'] ?? [],
                ];

                if (array_key_exists('is_unit_left_at_store', $validated)) {
                    $updateData['is_unit_left_at_store'] = (bool) $validated['is_unit_left_at_store'];
                }

                // Koreksi tanggal masuk servis (backdate) + sinkron tanggal transaksi DP
                if (! empty($validated['service_date'])) {
                    $newEntryDate = Carbon::parse($validated['service_date']);
                    $serviceOrder->created_at = $newEntryDate;

                    $dpTx = $serviceOrder->transactions()
                        ->where('category', TransactionCategory::DP_SERVICE)
                        ->first();
                    if ($dpTx) {
                        $dpTx->update(['transaction_date' => $newEntryDate]);
                    }
                }
            } else {
                $updateData = [];
            }

            // B. Update Operasional (Teknisi, Petugas Serah Terima, Status, Biaya)
            if (array_key_exists('technician_id', $validated)) {
                $updateData['technician_id'] = $validated['technician_id'] ?: null;
            } elseif (
                in_array($newStatus, [ServiceStatus::IN_PROGRESS->value, ServiceStatus::COMPLETED->value], true)
                && is_null($serviceOrder->technician_id)
                && ($actor->hasRole('teknisi') || ($actor->can('services.process') && ! $actor->can('sales.pos')))
            ) {
                // Otomatis catat teknisi hanya jika yang menekan memang akun teknisi
                $updateData['technician_id'] = $actor->id;
            }

            if (in_array($newStatus, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true)) {
                if (is_null($serviceOrder->handed_over_by)) {
                    $updateData['handed_over_by'] = $actor->id;
                }
                $updateData['is_unit_left_at_store'] = false;
            } elseif (in_array($oldStatus, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true)) {
                $updateData['handed_over_by'] = null;
                $updateData['is_unit_left_at_store'] = true;
            }

            $updateData['status'] = $newStatus;

            foreach (['estimated_cost', 'final_cost', 'down_payment', 'technician_notes'] as $field) {
                if (array_key_exists($field, $validated)) {
                    $updateData[$field] = $validated[$field];
                }
            }

            // Auto-fallback final_cost dari estimated_cost saat masuk COMPLETED jika belum diisi
            if (
                $newStatus === ServiceStatus::COMPLETED->value
                && (! array_key_exists('final_cost', $validated) || is_null($validated['final_cost']))
                && is_null($serviceOrder->final_cost)
                && ! is_null($serviceOrder->estimated_cost)
            ) {
                $updateData['final_cost'] = $serviceOrder->estimated_cost;
            }

            // Saat mulai dikerjakan atau ditandai selesai, unit pasti berada di toko
            if (in_array($newStatus, [ServiceStatus::IN_PROGRESS->value, ServiceStatus::COMPLETED->value], true)) {
                $updateData['is_unit_left_at_store'] = true;
            }

            $serviceOrder->update($updateData);

            // C. Sinkronisasi Kas Cash-Basis (Idempoten & Reversible)
            $isCancelFlow = in_array($newStatus, [ServiceStatus::CANCELLED->value, ServiceStatus::RETURNED->value], true);
            $finalCost = $isCancelFlow
                ? (float) ($validated['final_cost'] ?? $serviceOrder->final_cost ?? 0)
                : (float) ($validated['final_cost'] ?? $serviceOrder->final_cost ?? $serviceOrder->estimated_cost ?? 0);
            $downPayment = (float) ($validated['down_payment'] ?? $serviceOrder->down_payment ?? 0);
            $hasRefundInput = array_key_exists('refund_amount', $validated);
            $refundAmount = $hasRefundInput ? (float) ($validated['refund_amount'] ?? 0) : null;
            $paymentMethod = ! empty($validated['payment_method']) ? (string) $validated['payment_method'] : null;

            $this->syncServiceFinancials(
                $serviceOrder,
                $finalCost,
                $downPayment,
                $refundAmount,
                $paymentMethod,
                $oldStatus,
                $newStatus,
                $actor->id
            );

            $sendWa = array_key_exists('send_wa', $validated) ? (bool) $validated['send_wa'] : true;
            $isWarrantyClaim = str_starts_with($serviceOrder->complaint ?? '', 'KLAIM GARANSI');

            // D. Otomatisasi Garansi & Jadwalkan Struk/WA setelah transaksi DB commit
            if (! in_array($oldStatus, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true)
                && in_array($newStatus, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true)
            ) {
                if ($newStatus === ServiceStatus::RETURNED->value) {
                    $waMessage = WaGateway::getHandoverMessage($serviceOrder, 'returned');
                } else {
                    $warrantyDays = $isWarrantyClaim ? 0 : (int) ($validated['warranty_days'] ?? 0);
                    $warrantyCode = $this->upsertWarranty($serviceOrder, $warrantyDays);
                    $waMessage = WaGateway::getHandoverMessage(
                        $serviceOrder,
                        'taken',
                        $isWarrantyClaim,
                        $warrantyDays,
                        $warrantyCode
                    );
                }

                $postCommitAction = [
                    'type' => 'final_receipt',
                    'message' => $waMessage,
                    'send_wa' => $sendWa,
                ];
            } elseif (
                $isFullUpdate
                && $newStatus === ServiceStatus::TAKEN->value
                && $oldStatus === ServiceStatus::TAKEN->value
                && array_key_exists('warranty_days', $validated)
                && ! $isWarrantyClaim
            ) {
                // Koreksi durasi garansi dari halaman Detail Servis pada nota yang sudah TAKEN
                $warrantyDays = (int) ($validated['warranty_days'] ?? 0);
                if ($warrantyDays > 0) {
                    $this->upsertWarranty($serviceOrder, $warrantyDays);
                } elseif ($serviceOrder->warranty && $serviceOrder->warranty->status !== WarrantyStatus::VOID) {
                    $serviceOrder->warranty()->delete();
                }
            } elseif ($sendWa && $newStatus !== $oldStatus) {
                if ($newStatus === ServiceStatus::WAITING_APPROVAL->value) {
                    $postCommitAction = ['type' => 'wa_offer'];
                } elseif ($newStatus === ServiceStatus::COMPLETED->value) {
                    $postCommitAction = ['type' => 'wa_update'];
                }
            }
        });

        // Dispatch Broadcast & Queue Jobs SETELAH transaksi database commit agar worker selalu membaca data terbaru
        event(new ServiceOrderBroadcast($serviceOrder, 'updated'));

        if ($postCommitAction) {
            $appBaseUrl = rtrim((string) config('app.url'), '/');

            if ($postCommitAction['type'] === 'final_receipt') {
                SendFinalReceiptPdf::dispatch(
                    $serviceOrder,
                    $postCommitAction['message'],
                    $postCommitAction['send_wa'],
                    $appBaseUrl
                );
            } elseif ($postCommitAction['type'] === 'wa_offer') {
                SendWaNotification::dispatch($serviceOrder, 'offer');
            } elseif ($postCommitAction['type'] === 'wa_update') {
                SendWaNotification::dispatch($serviceOrder, 'update');
            }
        }

        return $serviceOrder->fresh([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'createdBy:id,name',
            'technician:id,name',
            'handedOverBy:id,name',
            'spareParts' => fn ($q) => $q->withTrashed(),
            'transactions',
            'warranty',
        ]);
    }

    /**
     * Terbitkan atau perbarui kartu garansi untuk nota servis.
     */
    protected function upsertWarranty(ServiceOrder $serviceOrder, int $warrantyDays): ?string
    {
        if ($warrantyDays <= 0) {
            return null;
        }

        if ($serviceOrder->warranty) {
            $existingStatus = $serviceOrder->warranty->status instanceof WarrantyStatus
                ? $serviceOrder->warranty->status->value
                : (string) $serviceOrder->warranty->status;

            // Jangan aktifkan kembali garansi yang sudah di-VOID (misalnya akibat Refund Garansi)
            if ($existingStatus === WarrantyStatus::VOID->value) {
                return $serviceOrder->warranty->warranty_code;
            }

            $startDate = $serviceOrder->warranty->start_date ?? now();
            $serviceOrder->warranty()->update([
                'start_date' => $startDate,
                'end_date' => Carbon::parse($startDate)->addDays($warrantyDays),
                'status' => 'active',
            ]);

            return $serviceOrder->warranty->warranty_code;
        }

        $prefix = 'GAR-'.now()->format('Ymd').'-';
        $lastWarranty = Warranty::where('warranty_code', 'like', $prefix.'%')
            ->orderBy('warranty_code', 'desc')
            ->lockForUpdate()
            ->first();

        $nextSeq = $lastWarranty ? (int) substr($lastWarranty->warranty_code, -3) + 1 : 1;
        $warrantyCode = $prefix.str_pad((string) $nextSeq, 3, '0', STR_PAD_LEFT);

        $serviceOrder->warranty()->create([
            'warranty_code' => $warrantyCode,
            'start_date' => now(),
            'end_date' => now()->addDays($warrantyDays),
            'status' => 'active',
        ]);

        return $warrantyCode;
    }

    /**
     * Sinkronisasi pembukuan kas masuk/keluar & garansi berbasis Cash-Basis, idempoten & reversible.
     *
     * Aturan SOP Kas:
     * 1. Transaksi DP awal menjaga metode bayar aslinya (tidak pernah ditimpa metode pelunasan).
     * 2. Status CANCELLED belum mencatat arus kas akhir (unit belum diambil pelanggan).
     * 3. Status TAKEN mencatat pelunasan (jika final > DP) ATAU auto-refund kelebihan DP (jika DP > final).
     * 4. Status RETURNED mencatat kas keluar Refund DP dan/atau kas masuk Biaya Pengecekan.
     * 5. Status rollback ke aktif membersihkan transaksi akhir & garansi, namun DP awal tetap terjaga.
     */
    public function syncServiceFinancials(
        ServiceOrder $serviceOrder,
        float $finalCost,
        float $downPayment,
        ?float $refundAmount,
        ?string $paymentMethod,
        string $oldStatus,
        string $newStatus,
        int $userId
    ): void {
        $effectivePaymentMethod = $paymentMethod ?? 'cash';

        // 1. SINKRONISASI UANG MUKA (DP) — Jaga metode bayar asli transaksi DP
        $dpTransaction = $serviceOrder->transactions()
            ->where('category', TransactionCategory::DP_SERVICE)
            ->first();

        if ($downPayment > 0) {
            if ($dpTransaction) {
                // Hanya perbarui nominal jika berubah; JANGAN menimpa payment_method DP
                // dengan metode bayar pelunasan/refund di hari pengambilan.
                if ((float) $dpTransaction->amount !== $downPayment) {
                    $dpTransaction->update(['amount' => $downPayment]);
                }
            } else {
                Transaction::create([
                    'service_order_id' => $serviceOrder->id,
                    'user_id' => $userId,
                    'type' => TransactionType::INCOME,
                    'category' => TransactionCategory::DP_SERVICE,
                    'amount' => $downPayment,
                    'payment_method' => $effectivePaymentMethod,
                    'notes' => 'Uang Muka (DP) Servis Nota: '.$serviceOrder->order_number,
                    'transaction_date' => $serviceOrder->created_at ?? now(),
                ]);
            }
        } elseif ($dpTransaction) {
            $dpTransaction->delete();
        }

        // 2. GERBANG KASIR SUKSES: STATUS SUDAH DIAMBIL (TAKEN)
        if ($newStatus === ServiceStatus::TAKEN->value) {
            $remaining = max(0, $finalCost - $downPayment);
            $overpayment = max(0, $downPayment - $finalCost);

            // 2A. Pelunasan Servis (Kas Masuk) jika Biaya Akhir > DP
            $finalTransaction = $serviceOrder->transactions()
                ->where('category', TransactionCategory::FINAL_SERVICE)
                ->first();

            if ($remaining > 0) {
                if ($finalTransaction) {
                    $finalTransaction->update([
                        'amount' => $remaining,
                        'payment_method' => $paymentMethod ?? $finalTransaction->payment_method ?? 'cash',
                        'notes' => 'Pelunasan Servis Nota: '.$serviceOrder->order_number,
                    ]);
                } else {
                    Transaction::create([
                        'service_order_id' => $serviceOrder->id,
                        'user_id' => $userId,
                        'type' => TransactionType::INCOME,
                        'category' => TransactionCategory::FINAL_SERVICE,
                        'amount' => $remaining,
                        'payment_method' => $effectivePaymentMethod,
                        'notes' => 'Pelunasan Servis Nota: '.$serviceOrder->order_number,
                        'transaction_date' => now(),
                    ]);
                }
            } elseif ($finalTransaction) {
                $finalTransaction->delete();
            }

            // 2B. Auto-Refund Kelebihan Bayar DP (Kas Keluar) jika DP > Biaya Akhir
            // Hanya sentuh transaksi refund kelebihan DP — JANGAN hapus transaksi Refund Garansi terpisah
            $refundTransaction = $serviceOrder->transactions()
                ->where('category', TransactionCategory::REFUND)
                ->where('notes', 'like', 'Pengembalian Kelebihan Bayar DP%')
                ->first();

            if ($overpayment > 0) {
                if ($refundTransaction) {
                    $refundTransaction->update([
                        'amount' => $overpayment,
                        'payment_method' => $paymentMethod ?? $refundTransaction->payment_method ?? 'cash',
                        'notes' => 'Pengembalian Kelebihan Bayar DP Servis Nota: '.$serviceOrder->order_number,
                    ]);
                } else {
                    Transaction::create([
                        'service_order_id' => $serviceOrder->id,
                        'user_id' => $userId,
                        'type' => TransactionType::EXPENSE,
                        'category' => TransactionCategory::REFUND,
                        'amount' => $overpayment,
                        'payment_method' => $effectivePaymentMethod,
                        'notes' => 'Pengembalian Kelebihan Bayar DP Servis Nota: '.$serviceOrder->order_number,
                        'transaction_date' => now(),
                    ]);
                }
            } elseif ($refundTransaction) {
                $refundTransaction->delete();
            }

            // Bersihkan biaya pengecekan jika sebelumnya pernah batal
            $serviceOrder->transactions()
                ->where('category', TransactionCategory::CHECKING_FEE)
                ->delete();

            // 3. GERBANG KASIR BATAL: STATUS DIKEMBALIKAN KE PELANGGAN (RETURNED)
            // Catatan SOP Cash-Basis: Status CANCELLED (unit masih di toko) TIDAK mencatat kas akhir.
        } elseif ($newStatus === ServiceStatus::RETURNED->value) {
            $linkedWarranty = self::extractWarrantyFromComplaint($serviceOrder->complaint);

            // 3A. Pengembalian Dana DP atau Refund Garansi (Kas Keluar)
            $refundTransaction = $serviceOrder->transactions()
                ->where('category', TransactionCategory::REFUND)
                ->first();

            $effectiveRefundAmount = $refundAmount ?? ($refundTransaction ? (float) $refundTransaction->amount : 0.0);

            if ($effectiveRefundAmount > 0) {
                $refundNote = $linkedWarranty
                    ? "Refund Garansi ({$linkedWarranty->warranty_code} / Tiket {$serviceOrder->order_number})"
                    : 'Pengembalian Dana (Refund) DP Batal Servis Nota: '.$serviceOrder->order_number;

                if ($refundTransaction) {
                    $refundTransaction->update([
                        'amount' => $effectiveRefundAmount,
                        'payment_method' => $paymentMethod ?? $refundTransaction->payment_method ?? 'cash',
                        'notes' => $refundNote,
                    ]);
                } else {
                    Transaction::create([
                        'service_order_id' => $serviceOrder->id,
                        'user_id' => $userId,
                        'type' => TransactionType::EXPENSE,
                        'category' => TransactionCategory::REFUND,
                        'amount' => $effectiveRefundAmount,
                        'payment_method' => $effectivePaymentMethod,
                        'notes' => $refundNote,
                        'transaction_date' => now(),
                    ]);
                }

                // Jika ini adalah refund dari tiket KLAIM GARANSI, tutup (VOID) kartu garansi asalnya
                if ($linkedWarranty) {
                    $linkedWarranty->update([
                        'status' => WarrantyStatus::VOID,
                        'notes' => 'REFUND GARANSI Rp '.number_format($effectiveRefundAmount, 0, ',', '.')." via tiket klaim {$serviceOrder->order_number}",
                    ]);
                }
            } elseif ($refundTransaction && $refundAmount !== null) {
                $refundTransaction->delete();
            }

            // 3B. Biaya Pengecekan / Pembatalan (Kas Masuk Tambahan jika Biaya Cek > DP)
            $netCheckingFee = max(0, $finalCost - $downPayment);

            $checkingTransaction = $serviceOrder->transactions()
                ->where('category', TransactionCategory::CHECKING_FEE)
                ->first();

            if ($netCheckingFee > 0) {
                if ($checkingTransaction) {
                    $checkingTransaction->update([
                        'amount' => $netCheckingFee,
                        'payment_method' => $paymentMethod ?? $checkingTransaction->payment_method ?? 'cash',
                        'notes' => 'Biaya Pengecekan / Pembatalan Servis Nota: '.$serviceOrder->order_number,
                    ]);
                } else {
                    Transaction::create([
                        'service_order_id' => $serviceOrder->id,
                        'user_id' => $userId,
                        'type' => TransactionType::INCOME,
                        'category' => TransactionCategory::CHECKING_FEE,
                        'amount' => $netCheckingFee,
                        'payment_method' => $effectivePaymentMethod,
                        'notes' => 'Biaya Pengecekan / Pembatalan Servis Nota: '.$serviceOrder->order_number,
                        'transaction_date' => now(),
                    ]);
                }
            } elseif ($checkingTransaction) {
                $checkingTransaction->delete();
            }

            $serviceOrder->transactions()
                ->where('category', TransactionCategory::FINAL_SERVICE)
                ->delete();

            // 4. STATUS BELUM SERAH TERIMA (TERMASUK CANCELLED & ROLLBACK DARI TAKEN/RETURNED)
        } else {
            $serviceOrder->transactions()
                ->whereIn('category', [
                    TransactionCategory::FINAL_SERVICE,
                    TransactionCategory::CHECKING_FEE,
                    TransactionCategory::REFUND,
                ])
                ->where(function ($q) {
                    $q->where('category', '!=', TransactionCategory::REFUND)
                        ->orWhereNull('notes')
                        ->orWhere('notes', 'not like', 'Refund Garansi%');
                })
                ->delete();

            if (in_array($oldStatus, [ServiceStatus::TAKEN->value, ServiceStatus::RETURNED->value], true)) {
                $serviceOrder->warranty()
                    ->where('status', '!=', WarrantyStatus::VOID->value)
                    ->delete();

                // Jika ini rollback dari RETURNED pada tiket KLAIM GARANSI yang sebelumnya me-VOID garansi asal,
                // aktifkan kembali kartu garansi asal jika masa berlakunya masih berjalan.
                if ($oldStatus === ServiceStatus::RETURNED->value) {
                    $linkedWarranty = self::extractWarrantyFromComplaint($serviceOrder->complaint);
                    if (
                        $linkedWarranty
                        && str_contains((string) $linkedWarranty->notes, "via tiket klaim {$serviceOrder->order_number}")
                    ) {
                        $stillValid = $linkedWarranty->end_date && ! Carbon::parse($linkedWarranty->end_date)->startOfDay()->lt(today());
                        $linkedWarranty->update([
                            'status' => $stillValid ? WarrantyStatus::ACTIVE : WarrantyStatus::EXPIRED,
                            'notes' => null,
                        ]);
                    }
                }
            }
        }
    }

    /**
     * Pasang sparepart ke nota servis & potong stok gudang secara atomik.
     */
    public function attachSparepart(ServiceOrder $serviceOrder, int $sparePartId, int $quantity): array
    {
        $freshSparePart = DB::transaction(function () use ($serviceOrder, $sparePartId, $quantity) {
            $sparePart = SparePart::whereKey($sparePartId)->lockForUpdate()->firstOrFail();
            $status = $sparePart->is_always_indent ? 'indenting' : 'installed';

            $serviceOrder->spareParts()->attach($sparePart->id, [
                'quantity' => $quantity,
                'price' => $sparePart->selling_price,
                'status' => $status,
            ]);

            if (! $sparePart->is_always_indent) {
                $sparePart->decrement('stock', $quantity);
            }

            return $sparePart->fresh();
        });

        // Peringatan minus HANYA jika stok aktual setelah dipotong benar-benar < 0 (bukan 0)
        $isMinusWarning = ! $freshSparePart->is_always_indent && $freshSparePart->stock < 0;

        return [
            'spare_part' => $freshSparePart,
            'is_stock_minus_warning' => $isMinusWarning,
        ];
    }

    /**
     * Lepas sparepart dari nota servis & kembalikan stok gudang secara atomik.
     */
    public function detachSparepart(ServiceOrder $serviceOrder, int $pivotId): SparePart
    {
        return DB::transaction(function () use ($serviceOrder, $pivotId) {
            $pivotRow = DB::table('service_order_sparepart')
                ->where('id', $pivotId)
                ->where('service_order_id', $serviceOrder->id)
                ->lockForUpdate()
                ->first();

            if (! $pivotRow) {
                throw (new ModelNotFoundException)->setModel(SparePart::class);
            }

            $quantity = (int) $pivotRow->quantity;
            $wasDeducted = $pivotRow->status !== 'indenting';

            $lockedPart = SparePart::withTrashed()->whereKey($pivotRow->spare_part_id)->lockForUpdate()->firstOrFail();
            $deleted = DB::table('service_order_sparepart')
                ->where('id', $pivotId)
                ->where('service_order_id', $serviceOrder->id)
                ->delete();

            if ($deleted > 0 && $wasDeducted && $quantity > 0) {
                $lockedPart->increment('stock', $quantity);
            }

            return $lockedPart->fresh();
        });
    }

    /**
     * Hapus nota servis secara aman: pulihkan stok sparepart terpasang, bersihkan kas & garansi.
     */
    public function deleteOrder(ServiceOrder $serviceOrder): void
    {
        DB::transaction(function () use ($serviceOrder) {
            // Kembalikan stok seluruh sparepart non-inden yang terpasang sebelum menghapus nota
            $serviceOrder->load(['spareParts' => fn ($q) => $q->withTrashed()]);
            foreach ($serviceOrder->spareParts as $sp) {
                if ($sp->pivot->status !== 'indenting' && (int) $sp->pivot->quantity > 0) {
                    SparePart::withTrashed()->whereKey($sp->id)->lockForUpdate()->first()?->increment('stock', (int) $sp->pivot->quantity);
                }
            }
            $serviceOrder->spareParts()->detach();

            $serviceOrder->transactions()->delete();
            $serviceOrder->warranty()->delete();
            $serviceOrder->delete();
        });
    }

    /**
     * Membangun dokumen PDF Nota Servis 80mm dengan tinggi kertas dinamis & relasi lengkap.
     */
    public static function buildReceiptPdf(ServiceOrder $serviceOrder): \Barryvdh\DomPDF\PDF
    {
        $serviceOrder->load([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
            'createdBy:id,name',
            'technician:id,name',
            'handedOverBy:id,name',
            'spareParts' => fn ($q) => $q->withTrashed(),
            'warranty',
            'transactions',
        ]);

        $store = StoreSetting::first();

        $height = 500;
        $height += $serviceOrder->spareParts->count() * 28;

        if (! empty($serviceOrder->equipments) && is_array($serviceOrder->equipments)) {
            $height += 24;
        }
        if (! empty($serviceOrder->complaint)) {
            $height += (int) ceil(strlen($serviceOrder->complaint) / 28) * 12;
        }
        if (! empty($serviceOrder->technician_notes)) {
            $height += 36 + (int) ceil(strlen($serviceOrder->technician_notes) / 30) * 12;
        }
        if ($serviceOrder->warranty && $serviceOrder->status === ServiceStatus::TAKEN) {
            $height += 60;
        }

        $height = max(560, min(1400, $height));

        return Pdf::loadView('pdf.service_receipt', [
            'order' => $serviceOrder,
            'serviceOrder' => $serviceOrder,
            'store' => $store,
        ])->setPaper([0, 0, 226.77, $height], 'portrait');
    }
}
