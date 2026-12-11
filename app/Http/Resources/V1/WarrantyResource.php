<?php

namespace App\Http\Resources\V1;

use App\Enums\WarrantyStatus;
use Carbon\Carbon;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class WarrantyResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $rawStatus = $this->status instanceof WarrantyStatus ? $this->status->value : (string) $this->status;
        $isExpired = $rawStatus === WarrantyStatus::ACTIVE->value
            && $this->end_date
            && Carbon::parse($this->end_date)->startOfDay()->lt(today());
        $currentStatus = $isExpired ? WarrantyStatus::EXPIRED->value : $rawStatus;

        $isPosWarranty = ! $this->service_order_id && (bool) $this->pos_transaction_id;
        $posProduct = $isPosWarranty
            ? $this->posTransaction?->items?->first(fn ($i) => $i->product !== null)?->product
            : null;

        return [
            'id' => $this->id,
            'warranty_code' => $this->warranty_code,
            'service_order_id' => $this->service_order_id,
            'pos_transaction_id' => $this->pos_transaction_id,
            'order_number' => $isPosWarranty
                ? ($this->posTransaction?->invoice_number ?? '-')
                : ($this->serviceOrder?->order_number ?? '-'),
            'customer_name' => $isPosWarranty
                ? ($this->posTransaction?->customer?->name ?? 'Pelanggan POS')
                : ($this->serviceOrder?->customer?->name ?? 'N/A'),
            'customer_phone' => $isPosWarranty
                ? ($this->posTransaction?->customer?->phone ?? '-')
                : ($this->serviceOrder?->customer?->phone ?? '-'),
            'device_name' => $isPosWarranty
                ? ($posProduct?->name ?? 'Unit Laptop POS')
                : trim(($this->serviceOrder?->device?->brand ?? '').' '.($this->serviceOrder?->device?->model ?? '')),
            'start_date' => $this->start_date?->toDateString(),
            'end_date' => $this->end_date?->toDateString(),
            'start_date_formatted' => $this->start_date?->format('d M Y'),
            'end_date_formatted' => $this->end_date?->format('d M Y'),
            'status' => $currentStatus,
            'claim_count' => (int) $this->claim_count,
            'notes' => $this->notes,
        ];
    }
}
