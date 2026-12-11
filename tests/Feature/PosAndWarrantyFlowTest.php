<?php

use App\Enums\ProductStatus;
use App\Enums\ServiceStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Events\ServiceOrderCreated;
use App\Models\Customer;
use App\Models\Device;
use App\Models\PosTransaction;
use App\Models\Product;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warranty;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    Queue::fake();
    Event::fake([ServiceOrderCreated::class]);

    foreach (['administrator', 'kasir', 'teknisi'] as $roleName) {
        Role::firstOrCreate(['name' => $roleName]);
    }
});

function makePosStaff(string $role = 'kasir'): User
{
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);

    return $user;
}

test('checkout POS menghitung harga dari DB, memotong stok, menandai laptop sold, catat kas, dan terbitkan garansi laptop', function () {
    $kasir = makePosStaff('kasir');

    $laptop = Product::create([
        'slug' => 'thinkpad-t14-test',
        'name' => 'Lenovo ThinkPad T14',
        'brand' => 'Lenovo',
        'purchase_price' => 5000000,
        'selling_price' => 6500000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    $part = SparePart::create([
        'sku' => 'MOUSE-WL-01',
        'name' => 'Mouse Wireless Logitech',
        'purchase_price' => 80000,
        'selling_price' => 150000,
        'stock' => 10,
        'is_always_indent' => false,
    ]);

    // Total resmi DB = 6.500.000 + (2 * 150.000) = 6.800.000; diskon 100.000 => final 6.700.000
    $this->actingAs($kasir)
        ->post('/sales/pos', [
            'cart_items' => [
                ['type' => 'product', 'id' => $laptop->id, 'quantity' => 1],
                ['type' => 'sparepart', 'id' => $part->id, 'quantity' => 2],
            ],
            'discount' => 100000,
            'paid_amount' => 7000000,
            'payment_method' => 'cash',
        ])
        ->assertRedirect();

    $pos = PosTransaction::firstOrFail();
    expect((float) $pos->total_amount)->toBe(6800000.0)
        ->and((float) $pos->final_amount)->toBe(6700000.0)
        ->and($laptop->fresh()->status)->toBe(ProductStatus::SOLD)
        ->and($part->fresh()->stock)->toBe(8);

    // Tercatat di Arus Kas
    $cashTx = Transaction::where('pos_transaction_id', $pos->id)
        ->where('category', TransactionCategory::POS_RETAIL)
        ->first();
    expect($cashTx)->not->toBeNull()
        ->and((float) $cashTx->amount)->toBe(6700000.0);

    // Garansi laptop POS otomatis terbit
    $warranty = Warranty::where('pos_transaction_id', $pos->id)->first();
    expect($warranty)->not->toBeNull()
        ->and($warranty->status)->toBe(WarrantyStatus::ACTIVE);
});

test('checkout POS menolak laptop yang sudah terjual, duplikasi unit, dan uang bayar kurang', function () {
    $kasir = makePosStaff('kasir');

    $soldLaptop = Product::create([
        'slug' => 'macbook-sold-test',
        'name' => 'MacBook Air M1',
        'brand' => 'Apple',
        'purchase_price' => 8000000,
        'selling_price' => 9500000,
        'warranty_days' => 30,
        'status' => ProductStatus::SOLD,
    ]);

    $readyLaptop = Product::create([
        'slug' => 'asus-ready-test',
        'name' => 'Asus Zenbook 14',
        'brand' => 'Asus',
        'purchase_price' => 6000000,
        'selling_price' => 7500000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    // 1. Laptop sudah sold tidak boleh terjual lagi
    $this->actingAs($kasir)->post('/sales/pos', [
        'cart_items' => [
            ['type' => 'product', 'id' => $soldLaptop->id, 'quantity' => 1],
        ],
        'discount' => 0,
        'paid_amount' => 9500000,
        'payment_method' => 'cash',
    ])->assertRedirect();

    expect(PosTransaction::count())->toBe(0);

    // 2. Duplikasi product_id dalam 1 transaksi ditolak
    $this->actingAs($kasir)->post('/sales/pos', [
        'cart_items' => [
            ['type' => 'product', 'id' => $readyLaptop->id, 'quantity' => 1],
            ['type' => 'product', 'id' => $readyLaptop->id, 'quantity' => 1],
        ],
        'discount' => 0,
        'paid_amount' => 15000000,
        'payment_method' => 'cash',
    ])->assertRedirect();

    expect(PosTransaction::count())->toBe(0);

    // 3. Uang bayar kurang dari total DB ditolak
    $this->actingAs($kasir)->post('/sales/pos', [
        'cart_items' => [
            ['type' => 'product', 'id' => $readyLaptop->id, 'quantity' => 1],
        ],
        'discount' => 0,
        'paid_amount' => 1000000,
        'payment_method' => 'cash',
    ])->assertRedirect();

    expect(PosTransaction::count())->toBe(0)
        ->and($readyLaptop->fresh()->status)->toBe(ProductStatus::READY);
});

test('klaim garansi POS dan refund garansi mencatat kas keluar REFUND serta menutup garansi menjadi VOID', function () {
    $kasir = makePosStaff('kasir');

    $laptop = Product::create([
        'slug' => 'dell-latitude-garansi',
        'name' => 'Dell Latitude 7490',
        'brand' => 'Dell',
        'purchase_price' => 3000000,
        'selling_price' => 4200000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    $this->actingAs($kasir)->post('/sales/pos', [
        'cart_items' => [
            ['type' => 'product', 'id' => $laptop->id, 'quantity' => 1],
        ],
        'discount' => 0,
        'paid_amount' => 4200000,
        'payment_method' => 'transfer',
    ])->assertRedirect();

    $warranty = Warranty::firstOrFail();

    // Klaim garansi aktif -> buat tiket KLAIM GARANSI Rp 0
    $this->actingAs($kasir)
        ->post("/garansi/{$warranty->id}/claim", [
            'complaint' => 'Layar berkedip setelah 3 hari pemakaian',
        ])
        ->assertRedirect();

    expect($warranty->fresh()->claim_count)->toBe(1)
        ->and(ServiceOrder::where('complaint', 'like', 'KLAIM GARANSI%')->count())->toBe(1);

    // Refund garansi parsial 2.100.000 -> catat EXPENSE REFUND & ubah status ke VOID
    $this->actingAs($kasir)
        ->post("/garansi/{$warranty->id}/refund", [
            'refund_amount' => 2100000,
            'payment_method' => 'transfer',
            'notes' => 'Kesepakatan refund 50% dengan pembeli',
        ])
        ->assertRedirect();

    expect($warranty->fresh()->status)->toBe(WarrantyStatus::VOID)
        ->and($warranty->fresh()->claim_count)->toBe(2);

    $refundTx = Transaction::where('category', TransactionCategory::REFUND)
        ->where('type', TransactionType::EXPENSE)
        ->first();
    expect($refundTx)->not->toBeNull()
        ->and((float) $refundTx->amount)->toBe(2100000.0);

    // Garansi yang sudah VOID tidak bisa diklaim lagi (claim_count tetap 2 & tiket klaim tetap 1)
    $this->actingAs($kasir)
        ->post("/garansi/{$warranty->id}/claim", [
            'complaint' => 'Coba klaim ulang',
        ])
        ->assertRedirect();

    expect($warranty->fresh()->claim_count)->toBe(2)
        ->and(ServiceOrder::where('complaint', 'like', 'KLAIM GARANSI%')->count())->toBe(1);
});

test('modul garansi memfilter sumber servis vs penjualan barang, pencarian perangkat/SN, perpanjangan, reaktivasi, dan export CSV', function () {
    $admin = makePosStaff('administrator');

    $customer = Customer::create([
        'name' => 'Budi Santoso',
        'phone' => '6281234567890',
    ]);

    $device = Device::create([
        'customer_id' => $customer->id,
        'device_type' => 'Laptop',
        'brand' => 'Asus',
        'model' => 'ROG Zephyrus G14',
        'serial_number' => 'SN-ROG-9988',
    ]);

    $serviceOrder = ServiceOrder::create([
        'order_number' => 'SRV-20261211-001',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti keyboard & thermal paste',
        'status' => ServiceStatus::TAKEN,
        'created_by' => $admin->id,
    ]);

    $serviceWarranty = Warranty::create([
        'service_order_id' => $serviceOrder->id,
        'warranty_code' => 'WRN-SRV-001',
        'start_date' => today()->subDays(5),
        'end_date' => today()->addDays(25),
        'status' => WarrantyStatus::ACTIVE,
        'claim_count' => 0,
    ]);

    $laptop = Product::create([
        'slug' => 'hp-elitebook-840',
        'name' => 'HP EliteBook 840 G8',
        'brand' => 'HP',
        'purchase_price' => 5500000,
        'selling_price' => 7000000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    $this->actingAs($admin)->post('/sales/pos', [
        'customer_id' => $customer->id,
        'cart_items' => [
            ['type' => 'product', 'id' => $laptop->id, 'quantity' => 1],
        ],
        'discount' => 0,
        'paid_amount' => 7000000,
        'payment_method' => 'cash',
    ])->assertRedirect();

    $posWarranty = Warranty::whereNotNull('pos_transaction_id')->firstOrFail();

    // 1. Filter Garansi Servis
    $this->actingAs($admin)
        ->get('/garansi?source=service')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->component('warranties/index')
            ->where('filters.source', 'service')
            ->where('summary.all_count', 2)
            ->where('summary.service_count', 1)
            ->where('summary.pos_count', 1)
            ->has('warranties.data', 1)
            ->where('warranties.data.0.warranty_code', 'WRN-SRV-001')
            ->where('warranties.data.0.source_type', 'service')
            ->where('warranties.data.0.device_serial', 'SN-ROG-9988')
        );

    // 2. Filter Garansi Penjualan Barang (POS)
    $this->actingAs($admin)
        ->get('/garansi?source=pos')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.source', 'pos')
            ->has('warranties.data', 1)
            ->where('warranties.data.0.id', $posWarranty->id)
            ->where('warranties.data.0.source_type', 'pos')
            ->where('warranties.data.0.device_name', 'HP EliteBook 840 G8')
        );

    // 3. Pencarian berdasarkan Serial Number perangkat servis & nama produk POS
    $this->actingAs($admin)
        ->get('/garansi?search=SN-ROG-9988')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->has('warranties.data', 1)
            ->where('warranties.data.0.id', $serviceWarranty->id)
        );

    $this->actingAs($admin)
        ->get('/garansi?search=EliteBook')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->has('warranties.data', 1)
            ->where('warranties.data.0.id', $posWarranty->id)
        );

    // 4. Perpanjang masa garansi & void -> aktifkan kembali
    $extendedEndDate = today()->addDays(60)->toDateString();
    $this->actingAs($admin)
        ->put("/garansi/{$serviceWarranty->id}", [
            'status' => 'active',
            'end_date' => $extendedEndDate,
            'notes' => 'Perpanjangan kompensasi tunggu sparepart',
        ])
        ->assertRedirect();

    expect($serviceWarranty->fresh()->end_date->toDateString())->toBe($extendedEndDate)
        ->and($serviceWarranty->fresh()->status)->toBe(WarrantyStatus::ACTIVE);

    $this->actingAs($admin)
        ->put("/garansi/{$serviceWarranty->id}", [
            'status' => 'void',
            'notes' => 'Segel sementara dicek',
        ])
        ->assertRedirect();
    expect($serviceWarranty->fresh()->status)->toBe(WarrantyStatus::VOID);

    $this->actingAs($admin)
        ->put("/garansi/{$serviceWarranty->id}", [
            'status' => 'active',
            'notes' => 'Segel ternyata aman, diaktifkan kembali',
        ])
        ->assertRedirect();
    expect($serviceWarranty->fresh()->status)->toBe(WarrantyStatus::ACTIVE);

    // 5. Export CSV mengikuti filter source=pos
    $exportResponse = $this->actingAs($admin)->get('/garansi/export?source=pos');
    $exportResponse->assertSuccessful();
    $csvContent = $exportResponse->streamedContent();
    expect($csvContent)->toContain($posWarranty->warranty_code)
        ->and($csvContent)->toContain('Garansi Penjualan (POS)')
        ->and($csvContent)->not->toContain('WRN-SRV-001');
});
