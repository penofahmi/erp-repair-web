<?php

namespace App\Exports;

use App\Models\ServiceOrder;
use Illuminate\Database\Eloquent\Builder;
use Maatwebsite\Excel\Concerns\FromQuery;
use Maatwebsite\Excel\Concerns\WithHeadings;
use Maatwebsite\Excel\Concerns\WithMapping;

class ServiceOrderExport implements FromQuery, WithHeadings, WithMapping
{
    public function query(): Builder
    {
        return ServiceOrder::query()->with([
            'customer' => fn ($q) => $q->withTrashed(),
            'device' => fn ($q) => $q->withTrashed(),
        ]);
    }

    public function headings(): array
    {
        return [
            'Order Number',
            'Customer Name',
            'Customer Phone',
            'Device Brand',
            'Device Model',
            'Complaint',
            'Status',
            'Estimated Cost',
            'Down Payment',
            'Final Cost',
            'Technician Notes',
            'Created At',
        ];
    }

    public function map($service): array
    {
        return [
            $service->order_number,
            $this->escapeFormula($service->customer?->name ?? 'Pelanggan Dihapus'),
            $this->escapeFormula($service->customer?->phone ?? '-'),
            $this->escapeFormula($service->device?->brand ?? '-'),
            $this->escapeFormula($service->device?->model ?? '-'),
            $this->escapeFormula($service->complaint ?? '-'),
            $service->status->value,
            $service->estimated_cost,
            $service->down_payment,
            $service->final_cost,
            $this->escapeFormula($service->technician_notes ?? ''),
            $service->created_at?->format('Y-m-d H:i:s') ?? '-',
        ];
    }

    protected function escapeFormula(string $value): string
    {
        if ($value !== '' && in_array($value[0], ['=', '+', '-', '@', "\t", "\r"], true)) {
            return "'".$value;
        }

        return $value;
    }
}
