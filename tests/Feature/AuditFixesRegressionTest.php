<?php

use App\Ai\Tools\CheckBookingAndWarranty;
use App\Ai\Tools\CheckServiceStatus;
use App\Enums\BookingStatus;
use App\Enums\ProductStatus;
use App\Enums\ServiceStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Events\ServiceOrderCreated;
use App\Models\Customer;
use App\Models\OnlineBooking;
use App\Models\Product;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warranty;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Queue;
use Laravel\Ai\Tools\Request as ToolRequest;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    Queue::fake();
    Event::fake([ServiceOrderCreated::class]);

    foreach (['administrator', 'kasir', 'teknisi'] as $roleName) {
        Role::firstOrCreate(['name' => $roleName]);
    }
});

function createUserWithRole(string $role, bool $active = true): User
{
    $user = User::factory()->create(['is_active' => $active]);
    $user->assignRole($role);

    return $user;
}

test('webhook WhatsApp menolak token kosong/unset dan token salah', function () {
    config()->set('services.wa_gateway.token', '');

    $this->postJson('/api/message', [
        'phone' => '6281234567890',
        'message' => 'halo',
    ])->assertUnauthorized();

    config()->set('services.wa_gateway.token', 'secret-token-123');

    $this->postJson('/api/message', [
        'phone' => '6281234567890',
        'message' => 'halo',
    ], ['X-Token' => 'wrong-token'])->assertUnauthorized();

    $this->postJson('/api/message', [
        'phone' => '081234567890',
        'message' => 'halo',
    ], ['X-Token' => 'secret-token-123'])->assertOk();
});

test('AI tools memblokir IDOR lintas pelanggan pada web publik dan WhatsApp', function () {
    $staff = createUserWithRole('administrator');
    $customer = Customer::create(['name' => 'Budi Rahasia', 'phone' => '6281299998877']);
    $device = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'Lenovo', 'model' => 'Legion 5']);

    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261209-001',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Mati total',
        'status' => ServiceStatus::IN_PROGRESS,
        'estimated_cost' => 750000,
        'technician_notes' => 'Catatan internal rahasia teknisi',
        'created_by' => $staff->id,
    ]);

    // Public web tanpa phone_last4 -> ditolak
    $publicTool = new CheckServiceStatus(verifiedPhone: null, isPublicChannel: true);
    $deniedPublic = (string) $publicTool->handle(new ToolRequest(['order_number' => $order->order_number]));
    expect($deniedPublic)->toContain('4 digit terakhir')
        ->and($deniedPublic)->not->toContain('Catatan internal rahasia')
        ->and($deniedPublic)->not->toContain('750.000');

    // Public web dengan phone_last4 cocok -> boleh lihat status tanpa catatan internal teknisi
    $allowedPublic = (string) $publicTool->handle(new ToolRequest(['order_number' => $order->order_number, 'phone_last4' => '8877']));
    expect($allowedPublic)->toContain('SRV-20261209-001')
        ->and($allowedPublic)->not->toContain('Catatan internal rahasia');

    // WhatsApp dari nomor lain -> ditolak
    $waOtherTool = new CheckServiceStatus(verifiedPhone: '6281111111111', isPublicChannel: false);
    $deniedWa = (string) $waOtherTool->handle(new ToolRequest(['order_number' => $order->order_number]));
    expect($deniedWa)->toContain('tidak terdaftar pada nomor WhatsApp ini');

    // Booking public tanpa phone_last4 -> ditolak
    $laptop = Product::create([
        'slug' => 'laptop-idor-test',
        'name' => 'Asus ROG',
        'purchase_price' => 10000000,
        'selling_price' => 12500000,
        'warranty_days' => 30,
        'status' => ProductStatus::BOOKED,
    ]);
    OnlineBooking::create([
        'booking_number' => 'BKG-20261209-001',
        'product_id' => $laptop->id,
        'customer_name' => 'Siti Privat',
        'customer_phone' => '6281233334455',
        'status' => BookingStatus::PENDING,
        'expires_at' => now()->addHours(24),
    ]);

    $publicBookingTool = new CheckBookingAndWarranty(verifiedPhone: null, isPublicChannel: true);
    $deniedBkg = (string) $publicBookingTool->handle(new ToolRequest(['code' => 'BKG-20261209-001']));
    expect($deniedBkg)->toContain('4 digit terakhir')
        ->and($deniedBkg)->not->toContain('Siti Privat');
});

test('RBAC ketat: teknisi diblokir dari AI insight, export/import servis, void garansi, dan HPP disembunyikan dari pegawai', function () {
    $teknisi = createUserWithRole('teknisi');
    $pegawai = createUserWithRole('kasir');
    $admin = createUserWithRole('administrator');

    $this->actingAs($teknisi)->get('/api/ai/business-insight')->assertForbidden();
    $this->actingAs($teknisi)->get('/services/export')->assertForbidden();
    $this->actingAs($teknisi)->post('/services/import')->assertForbidden();

    $customer = Customer::create(['name' => 'Andi', 'phone' => '6281200009999']);
    $device = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'HP', 'model' => 'ProBook']);
    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261209-002',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti LCD',
        'status' => ServiceStatus::TAKEN,
        'final_cost' => 500000,
        'created_by' => $admin->id,
    ]);
    $warranty = Warranty::create([
        'warranty_code' => 'GAR-20261209-002',
        'service_order_id' => $order->id,
        'start_date' => today(),
        'end_date' => today()->addDays(30),
        'status' => WarrantyStatus::ACTIVE,
    ]);

    $this->actingAs($teknisi)
        ->put("/garansi/{$warranty->id}", ['status' => 'void', 'notes' => 'Coba void'])
        ->assertForbidden();

    $this->actingAs($teknisi)
        ->put("/services/{$order->id}", [
            'is_full_update' => true,
            'status' => ServiceStatus::TAKEN->value,
            'name' => 'Ubah Nama',
            'phone' => '081200009999',
            'complaint' => 'Ubah keluhan',
        ])
        ->assertForbidden();

    SparePart::create([
        'sku' => 'RAM-8GB-HPP',
        'name' => 'RAM 8GB DDR4',
        'purchase_price' => 234567,
        'selling_price' => 350000,
        'stock' => 5,
        'is_always_indent' => false,
    ]);

    $res = $this->actingAs($pegawai)->getJson('/api/spare-parts/search?q=RAM')->assertOk();
    expect($res->json('0'))->not->toHaveKey('purchase_price');
});

test('edit order TAKEN tidak menghapus transaksi Refund Garansi dan tidak mengaktifkan lagi garansi VOID', function () {
    $admin = createUserWithRole('administrator');
    $customer = Customer::create(['name' => 'Dedi', 'phone' => '6281211119999']);
    $device = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'Dell', 'model' => 'Inspiron']);

    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261209-010',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti baterai',
        'status' => ServiceStatus::TAKEN,
        'estimated_cost' => 400000,
        'final_cost' => 400000,
        'down_payment' => 0,
        'created_by' => $admin->id,
    ]);

    Transaction::create([
        'service_order_id' => $order->id,
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::FINAL_SERVICE,
        'amount' => 400000,
        'payment_method' => 'transfer',
        'notes' => 'Pelunasan Servis Nota: SRV-20261209-010',
        'transaction_date' => now(),
    ]);

    $warranty = Warranty::create([
        'warranty_code' => 'GAR-20261209-010',
        'service_order_id' => $order->id,
        'start_date' => today(),
        'end_date' => today()->addDays(30),
        'status' => WarrantyStatus::ACTIVE,
    ]);

    // Proses refund garansi -> mencatat kas keluar & VOID garansi
    $this->actingAs($admin)->post("/garansi/{$warranty->id}/refund", [
        'refund_amount' => 400000,
        'payment_method' => 'transfer',
        'notes' => 'Unit kambuh',
    ])->assertRedirect();

    expect($warranty->fresh()->status)->toBe(WarrantyStatus::VOID);

    // Edit penuh pada order TAKEN (misal perbaikan catatan)
    $this->actingAs($admin)->put("/services/{$order->id}", [
        'is_full_update' => true,
        'status' => ServiceStatus::TAKEN->value,
        'name' => 'Dedi Updated',
        'phone' => '6281211119999',
        'complaint' => 'Ganti baterai',
        'final_cost' => 400000,
        'warranty_days' => 30,
        'technician_notes' => 'Catatan tambahan',
        'send_wa' => false,
    ])->assertRedirect();

    // Transaksi Refund Garansi WAJIB tetap ada & garansi WAJIB tetap VOID
    expect(
        Transaction::where('service_order_id', $order->id)
            ->where('category', TransactionCategory::REFUND)
            ->exists()
    )->toBeTrue()
        ->and($warranty->fresh()->status)->toBe(WarrantyStatus::VOID);
});

test('POS menggabungkan duplikat sparepart di keranjang dan menolak jika total melebihi stok', function () {
    $pegawai = createUserWithRole('kasir');
    $part = SparePart::create([
        'sku' => 'SSD-DUP-01',
        'name' => 'SSD 512GB',
        'purchase_price' => 400000,
        'selling_price' => 600000,
        'stock' => 5,
        'is_always_indent' => false,
    ]);

    $this->actingAs($pegawai)->post('/sales/pos', [
        'cart_items' => [
            ['type' => 'sparepart', 'id' => $part->id, 'quantity' => 4],
            ['type' => 'sparepart', 'id' => $part->id, 'quantity' => 4],
        ],
        'discount' => 0,
        'paid_amount' => 4800000,
        'payment_method' => 'cash',
    ])->assertRedirect();

    expect($part->fresh()->stock)->toBe(5);
});

test('booking online selesai otomatis menerbitkan garansi dan command bookings:expire-stale melepas unit kedaluwarsa', function () {
    $pegawai = createUserWithRole('kasir');

    $laptop1 = Product::create([
        'slug' => 'laptop-booking-garansi',
        'name' => 'ThinkPad T14',
        'purchase_price' => 5000000,
        'selling_price' => 6500000,
        'warranty_days' => 30,
        'status' => ProductStatus::BOOKED,
    ]);

    $booking1 = OnlineBooking::create([
        'booking_number' => 'BKG-20261209-101',
        'product_id' => $laptop1->id,
        'customer_name' => 'Rian',
        'customer_phone' => '6281255551111',
        'status' => BookingStatus::CONFIRMED,
        'expires_at' => now()->addHours(12),
    ]);

    $this->actingAs($pegawai)->patch("/sales/online/{$booking1->id}/status", [
        'status' => 'success',
        'payment_method' => 'transfer',
        'discount' => 0,
    ])->assertRedirect();

    expect($laptop1->fresh()->status)->toBe(ProductStatus::SOLD)
        ->and(Warranty::whereNotNull('pos_transaction_id')->count())->toBe(1);

    // Uji command expire-stale
    $laptop2 = Product::create([
        'slug' => 'laptop-booking-expired',
        'name' => 'HP EliteBook 830',
        'purchase_price' => 4000000,
        'selling_price' => 5200000,
        'warranty_days' => 30,
        'status' => ProductStatus::BOOKED,
    ]);

    $booking2 = OnlineBooking::create([
        'booking_number' => 'BKG-20261209-102',
        'product_id' => $laptop2->id,
        'customer_name' => 'Nadia',
        'customer_phone' => '6281255552222',
        'status' => BookingStatus::PENDING,
        'expires_at' => now()->subHour(),
    ]);

    Artisan::call('bookings:expire-stale');

    expect($booking2->fresh()->status)->toBe(BookingStatus::CANCELLED)
        ->and($laptop2->fresh()->status)->toBe(ProductStatus::READY);
});

test('Mobile API v1 klaim garansi berhasil dan hapus servis mengembalikan stok sparepart', function () {
    $admin = createUserWithRole('administrator');
    Sanctum::actingAs($admin);

    $customer = Customer::create(['name' => 'Hendra', 'phone' => '6281288887777']);
    $device = $customer->devices()->create(['device_type' => 'Laptop', 'brand' => 'Acer', 'model' => 'Swift']);

    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261209-201',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti keyboard',
        'status' => ServiceStatus::TAKEN,
        'final_cost' => 300000,
        'created_by' => $admin->id,
    ]);

    $warranty = Warranty::create([
        'warranty_code' => 'GAR-20261209-201',
        'service_order_id' => $order->id,
        'start_date' => today(),
        'end_date' => today()->addDays(30),
        'status' => WarrantyStatus::ACTIVE,
    ]);

    // 1. Klaim garansi via API v1 (sebelumnya selalu 422 karena enum !== string)
    $this->postJson("/api/v1/warranties/{$warranty->id}/claim", [
        'complaint' => 'Tombol spasi macet lagi',
    ])->assertCreated();

    expect($warranty->fresh()->claim_count)->toBe(1);

    // 2. Hapus servis via API v1 wajib mengembalikan stok sparepart terpasang
    $part = SparePart::create([
        'sku' => 'FAN-API-01',
        'name' => 'Kipas CPU',
        'purchase_price' => 100000,
        'selling_price' => 180000,
        'stock' => 10,
        'is_always_indent' => false,
    ]);

    $openOrder = ServiceOrder::create([
        'order_number' => 'SRV-20261209-205',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti kipas',
        'status' => ServiceStatus::WAITING_CHECKING,
        'created_by' => $admin->id,
    ]);

    $this->postJson("/api/v1/services/{$openOrder->id}/spareparts", [
        'spare_part_id' => $part->id,
        'quantity' => 2,
    ])->assertOk();

    expect($part->fresh()->stock)->toBe(8);

    $this->deleteJson("/api/v1/services/{$openOrder->id}")->assertOk();

    expect($part->fresh()->stock)->toBe(10);
});
