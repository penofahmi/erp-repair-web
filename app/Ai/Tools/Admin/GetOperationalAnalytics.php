<?php

namespace App\Ai\Tools\Admin;

use App\Enums\ServiceStatus;
use App\Models\PosTransactionItem;
use App\Models\ServiceOrder;
use Carbon\Carbon;
use Carbon\CarbonInterface;
use Illuminate\Contracts\JsonSchema\JsonSchema;
use Illuminate\Database\Eloquent\Builder;
use Illuminate\Support\Collection;
use Illuminate\Support\Facades\DB;
use Laravel\Ai\Contracts\Tool;
use Laravel\Ai\Tools\Request;
use Stringable;

/**
 * Tool Read-Only Analitik Operasional & Tren Bisnis untuk AI Copilot Admin:
 * Hari/jam paling ramai servis, merk & keluhan terbanyak, kinerja teknisi,
 * pelanggan loyal, serta item POS/sparepart paling laris.
 */
class GetOperationalAnalytics implements Tool
{
    public function __construct(protected bool $canViewFinance = false) {}

    public function description(): Stringable|string
    {
        return 'Mengambil analitik tren & statistik operasional bengkel/toko dari database: hari & jam paling ramai servis ("busiest_days"), merk & keluhan terbanyak serta rasio selesai/batal ("top_issues"), kinerja/ranking teknisi ("technician_performance"), pelanggan loyal & produk/sparepart paling laris ("top_sales"), atau ringkasan tren keseluruhan ("overview").';
    }

    public function handle(Request $request): Stringable|string
    {
        $rawMetric = strtolower(trim((string) ($request['metric'] ?? 'overview')));
        $rawPeriod = strtolower(trim((string) ($request['period'] ?? 'all')));

        $metric = match (true) {
            in_array($rawMetric, ['busiest_days', 'busiest', 'ramai', 'hari', 'hari_ramai', 'jam_ramai', 'volume_harian'], true) => 'busiest_days',
            in_array($rawMetric, ['top_issues', 'issues', 'keluhan', 'kerusakan', 'merk', 'brand', 'sla'], true) => 'top_issues',
            in_array($rawMetric, ['technician_performance', 'technician', 'teknisi', 'kinerja', 'produktifitas'], true) => 'technician_performance',
            in_array($rawMetric, ['top_sales', 'sales', 'laris', 'terlaris', 'pelanggan', 'loyal', 'customer'], true) => 'top_sales',
            default => 'overview',
        };

        [$startDate, $periodLabel] = match (true) {
            in_array($rawPeriod, ['week', '7_days', 'minggu'], true) => [now()->copy()->subDays(6)->startOfDay(), '7 Hari Terakhir'],
            in_array($rawPeriod, ['month', 'bulan_ini', 'this_month'], true) => [now()->copy()->startOfMonth(), 'Bulan Ini ('.now()->translatedFormat('F Y').')'],
            in_array($rawPeriod, ['30_days', '30hari'], true) => [now()->copy()->subDays(29)->startOfDay(), '30 Hari Terakhir'],
            in_array($rawPeriod, ['90_days', '3_months'], true) => [now()->copy()->subDays(89)->startOfDay(), '90 Hari Terakhir'],
            in_array($rawPeriod, ['year', 'tahun_ini', 'this_year'], true) => [now()->copy()->startOfYear(), 'Tahun Ini ('.now()->format('Y').')'],
            default => [null, 'Seluruh Riwayat Database'],
        };

        $serviceQuery = ServiceOrder::query();
        if ($startDate) {
            $serviceQuery->where('service_orders.created_at', '>=', $startDate);
        }

        if ($metric === 'busiest_days') {
            return $this->buildBusiestDaysReport($serviceQuery, $periodLabel);
        }

        if ($metric === 'top_issues') {
            return $this->buildTopIssuesReport($serviceQuery, $periodLabel);
        }

        if ($metric === 'technician_performance') {
            return $this->buildTechnicianReport($serviceQuery, $periodLabel);
        }

        if ($metric === 'top_sales') {
            return $this->buildTopSalesAndCustomersReport($startDate, $periodLabel);
        }

        // Overview gabungan
        $totalServices = (clone $serviceQuery)->count();
        if ($totalServices === 0) {
            return "ANALITIK OPERASIONAL ({$periodLabel}): Belum ada data servis pada periode ini.";
        }

        $dayStats = $this->computeDayOfWeekCounts((clone $serviceQuery)->pluck('created_at'));
        $busiestDay = array_key_first($dayStats);
        $busiestDayCount = $dayStats[$busiestDay] ?? 0;

        $completedCount = (clone $serviceQuery)->whereIn('status', [ServiceStatus::COMPLETED->value, ServiceStatus::TAKEN->value])->count();
        $cancelledCount = (clone $serviceQuery)->whereIn('status', [ServiceStatus::CANCELLED->value, ServiceStatus::RETURNED->value])->count();
        $completionRate = round(($completedCount / $totalServices) * 100, 1);

        $topBrand = (clone $serviceQuery)
            ->join('devices', 'service_orders.device_id', '=', 'devices.id')
            ->selectRaw('devices.brand, COUNT(*) as total')
            ->whereNotNull('devices.brand')
            ->where('devices.brand', '!=', '')
            ->groupBy('devices.brand')
            ->orderByDesc('total')
            ->first();

        $topTech = (clone $serviceQuery)
            ->join('users', 'service_orders.technician_id', '=', 'users.id')
            ->whereIn('service_orders.status', [ServiceStatus::COMPLETED->value, ServiceStatus::TAKEN->value])
            ->selectRaw('users.name, COUNT(*) as total')
            ->groupBy('users.id', 'users.name')
            ->orderByDesc('total')
            ->first();

        $brandText = $topBrand ? "{$topBrand->brand} ({$topBrand->total} unit)" : '-';
        $techText = $topTech ? "{$topTech->name} ({$topTech->total} unit selesai)" : '-';

        return "RINGKASAN ANALITIK OPERASIONAL ({$periodLabel}):\n"
            ."- Total Servis Masuk: {$totalServices} unit (Selesai/Diambil: {$completedCount} [{$completionRate}%], Batal/Kembali: {$cancelledCount})\n"
            ."- Hari Paling Ramai Servis: {$busiestDay} ({$busiestDayCount} unit masuk)\n"
            ."- Merk Perangkat Terbanyak: {$brandText}\n"
            ."- Teknisi Paling Produktif: {$techText}";
    }

    /**
     * @param  Builder<ServiceOrder>  $serviceQuery
     */
    protected function buildBusiestDaysReport($serviceQuery, string $periodLabel): string
    {
        $timestamps = $serviceQuery->pluck('created_at');

        if ($timestamps->isEmpty()) {
            return "ANALITIK HARI RAMAI SERVIS ({$periodLabel}): Belum ada data servis masuk pada periode ini.";
        }

        $dayCounts = $this->computeDayOfWeekCounts($timestamps);

        $shiftCounts = [
            'Pagi (08.00–11.59)' => 0,
            'Siang (12.00–14.59)' => 0,
            'Sore (15.00–17.59)' => 0,
            'Malam (18.00–22.59)' => 0,
            'Lainnya' => 0,
        ];

        $dateCounts = [];
        foreach ($timestamps as $ts) {
            if (! $ts) {
                continue;
            }
            $dt = Carbon::parse($ts);
            $hour = $dt->hour;
            if ($hour >= 8 && $hour <= 11) {
                $shiftCounts['Pagi (08.00–11.59)']++;
            } elseif ($hour >= 12 && $hour <= 14) {
                $shiftCounts['Siang (12.00–14.59)']++;
            } elseif ($hour >= 15 && $hour <= 17) {
                $shiftCounts['Sore (15.00–17.59)']++;
            } elseif ($hour >= 18 && $hour <= 22) {
                $shiftCounts['Malam (18.00–22.59)']++;
            } else {
                $shiftCounts['Lainnya']++;
            }

            $dateKey = $dt->format('Y-m-d');
            $dateCounts[$dateKey] = ($dateCounts[$dateKey] ?? 0) + 1;
        }

        arsort($shiftCounts);
        arsort($dateCounts);

        $dayLines = collect($dayCounts)
            ->map(fn (int $count, string $day) => "- {$day}: {$count} unit")
            ->implode("\n");

        $topShift = array_key_first($shiftCounts);
        $topShiftCount = $shiftCounts[$topShift] ?? 0;

        $peakDateKey = array_key_first($dateCounts);
        $peakDateCount = $peakDateKey ? $dateCounts[$peakDateKey] : 0;
        $peakDateFormatted = $peakDateKey
            ? Carbon::parse($peakDateKey)->translatedFormat('l, d M Y')
            : '-';

        return "ANALITIK HARI & JAM PALING RAMAI SERVIS ({$periodLabel} — Total {$timestamps->count()} unit):\n"
            ."Urutan Hari Paling Ramai:\n{$dayLines}\n"
            ."- Waktu/Shift Tersibuk: {$topShift} ({$topShiftCount} unit)\n"
            ."- Tanggal Tersibuk: {$peakDateFormatted} ({$peakDateCount} unit masuk)";
    }

    /**
     * @param  Builder<ServiceOrder>  $serviceQuery
     */
    protected function buildTopIssuesReport($serviceQuery, string $periodLabel): string
    {
        $orders = $serviceQuery->with(['device' => fn ($q) => $q->withTrashed()])
            ->get(['id', 'device_id', 'complaint', 'status', 'created_at', 'updated_at']);

        if ($orders->isEmpty()) {
            return "ANALITIK KERUSAKAN & MERK ({$periodLabel}): Belum ada data servis pada periode ini.";
        }

        $brandCounts = [];
        $complaintCounts = [];
        $durations = [];
        $completed = 0;
        $cancelled = 0;

        foreach ($orders as $order) {
            $brand = trim((string) ($order->device?->brand ?? ''));
            if ($brand !== '') {
                $brandKey = ucwords(strtolower($brand));
                $brandCounts[$brandKey] = ($brandCounts[$brandKey] ?? 0) + 1;
            }

            $complaint = trim((string) ($order->complaint ?? ''));
            if ($complaint !== '' && ! str_starts_with(strtoupper($complaint), 'KLAIM GARANSI')) {
                $normalized = mb_strtolower($complaint);
                $complaintCounts[$normalized] = ($complaintCounts[$normalized] ?? 0) + 1;
            }

            $statusVal = $order->status instanceof ServiceStatus ? $order->status->value : (string) $order->status;
            if (in_array($statusVal, [ServiceStatus::COMPLETED->value, ServiceStatus::TAKEN->value], true)) {
                $completed++;
                if ($order->created_at && $order->updated_at) {
                    $durations[] = $order->created_at->diffInHours($order->updated_at);
                }
            } elseif (in_array($statusVal, [ServiceStatus::CANCELLED->value, ServiceStatus::RETURNED->value], true)) {
                $cancelled++;
            }
        }

        arsort($brandCounts);
        arsort($complaintCounts);

        $topBrands = collect(array_slice($brandCounts, 0, 5, true))
            ->map(fn ($cnt, $b) => "{$b} ({$cnt})")
            ->implode(', ') ?: '-';

        $topComplaints = collect(array_slice($complaintCounts, 0, 6, true))
            ->map(fn ($cnt, $c) => '- '.ucfirst($c)." ({$cnt} kasus)")
            ->implode("\n") ?: '- Belum terkelompokkan';

        $avgHours = count($durations) > 0 ? round(array_sum($durations) / count($durations), 1) : 0;
        $avgText = $avgHours >= 24 ? round($avgHours / 24, 1).' hari' : "{$avgHours} jam";
        $total = $orders->count();
        $cancelRate = round(($cancelled / $total) * 100, 1);

        return "ANALITIK MERK, KELUHAN & SLA SERVIS ({$periodLabel} — {$total} unit):\n"
            ."- Merk Terbanyak: {$topBrands}\n"
            ."- Tingkat Penyelesaian: {$completed}/{$total} unit | Tingkat Batal: {$cancelled} unit ({$cancelRate}%)\n"
            ."- Rata-rata Durasi Selesai: {$avgText}\n"
            ."Keluhan Paling Sering Masuk:\n{$topComplaints}";
    }

    /**
     * @param  Builder<ServiceOrder>  $serviceQuery
     */
    protected function buildTechnicianReport($serviceQuery, string $periodLabel): string
    {
        $orders = $serviceQuery->with('technician:id,name')
            ->whereNotNull('technician_id')
            ->get(['technician_id', 'status', 'final_cost']);

        if ($orders->isEmpty()) {
            return "KINERJA TEKNISI ({$periodLabel}): Belum ada nota servis yang ditugaskan ke teknisi pada periode ini.";
        }

        $grouped = $orders->groupBy('technician_id')->map(function ($items) {
            $name = $items->first()?->technician?->name ?? 'Teknisi';
            $done = $items->filter(fn ($o) => in_array($o->status->value, ['completed', 'taken'], true));
            $active = $items->filter(fn ($o) => in_array($o->status->value, ['waiting_checking', 'waiting_approval', 'approved', 'in_progress'], true));
            $revenue = (float) $done->sum(fn ($o) => (float) ($o->final_cost ?? 0));

            return [
                'name' => $name,
                'total' => $items->count(),
                'done' => $done->count(),
                'active' => $active->count(),
                'revenue' => $revenue,
            ];
        })->sortByDesc('done')->values();

        $lines = $grouped->map(function (array $row, int $idx) {
            $revPart = $this->canViewFinance
                ? ' | Total Nilai Selesai: Rp '.number_format($row['revenue'], 0, ',', '.')
                : '';

            return ($idx + 1).". {$row['name']} — Selesai: {$row['done']} unit | Sedang Dipegang: {$row['active']} unit | Total: {$row['total']} unit{$revPart}";
        })->implode("\n");

        return "KINERJA TEKNISI ({$periodLabel}):\n{$lines}";
    }

    protected function buildTopSalesAndCustomersReport(?CarbonInterface $startDate, string $periodLabel): string
    {
        $partUsageQuery = DB::table('service_order_sparepart')
            ->join('spare_parts', 'service_order_sparepart.spare_part_id', '=', 'spare_parts.id')
            ->join('service_orders', 'service_order_sparepart.service_order_id', '=', 'service_orders.id')
            ->whereNull('service_orders.deleted_at')
            ->whereNotIn('service_orders.status', [ServiceStatus::CANCELLED->value, ServiceStatus::RETURNED->value]);
        if ($startDate) {
            $partUsageQuery->where('service_order_sparepart.created_at', '>=', $startDate);
        }
        $topServiceParts = $partUsageQuery
            ->selectRaw('spare_parts.name, SUM(service_order_sparepart.quantity) as total_qty')
            ->groupBy('spare_parts.id', 'spare_parts.name')
            ->orderByDesc('total_qty')
            ->take(5)
            ->get();

        $partLines = $topServiceParts->isEmpty()
            ? '- Belum ada pemakaian sparepart servis.'
            : $topServiceParts->map(fn ($r) => "- {$r->name}: {$r->total_qty} pcs")->implode("\n");

        if (! $this->canViewFinance) {
            return "ANALITIK PEMAKAIAN SPAREPART SERVIS ({$periodLabel}):\n{$partLines}\n\n"
                .'Catatan RBAC: Data penjualan POS dan kontak pelanggan loyal hanya dapat diakses oleh Administrator/Pegawai.';
        }

        $posQuery = PosTransactionItem::query()
            ->leftJoin('products', 'pos_transaction_items.product_id', '=', 'products.id')
            ->leftJoin('spare_parts', 'pos_transaction_items.spare_part_id', '=', 'spare_parts.id')
            ->join('pos_transactions', 'pos_transaction_items.pos_transaction_id', '=', 'pos_transactions.id');

        if ($startDate) {
            $posQuery->where('pos_transactions.created_at', '>=', $startDate);
        }

        $topPosItems = $posQuery
            ->selectRaw("COALESCE(spare_parts.name, products.name, 'Item Lainnya') as item_name, SUM(pos_transaction_items.quantity) as total_qty")
            ->groupBy('item_name')
            ->orderByDesc('total_qty')
            ->take(5)
            ->get();

        $posLines = $topPosItems->isEmpty()
            ? '- Belum ada transaksi POS pada periode ini.'
            : $topPosItems->map(fn ($r) => "- {$r->item_name}: {$r->total_qty} terjual")->implode("\n");

        $custQuery = ServiceOrder::query()
            ->join('customers', 'service_orders.customer_id', '=', 'customers.id');
        if ($startDate) {
            $custQuery->where('service_orders.created_at', '>=', $startDate);
        }
        $topCustomers = $custQuery
            ->selectRaw('customers.name, customers.phone, COUNT(service_orders.id) as visits')
            ->groupBy('customers.id', 'customers.name', 'customers.phone')
            ->orderByDesc('visits')
            ->take(5)
            ->get();

        $custLines = $topCustomers->isEmpty()
            ? '- Belum ada data pelanggan.'
            : $topCustomers->map(fn ($r) => "- {$r->name} ({$r->phone}): {$r->visits}x servis")->implode("\n");

        return "ANALITIK ITEM LARIS & PELANGGAN LOYAL ({$periodLabel}):\n"
            ."Item Paling Laris di POS:\n{$posLines}\n\n"
            ."Sparepart Paling Sering Dipakai di Servis:\n{$partLines}\n\n"
            ."Pelanggan Paling Sering Servis:\n{$custLines}";
    }

    /**
     * Menghitung distribusi hari dalam seminggu (Senin–Minggu) yang kompatibel MySQL & SQLite.
     *
     * @param  Collection<int, mixed>  $timestamps
     * @return array<string, int>
     */
    protected function computeDayOfWeekCounts($timestamps): array
    {
        $dayNames = [
            Carbon::MONDAY => 'Senin',
            Carbon::TUESDAY => 'Selasa',
            Carbon::WEDNESDAY => 'Rabu',
            Carbon::THURSDAY => 'Kamis',
            Carbon::FRIDAY => 'Jumat',
            Carbon::SATURDAY => 'Sabtu',
            Carbon::SUNDAY => 'Minggu',
        ];

        $counts = array_fill_keys(array_values($dayNames), 0);

        foreach ($timestamps as $ts) {
            if (! $ts) {
                continue;
            }
            $dow = Carbon::parse($ts)->dayOfWeek;
            $label = $dayNames[$dow] ?? 'Senin';
            $counts[$label]++;
        }

        arsort($counts);

        return $counts;
    }

    public function schema(JsonSchema $schema): array
    {
        return [
            'metric' => $schema->string()
                ->description('Jenis analitik: "busiest_days" (hari & jam paling ramai servis), "top_issues" (merk, keluhan terbanyak, SLA & rasio batal), "technician_performance" (peringkat kinerja teknisi), "top_sales" (item POS/sparepart terlaris & pelanggan loyal), atau "overview". Default "overview".'),
            'period' => $schema->string()
                ->description('Rentang waktu opsional: "all" (semua riwayat), "week" (7 hari), "month" (bulan ini), "30_days", "90_days", atau "year" (tahun ini). Default "all".'),
        ];
    }
}
