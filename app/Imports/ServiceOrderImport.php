<?php

namespace App\Imports;

use App\Enums\ServiceStatus;
use App\Models\Customer;
use App\Models\Device;
use App\Models\ServiceOrder;
use Carbon\Carbon;
use Illuminate\Database\Eloquent\Model;
use Maatwebsite\Excel\Concerns\ToModel;
use Maatwebsite\Excel\Concerns\WithHeadingRow;

class ServiceOrderImport implements ToModel, WithHeadingRow
{
    public function model(array $row): Model|array|null
    {
        // Pastikan baris tidak kosong
        if (empty($row['customer_name']) && empty($row['customer_phone'])) {
            return null;
        }

        // 1. Buat atau cari Pelanggan berdasarkan nomor HP ternormalisasi (62...)
        $rawPhone = preg_replace('/[^0-9]/', '', (string) ($row['customer_phone'] ?? '')) ?? '';
        if ($rawPhone === '') {
            $phone = '00000000000';
        } elseif (str_starts_with($rawPhone, '0')) {
            $phone = '62'.substr($rawPhone, 1);
        } elseif (str_starts_with($rawPhone, '8')) {
            $phone = '62'.$rawPhone;
        } else {
            $phone = $rawPhone;
        }

        $customer = Customer::firstOrCreate(
            ['phone' => $phone],
            ['name' => trim((string) ($row['customer_name'] ?? '')) ?: 'Tanpa Nama']
        );

        // 2. Buat atau cari Perangkat milik Pelanggan ini
        $brand = trim((string) ($row['device_brand'] ?? '')) ?: 'Unknown';
        $model = trim((string) ($row['device_model'] ?? '')) ?: 'Unknown';
        $device = Device::firstOrCreate([
            'customer_id' => $customer->id,
            'brand' => $brand,
            'model' => $model,
        ], [
            'device_type' => 'Laptop', // Default type
        ]);

        // 3. Nomor Order (Gunakan dari Excel jika ada & belum terpakai, jika tidak generate baru)
        $providedOrder = trim((string) ($row['order_number'] ?? ''));
        if ($providedOrder !== '' && ! ServiceOrder::withTrashed()->where('order_number', $providedOrder)->exists()) {
            $orderNumber = $providedOrder;
        } else {
            $datePrefix = 'SRV-'.now()->format('Ymd').'-';
            $lastOrder = ServiceOrder::withTrashed()
                ->where('order_number', 'like', $datePrefix.'%')
                ->orderBy('order_number', 'desc')
                ->first();
            $nextSequence = $lastOrder ? ((int) substr($lastOrder->order_number, -3)) + 1 : 1;
            $orderNumber = $datePrefix.str_pad((string) $nextSequence, 3, '0', STR_PAD_LEFT);
        }

        // Coba parsing tanggal buat atau gunakan now()
        $createdAt = now();
        if (! empty($row['created_at'])) {
            try {
                $createdAt = Carbon::parse($row['created_at']);
            } catch (\Exception $e) {
                $createdAt = now();
            }
        }

        // Parse status. Jika tidak valid, fallback ke COMPLETED (karena biasanya data lama sudah selesai)
        $statusValue = strtolower(trim((string) ($row['status'] ?? '')));
        $status = ServiceStatus::tryFrom($statusValue) ?? ServiceStatus::COMPLETED;

        $toNumeric = static fn ($val): float => is_numeric($val) ? max(0.0, (float) $val) : 0.0;

        // 4. Buat Service Order (set created_at/updated_at eksplisit karena tidak di-fillable)
        $order = new ServiceOrder([
            'order_number' => $orderNumber,
            'customer_id' => $customer->id,
            'device_id' => $device->id,
            'complaint' => $row['complaint'] ?? 'Migrasi Data Lama',
            'status' => $status,
            'is_technician_on_site' => true,
            'is_unit_left_at_store' => false,
            'estimated_cost' => $toNumeric($row['estimated_cost'] ?? 0),
            'down_payment' => $toNumeric($row['down_payment'] ?? 0),
            'final_cost' => $toNumeric($row['final_cost'] ?? 0),
            'technician_notes' => $row['technician_notes'] ?? null,
            'created_by' => auth()->id() ?? 1,
        ]);
        $order->created_at = $createdAt;
        $order->updated_at = $createdAt;

        return $order;
    }
}
