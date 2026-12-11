<?php

use App\Ai\Agents\AdminAssistant;
use App\Ai\Tools\Admin\GetFinanceSummary;
use App\Ai\Tools\Admin\GetInventoryAndBookingSummary;
use App\Ai\Tools\Admin\GetOperationalAnalytics;
use App\Ai\Tools\Admin\GetServiceQueueSummary;
use App\Ai\Tools\CheckBookingAndWarranty;
use App\Ai\Tools\CheckServiceStatus;
use App\Ai\Tools\SearchProductCatalog;
use App\Ai\Tools\SearchServiceHistory;
use App\Ai\Tools\SearchSparePartCatalog;
use App\Enums\BookingStatus;
use App\Enums\ProductStatus;
use App\Enums\ServiceStatus;
use App\Enums\WarrantyStatus;
use App\Jobs\ProcessInboundWaMessage;
use App\Models\BotAutoReply;
use App\Models\ChatLog;
use App\Models\Customer;
use App\Models\OnlineBooking;
use App\Models\Product;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\User;
use App\Models\Warranty;
use App\Services\Ai\ChatbotPipeline;
use App\Services\Ai\IntentHandler;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Tools\Request as ToolRequest;

uses(RefreshDatabase::class);

test('SearchProductCatalog hanya mengembalikan laptop READY sesuai budget dan tidak membocorkan HPP', function () {
    Product::create([
        'slug' => 'lenovo-ready-4jt',
        'name' => 'Lenovo IdeaPad 3',
        'brand' => 'Lenovo',
        'processor' => 'Ryzen 5',
        'ram' => '8GB',
        'storage' => '512GB SSD',
        'purchase_price' => 3123456,
        'selling_price' => 4200000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    Product::create([
        'slug' => 'asus-sold-3jt',
        'name' => 'Asus Terjual Lama',
        'brand' => 'Asus',
        'purchase_price' => 2000000,
        'selling_price' => 3000000,
        'warranty_days' => 30,
        'status' => ProductStatus::SOLD,
    ]);

    $tool = new SearchProductCatalog;
    $output = (string) $tool->handle(new ToolRequest([
        'keyword' => '',
        'max_budget' => 5000000,
    ]));

    expect($output)->toContain('Lenovo IdeaPad 3')
        ->and($output)->toContain('Rp 4.200.000')
        ->and($output)->toContain('/katalog/lenovo-ready-4jt')
        ->and($output)->not->toContain('Asus Terjual Lama')
        ->and($output)->not->toContain('3.123.456')
        ->and($output)->not->toContain('3123456');
});

test('SearchSparePartCatalog menampilkan harga jual & status stok tanpa membocorkan HPP', function () {
    SparePart::create([
        'sku' => 'SSD-512-AI',
        'name' => 'SSD NVMe 512GB Kingston',
        'purchase_price' => 456789,
        'selling_price' => 650000,
        'stock' => 4,
        'is_always_indent' => false,
    ]);

    $tool = new SearchSparePartCatalog;
    $output = (string) $tool->handle(new ToolRequest(['keyword' => 'SSD 512']));

    expect($output)->toContain('SSD NVMe 512GB Kingston')
        ->and($output)->toContain('Rp 650.000')
        ->and($output)->toContain('Ready (4 pcs)')
        ->and($output)->not->toContain('456.789')
        ->and($output)->not->toContain('456789');
});

test('CheckServiceStatus membaca enum WarrantyStatus tanpa crash dan menghitung sisa bayar akurat', function () {
    $staff = User::factory()->create();
    $customer = Customer::create(['name' => 'Tono', 'phone' => '6281200001111']);
    $device = $customer->devices()->create([
        'device_type' => 'Laptop',
        'brand' => 'HP',
        'model' => 'EliteBook 840',
    ]);

    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261205-009',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti keyboard rusak',
        'status' => ServiceStatus::COMPLETED,
        'estimated_cost' => 450000,
        'final_cost' => 450000,
        'down_payment' => 150000,
        'is_unit_left_at_store' => true,
        'technician_notes' => 'Keyboard baru terpasang normal',
        'created_by' => $staff->id,
    ]);

    Warranty::create([
        'warranty_code' => 'GAR-20261205-009',
        'service_order_id' => $order->id,
        'duration_days' => 30,
        'start_date' => today(),
        'end_date' => today()->addDays(30),
        'status' => WarrantyStatus::ACTIVE,
        'claim_count' => 0,
    ]);

    $serviceTool = new CheckServiceStatus;
    $srvOutput = (string) $serviceTool->handle(new ToolRequest(['order_number' => 'srv-20261205-009']));

    expect($srvOutput)->toContain('SRV-20261205-009')
        ->and($srvOutput)->toContain('Sisa bayar: Rp 300.000')
        ->and($srvOutput)->toContain('AKTIF')
        ->and($srvOutput)->toContain('GAR-20261205-009');

    // Uji juga CheckBookingAndWarranty untuk GAR-... dan BKG-...
    $laptop = Product::create([
        'slug' => 'acer-booking-ai',
        'name' => 'Acer Nitro 5',
        'purchase_price' => 7000000,
        'selling_price' => 8500000,
        'warranty_days' => 30,
        'status' => ProductStatus::BOOKED,
    ]);

    OnlineBooking::create([
        'booking_number' => 'BKG-20261205-007',
        'product_id' => $laptop->id,
        'customer_name' => 'Raka',
        'customer_phone' => '6281233334444',
        'status' => BookingStatus::PENDING,
        'expires_at' => now()->addHours(24),
    ]);

    $codeTool = new CheckBookingAndWarranty;
    $garOutput = (string) $codeTool->handle(new ToolRequest(['code' => 'GAR-20261205-009']));
    $bkgOutput = (string) $codeTool->handle(new ToolRequest(['code' => 'BKG-20261205-007']));

    expect($garOutput)->toContain('GAR-20261205-009')->and($garOutput)->toContain('AKTIF')
        ->and($bkgOutput)->toContain('BKG-20261205-007')->and($bkgOutput)->toContain('Acer Nitro 5');
});

test('SearchServiceHistory mengabaikan tiket Rp 0 agar tidak melaporkan kisaran Rp 0', function () {
    $staff = User::factory()->create();
    $customer = Customer::create(['name' => 'Sari', 'phone' => '6281200002222']);
    $device = $customer->devices()->create([
        'device_type' => 'Laptop',
        'brand' => 'Asus',
        'model' => 'X441',
    ]);

    // Tiket klaim garansi Rp 0 (harus diabaikan)
    ServiceOrder::create([
        'order_number' => 'SRV-20261205-010',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'KLAIM GARANSI - Ganti LCD',
        'status' => ServiceStatus::TAKEN,
        'final_cost' => 0,
        'created_by' => $staff->id,
    ]);

    // Tiket berbayar asli Rp 650.000
    ServiceOrder::create([
        'order_number' => 'SRV-20261205-011',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti LCD pecah',
        'status' => ServiceStatus::TAKEN,
        'final_cost' => 650000,
        'created_by' => $staff->id,
    ]);

    $tool = new SearchServiceHistory;
    $output = (string) $tool->handle(new ToolRequest(['keyword' => 'Ganti LCD']));

    expect($output)->toContain('Rp 650.000')
        ->and($output)->not->toContain('Rp 0');
});

test('AdminAssistant menerapkan RBAC ketat: teknisi tidak mendapat tool keuangan & HPP disembunyikan dari non-admin', function () {
    $teknisiAgent = new AdminAssistant([], 'Budi Teknisi', 'Teknisi', canViewFinance: false, isAdmin: false);
    $adminAgent = new AdminAssistant([], 'Owner', 'Administrator', canViewFinance: true, isAdmin: true);

    $teknisiToolClasses = collect($teknisiAgent->tools())->map(fn ($t) => $t::class)->all();
    $adminToolClasses = collect($adminAgent->tools())->map(fn ($t) => $t::class)->all();

    expect($teknisiToolClasses)->not->toContain(GetFinanceSummary::class)
        ->and($adminToolClasses)->toContain(GetFinanceSummary::class);

    Product::create([
        'slug' => 'laptop-aset-hpp',
        'name' => 'Dell XPS 13',
        'purchase_price' => 9876543,
        'selling_price' => 12000000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    $nonAdminInv = (string) (new GetInventoryAndBookingSummary(false))->handle(new ToolRequest(['focus' => 'overview']));
    $adminInv = (string) (new GetInventoryAndBookingSummary(true))->handle(new ToolRequest(['focus' => 'overview']));

    expect($nonAdminInv)->not->toContain('9.876.543')
        ->and($adminInv)->toContain('9.876.543');

    // Pastikan GetServiceQueueSummary berfungsi untuk filter ready_pickup & overview
    $staff = User::factory()->create();
    $cust = Customer::create(['name' => 'Rudi', 'phone' => '6281211112222']);
    $dev = $cust->devices()->create(['device_type' => 'Laptop', 'brand' => 'Asus', 'model' => 'VivoBook']);
    ServiceOrder::create([
        'order_number' => 'SRV-20261205-099',
        'customer_id' => $cust->id,
        'device_id' => $dev->id,
        'complaint' => 'Ganti baterai',
        'status' => ServiceStatus::COMPLETED,
        'final_cost' => 350000,
        'down_payment' => 100000,
        'created_by' => $staff->id,
    ]);

    $queueTool = new GetServiceQueueSummary;
    $readyOut = (string) $queueTool->handle(new ToolRequest(['filter' => 'ready_pickup']));
    $overviewOut = (string) $queueTool->handle(new ToolRequest(['filter' => 'overview']));

    expect($readyOut)->toContain('SRV-20261205-099')
        ->and($readyOut)->toContain('Sisa Bayar: Rp 250.000')
        ->and($overviewOut)->toContain('Selesai (Siap Diambil): 1 unit');

    // Pastikan GetOperationalAnalytics menghitung hari ramai & keluhan dari DB
    $analyticsTool = new GetOperationalAnalytics(canViewFinance: true);
    $busiestOut = (string) $analyticsTool->handle(new ToolRequest(['metric' => 'busiest_days', 'period' => 'all']));
    $issuesOut = (string) $analyticsTool->handle(new ToolRequest(['metric' => 'top_issues', 'period' => 'all']));

    expect($busiestOut)->toContain('ANALITIK HARI & JAM PALING RAMAI SERVIS')
        ->and($issuesOut)->toContain('Asus (1)')
        ->and($issuesOut)->toContain('Ganti baterai');
});

test('IntentHandler otomatis ubah waiting_approval ke APPROVED (setuju) & CANCELLED (batal) serta memicu Human Handoff jika batal saat in_progress', function () {
    Http::fake(['*' => Http::response(['status' => 'ok'], 200)]);

    BotAutoReply::create(['intent_name' => 'setuju', 'response_text' => 'Siap Kak, unit segera kami kerjakan!']);
    BotAutoReply::create(['intent_name' => 'batal', 'response_text' => 'Baik Kak, servis kami batalkan ya.']);

    $staff = User::factory()->create();
    $customer = Customer::create(['name' => 'Fajar', 'phone' => '6281277778888']);
    $device = $customer->devices()->create([
        'device_type' => 'Laptop',
        'brand' => 'Lenovo',
        'model' => 'Ideapad',
    ]);

    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261205-050',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti kipas',
        'status' => ServiceStatus::WAITING_APPROVAL,
        'estimated_cost' => 250000,
        'created_by' => $staff->id,
    ]);

    $handler = new IntentHandler;

    // 1. Pelanggan balas "setuju" saat WAITING_APPROVAL -> otomatis APPROVED
    $chatSetuju = ChatLog::create([
        'service_order_id' => $order->id,
        'phone' => '6281277778888',
        'sender_name' => 'Fajar',
        'direction' => 'inbound',
        'message' => 'Oke bang gas kerjakan aja',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);

    $handler->handle('setuju', $chatSetuju, $order, '6281277778888', [], 'agent_nlp_fasttext');

    expect($order->fresh()->status)->toBe(ServiceStatus::APPROVED)
        ->and($chatSetuju->fresh()->resolved_by)->toBe('nlp_model')
        ->and($chatSetuju->fresh()->final_intent)->toBe('setuju');

    // 2. Saat sudah IN_PROGRESS, pelanggan minta "batal" -> TIDAK boleh batal otomatis, wajib Human Handoff!
    $order->update(['status' => ServiceStatus::IN_PROGRESS]);

    $chatBatalTelat = ChatLog::create([
        'service_order_id' => $order->id,
        'phone' => '6281277778888',
        'sender_name' => 'Fajar',
        'direction' => 'inbound',
        'message' => 'Eh bang gak jadi deh batal aja',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);

    $handler->handle('batal', $chatBatalTelat, $order->fresh(), '6281277778888', [], 'agent_nlp_fasttext');

    expect($order->fresh()->status)->toBe(ServiceStatus::IN_PROGRESS)
        ->and($chatBatalTelat->fresh()->handling_status)->toBe('handoff_triggered');

    // 3. Nota lain berstatus WAITING_APPROVAL dibalas "batal" -> otomatis CANCELLED (tanpa transaksi kas)
    $order2 = ServiceOrder::create([
        'order_number' => 'SRV-20261205-051',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti motherboard mahal',
        'status' => ServiceStatus::WAITING_APPROVAL,
        'estimated_cost' => 1800000,
        'created_by' => $staff->id,
    ]);

    $chatBatalSah = ChatLog::create([
        'service_order_id' => $order2->id,
        'phone' => '6281277778888',
        'sender_name' => 'Fajar',
        'direction' => 'inbound',
        'message' => 'Kemahalan bang, batal aja',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);

    $handler->handle('batal', $chatBatalSah, $order2, '6281277778888', [], 'agent_nlp_fasttext');

    expect($order2->fresh()->status)->toBe(ServiceStatus::CANCELLED)
        ->and($chatBatalSah->fresh()->final_intent)->toBe('batal');
});

test('IntentHandler::buildCustomerContext memuat seluruh unit aktif pelanggan multi-unit beserta total biaya gabungan', function () {
    $staff = User::factory()->create();
    $customer = Customer::create(['name' => 'Peno', 'phone' => '6283871471606']);
    $axioo = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'Axioo', 'model' => 'Aspire 5']);
    $mac = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'Apple', 'model' => 'M1']);
    $dell = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'Dell', 'model' => 'x677']);

    ServiceOrder::create([
        'order_number' => 'SRV-20261205-103',
        'customer_id' => $customer->id,
        'device_id' => $axioo->id,
        'complaint' => 'IC Power',
        'status' => ServiceStatus::APPROVED,
        'estimated_cost' => 800000,
        'is_unit_left_at_store' => true,
        'created_by' => $staff->id,
    ]);

    ServiceOrder::create([
        'order_number' => 'SRV-20261205-104',
        'customer_id' => $customer->id,
        'device_id' => $mac->id,
        'complaint' => 'Boot lama',
        'status' => ServiceStatus::APPROVED,
        'estimated_cost' => 1000000,
        'is_unit_left_at_store' => true,
        'created_by' => $staff->id,
    ]);

    $latestOrder = ServiceOrder::create([
        'order_number' => 'SRV-20261205-105',
        'customer_id' => $customer->id,
        'device_id' => $dell->id,
        'complaint' => 'Restart terus',
        'status' => ServiceStatus::WAITING_CHECKING,
        'estimated_cost' => 0,
        'is_unit_left_at_store' => true,
        'created_by' => $staff->id,
    ]);

    $context = IntentHandler::buildCustomerContext('6283871471606', $latestOrder, 'lainnya');

    expect($context)->toContain('3 unit')
        ->and($context)->toContain('SRV-20261205-103')
        ->and($context)->toContain('Axioo Aspire 5')
        ->and($context)->toContain('SRV-20261205-104')
        ->and($context)->toContain('Apple M1')
        ->and($context)->toContain('SRV-20261205-105')
        ->and($context)->toContain('Dell x677')
        ->and($context)->toContain('Rp 1.800.000')
        ->and($context)->toContain('+ 1 unit belum ada estimasi');
});

test('ProcessInboundWaMessage melakukan debouncing & menggabungkan pesan putus-putus menjadi 1 konteks utuh', function () {
    $phone = '6281299990000';

    $msg1 = ChatLog::create([
        'phone' => $phone,
        'sender_name' => 'Tamu',
        'direction' => 'inbound',
        'message' => 'bang',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);
    $msg2 = ChatLog::create([
        'phone' => $phone,
        'sender_name' => 'Tamu',
        'direction' => 'inbound',
        'message' => 'masih buka ke bang',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);
    $msg3 = ChatLog::create([
        'phone' => $phone,
        'sender_name' => 'Tamu',
        'direction' => 'inbound',
        'message' => 'kalau masih buka mau cek laptop',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);

    Cache::put("wa_debounce_latest:{$phone}", $msg3->id, now()->addMinutes(2));

    $capturedPipelineText = null;
    $capturedHandlerText = null;
    $callCount = 0;

    $fakePipeline = new class($capturedPipelineText, $callCount) extends ChatbotPipeline
    {
        public function __construct(public &$captured, public &$count) {}

        public function process(ChatLog $chatLog, ?string $overrideMessage = null): array
        {
            $this->count++;
            $this->captured = $overrideMessage ?? $chatLog->message;

            return ['intent' => 'lainnya', 'tokens' => ['prompt' => 0, 'completion' => 0], 'source' => 'agent_nlp_fasttext'];
        }
    };

    $fakeHandler = new class($capturedHandlerText) extends IntentHandler
    {
        public function __construct(public &$captured) {}

        public function handle(string $intent, ChatLog $chatLog, ?ServiceOrder $serviceOrder, string $rawPhone, array $history, string $source, ?string $overrideMessage = null): void
        {
            $this->captured = $overrideMessage ?? $chatLog->message;
            $chatLog->update(['handling_status' => 'processed', 'resolved_by' => 'llm_model', 'final_intent' => $intent]);
        }
    };

    // Job pesan 1 & 2 wajib skip diam-diam karena sudah ada pesan 3 yang lebih baru
    (new ProcessInboundWaMessage($msg1, null, $phone))->handle($fakePipeline, $fakeHandler);
    (new ProcessInboundWaMessage($msg2, null, $phone))->handle($fakePipeline, $fakeHandler);

    expect($callCount)->toBe(0);

    // Job pesan 3 menggabungkan ketiganya dan memanggil AI hanya 1 kali
    (new ProcessInboundWaMessage($msg3, null, $phone))->handle($fakePipeline, $fakeHandler);

    $expectedCombined = "bang\nmasih buka ke bang\nkalau masih buka mau cek laptop";

    expect($callCount)->toBe(1)
        ->and($capturedPipelineText)->toBe($expectedCombined)
        ->and($capturedHandlerText)->toBe($expectedCombined)
        ->and($msg1->fresh()->handling_status)->toBe('merged_into_burst')
        ->and($msg2->fresh()->handling_status)->toBe('merged_into_burst')
        ->and($msg3->fresh()->handling_status)->toBe('processed')
        ->and($msg3->fresh()->message)->toBe('kalau masih buka mau cek laptop');
});
