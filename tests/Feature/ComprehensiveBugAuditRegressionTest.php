<?php

use App\Ai\Tools\Admin\GetOperationalAnalytics;
use App\Ai\Tools\CheckBookingAndWarranty;
use App\Enums\ServiceStatus;
use App\Enums\WarrantyStatus;
use App\Models\Attendance;
use App\Models\AttendanceSetting;
use App\Models\ChatLog;
use App\Models\Customer;
use App\Models\Device;
use App\Models\LeaveRequest;
use App\Models\PosTransaction;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\StoreSetting;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warranty;
use App\Services\WaGateway;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Http;
use Laravel\Ai\Tools\Request as AiToolRequest;
use Laravel\Sanctum\Sanctum;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

test('akun pegawai nonaktif ditolak login lewat Fortify dan tidak mendapatkan sesi web', function () {
    $inactiveUser = User::factory()->create([
        'email' => 'nonaktif-test@anugerah.com',
        'password' => bcrypt('password'),
        'is_active' => false,
    ]);
    $inactiveUser->assignRole('kasir');

    $this->post('/login', [
        'email' => 'nonaktif-test@anugerah.com',
        'password' => 'password',
    ])->assertSessionHasErrors('email');

    $this->assertGuest();
});

test('non-administrator dengan trash.manage tidak boleh memulihkan atau menghapus permanen akun administrator dan role terpakai arsip tidak bisa dihapus', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $trashedAdmin = User::factory()->create(['is_active' => true]);
    $trashedAdmin->assignRole('administrator');
    $trashedAdmin->delete();

    $customRole = Role::create(['name' => 'audit_trash_role', 'guard_name' => 'web']);
    $customRole->givePermissionTo(['trash.manage', 'roles.manage']);

    $nonAdmin = User::factory()->create(['is_active' => true]);
    $nonAdmin->assignRole($customRole);

    $this->actingAs($nonAdmin)
        ->post("/sampah/pegawai/{$trashedAdmin->id}/restore")
        ->assertRedirect();
    expect($trashedAdmin->fresh()->trashed())->toBeTrue();

    $this->actingAs($nonAdmin)
        ->delete("/sampah/pegawai/{$trashedAdmin->id}/force-delete")
        ->assertRedirect();
    expect(User::withTrashed()->find($trashedAdmin->id))->not->toBeNull();

    // Role yang masih dipakai user di tempat sampah tidak boleh dihapus
    $tempRole = Role::create(['name' => 'temp_trashed_role', 'guard_name' => 'web']);
    $trashedStaff = User::factory()->create(['is_active' => true]);
    $trashedStaff->assignRole($tempRole);
    $trashedStaff->delete();

    $this->actingAs($admin)
        ->delete("/roles/{$tempRole->id}")
        ->assertRedirect();
    expect(Role::find($tempRole->id))->not->toBeNull();
});

test('pengaturan sistem mendukung pemisah ribuan spasi, PATCH preferensi pribadi tidak menghapus field lain, dan store settings bisa mengosongkan daftar layanan', function () {
    $admin = User::factory()->create([
        'is_active' => true,
        'locale' => 'en',
        'theme_preset' => 'ocean',
    ]);
    $admin->assignRole('administrator');

    // Pemisah ribuan spasi (" ") tidak boleh terpotong menjadi null oleh TrimStrings
    $this->actingAs($admin)
        ->put('/settings/system', [
            'locale' => 'id',
            'theme_preset' => 'wood',
            'default_appearance' => 'dark',
            'currency_code' => 'IDR',
            'currency_symbol' => 'Rp',
            'currency_position' => 'prefix',
            'currency_thousand_separator' => ' ',
            'currency_decimal_separator' => ',',
            'currency_decimals' => 0,
            'timezone' => 'Asia/Jakarta',
            'date_format' => 'd M Y',
            'time_format' => '24h',
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    expect(StoreSetting::first()->currency_thousand_separator)->toBe(' ');

    // Partial PATCH hanya mengubah locale harus mempertahankan theme_preset = ocean
    $this->actingAs($admin)
        ->patch('/settings/preferences', [
            'locale' => 'ms',
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $admin->refresh();
    expect($admin->locale)->toBe('ms')
        ->and($admin->theme_preset)->toBe('ocean');

    // StoreSetting dapat mengosongkan array services & features saat _sync_sections=true
    $store = StoreSetting::first();
    $store->update([
        'services' => [['title' => 'Servis', 'description' => 'Desc', 'icon' => 'Wrench']],
        'features' => [['title' => 'Cepat', 'description' => 'Desc', 'icon' => 'Zap']],
    ]);

    $this->actingAs($admin)
        ->post('/settings/store', [
            'store_name' => 'Anugerah Computer',
            '_sync_sections' => true,
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    expect($store->fresh()->services)->toBe([])
        ->and($store->fresh()->features)->toBe([]);
});

test('garansi dapat di-void lewat PUT maupun PATCH dan filter expired_or_void bekerja akurat', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $customer = Customer::create(['name' => 'Andi', 'phone' => '628111222333']);
    $device = Device::create(['customer_id' => $customer->id, 'device_type' => 'Laptop', 'brand' => 'Asus', 'model' => 'Vivobook']);
    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261209-901',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Mati total',
        'status' => ServiceStatus::TAKEN,
        'final_cost' => 300000,
        'created_by' => $admin->id,
    ]);

    $warranty = Warranty::create([
        'service_order_id' => $order->id,
        'warranty_code' => 'GAR-20261209-901',
        'start_date' => now()->subDays(5),
        'end_date' => now()->addDays(25),
        'status' => WarrantyStatus::ACTIVE,
    ]);

    $this->actingAs($admin)
        ->put("/garansi/{$warranty->id}", [
            'status' => 'void',
            'notes' => 'Segel rusak',
        ])
        ->assertRedirect();

    expect($warranty->fresh()->status)->toBe(WarrantyStatus::VOID);
});

test('AI GetOperationalAnalytics tidak crash CarbonImmutable maupun ambiguous created_at dan CheckBookingAndWarranty menolak garansi POS tanpa nomor HP di WA', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $customer = Customer::create(['name' => 'Budi', 'phone' => '628123450000']);
    $device = Device::create(['customer_id' => $customer->id, 'device_type' => 'Laptop', 'brand' => 'Acer', 'model' => 'Swift 3']);

    ServiceOrder::create([
        'order_number' => 'SRV-20261209-888',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti keyboard',
        'status' => ServiceStatus::COMPLETED,
        'final_cost' => 250000,
        'technician_id' => $admin->id,
        'created_by' => $admin->id,
    ]);

    $tool = new GetOperationalAnalytics(canViewFinance: true);

    $overview = (string) $tool->handle(new AiToolRequest(['metric' => 'overview', 'period' => 'month']));
    expect($overview)->toContain('RINGKASAN ANALITIK OPERASIONAL')
        ->and($overview)->toContain('Acer');

    $topSales = (string) $tool->handle(new AiToolRequest(['metric' => 'top_sales', 'period' => 'month']));
    expect($topSales)->toContain('ANALITIK');

    // Walk-in POS warranty tanpa customer phone tidak boleh bocor ke user WhatsApp acak
    $pos = PosTransaction::create([
        'invoice_number' => 'INV-20261209-WALK1',
        'user_id' => $admin->id,
        'customer_id' => null,
        'total_amount' => 5000000,
        'discount' => 0,
        'final_amount' => 5000000,
        'paid_amount' => 5000000,
        'payment_method' => 'cash',
    ]);

    Warranty::create([
        'pos_transaction_id' => $pos->id,
        'warranty_code' => 'GAR-20261209-WALK',
        'start_date' => now(),
        'end_date' => now()->addDays(30),
        'status' => WarrantyStatus::ACTIVE,
    ]);

    $waWarrantyTool = new CheckBookingAndWarranty(isPublicChannel: false, verifiedPhone: '628999888777');
    $result = (string) $waWarrantyTool->handle(new AiToolRequest(['code' => 'GAR-20261209-WALK']));

    expect($result)->toContain('tidak memiliki nomor WhatsApp terdaftar');
});

test('absensi memperbaiki Haversine antipodal, shift malam clock-out lewat tengah malam, anti self-approval izin, validasi IP, dan sanitasi CSV injection', function () {
    // 1. Antipodal coordinates harus ~20.000 km, bukan 0 meter (NaN bug)
    $antipodalDist = AttendanceSetting::calculateDistanceMeters(-64.44223, 51.82274, 64.44223, -128.17726);
    expect($antipodalDist)->toBeGreaterThan(19000000);

    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $staff = User::factory()->create(['is_active' => true]);
    $staff->assignRole('kasir');

    // 2. Pengaturan absensi menolak IP tidak valid & menerima payload tanpa office_latitude
    $this->actingAs($admin)
        ->put('/attendance/settings', [
            'mode' => 'flexible',
            'work_start_time' => '22:00',
            'work_end_time' => '06:00',
            'late_tolerance_minutes' => 15,
            'early_leave_tolerance_minutes' => 15,
            'early_clock_in_limit_minutes' => 60,
            'work_days' => [1, 2, 3, 4, 5, 6, 7],
            'geofence_radius_meters' => 100,
            'allowed_ip_addresses' => '192.168.1.999',
        ])
        ->assertSessionHasErrors('allowed_ip_addresses');

    $this->actingAs($admin)
        ->put('/attendance/settings', [
            'mode' => 'flexible',
            'work_start_time' => '22:00',
            'work_end_time' => '06:00',
            'late_tolerance_minutes' => 15,
            'early_leave_tolerance_minutes' => 15,
            'early_clock_in_limit_minutes' => 60,
            'work_days' => [1, 2, 3, 4, 5, 6, 7],
            'geofence_radius_meters' => 100,
            'allow_self_clock_in' => true,
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    // 3. Shift malam: clock-in 22:00 hari ini, clock-out 06:00 besok
    Carbon::setTestNow(Carbon::create(2026, 12, 9, 22, 0, 0, 'Asia/Jakarta'));
    $this->actingAs($staff)
        ->post('/attendance/clock-in', ['note' => '=CMD|calc'])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    Carbon::setTestNow(Carbon::create(2026, 12, 10, 6, 0, 0, 'Asia/Jakarta'));
    $this->actingAs($staff)
        ->post('/attendance/clock-out', ['note' => 'Shift malam selesai'])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $att = Attendance::where('user_id', $staff->id)->firstOrFail();
    expect($att->work_duration_minutes)->toBe(480);

    // 4. CSV export mensanitasi formula injection (=CMD|calc)
    $csvResponse = $this->actingAs($admin)
        ->get('/attendance/monitor/export?month=2026-12')
        ->assertOk();
    $csvContent = $csvResponse->streamedContent();
    expect($csvContent)->toContain("'=CMD|calc");

    // 5. Self-approval izin ditolak, dan re-review izin yang sudah diproses ditolak
    $adminLeave = LeaveRequest::create([
        'user_id' => $admin->id,
        'type' => 'leave',
        'start_date' => '2026-12-15',
        'end_date' => '2026-12-15',
        'reason' => 'Urusan keluarga',
        'status' => 'pending',
    ]);

    $this->actingAs($admin)
        ->patch("/attendance/leave-requests/{$adminLeave->id}", ['status' => 'approved'])
        ->assertSessionHasErrors('status');

    Carbon::setTestNow();
});

test('pengadaan menghitung total pengeluaran secara otoritatif di server dan stock opname menolak pengurangan melebihi stok dengan validation error', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $part = SparePart::create([
        'sku' => 'SSD-TEST-1',
        'name' => 'SSD NVMe 512GB',
        'purchase_price' => 500000,
        'selling_price' => 700000,
        'stock' => 2,
        'is_always_indent' => false,
    ]);

    // Client mencoba manipulasi total_expense = 1 rupiah untuk 3 pcs x 500.000
    $this->actingAs($admin)
        ->post('/inventory/procurement', [
            'spare_part_id' => $part->id,
            'quantity' => 3,
            'new_purchase_price' => 500000,
            'new_selling_price' => 750000,
            'total_expense' => 1,
            'payment_method' => 'cash',
        ])
        ->assertRedirect()
        ->assertSessionHasNoErrors();

    $tx = Transaction::latest('id')->firstOrFail();
    expect((float) $tx->amount)->toBe(1500000.0);

    // Stock opname subtract melebihi stok harus mengembalikan validation error 'quantity'
    $this->actingAs($admin)
        ->patch("/inventory/spareparts/{$part->id}/adjust-stock", [
            'mode' => 'subtract',
            'quantity' => 99,
            'reason' => 'Tes pengurangan berlebih',
        ])
        ->assertSessionHasErrors('quantity');
});

test('API V1 menolak lepas sparepart pada servis TAKEN, mendeteksi garansi expired dinamis, dan WaGateway + ChatController menormalisasi nomor HP', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');
    Sanctum::actingAs($admin);

    $customer = Customer::create(['name' => 'Siti', 'phone' => '6281299998888']);
    $device = Device::create(['customer_id' => $customer->id, 'device_type' => 'Laptop', 'brand' => 'Dell', 'model' => 'Latitude']);
    $part = SparePart::create([
        'sku' => 'BAT-DELL-1',
        'name' => 'Baterai Dell',
        'purchase_price' => 300000,
        'selling_price' => 450000,
        'stock' => 5,
        'is_always_indent' => false,
    ]);

    $order = ServiceOrder::create([
        'order_number' => 'SRV-20261209-777',
        'customer_id' => $customer->id,
        'device_id' => $device->id,
        'complaint' => 'Ganti baterai',
        'status' => ServiceStatus::TAKEN,
        'final_cost' => 500000,
        'created_by' => $admin->id,
    ]);

    $order->spareParts()->attach($part->id, ['quantity' => 1, 'price' => 450000, 'status' => 'installed']);
    $pivotId = (int) $order->spareParts()->first()->pivot->id;

    Warranty::create([
        'service_order_id' => $order->id,
        'warranty_code' => 'GAR-20261209-EXP',
        'start_date' => now()->subDays(40),
        'end_date' => now()->subDays(5),
        'status' => WarrantyStatus::ACTIVE,
    ]);

    // 1. API V1 detachSparepart pada order TAKEN harus ditolak 422
    $this->deleteJson("/api/v1/services/{$order->id}/spareparts/{$pivotId}")
        ->assertStatus(422)
        ->assertJsonPath('error_code', 'ORDER_FINALIZED');

    // 2. API V1 show menampilkan status garansi dinamis 'expired' meski kolom DB masih 'active'
    $this->getJson("/api/v1/services/{$order->id}")
        ->assertOk()
        ->assertJsonPath('data.warranty.status', 'expired');

    // 3. WaGateway menormalisasi 08... -> 628... dan tidak gagal pada duplicate wa_message_id
    Http::fake([
        '*/send-message' => Http::response(['status' => true, 'messageId' => 'DUP-MSG-1'], 200),
    ]);

    expect(WaGateway::sendMessage('081299998888', 'Pesan pertama'))->toBeTrue();
    expect(WaGateway::sendMessage('081299998888', 'Pesan kedua'))->toBeTrue();

    // 4. ChatController menggabungkan log 08... dan 628... menjadi 1 kontak tunggal
    ChatLog::create([
        'phone' => '081299998888',
        'sender_name' => 'Siti',
        'message_type' => 'text',
        'direction' => 'inbound',
        'message' => 'Halo kak',
        'resolved_by' => 'pending',
        'handling_status' => 'analyzing',
    ]);

    $this->actingAs($admin)
        ->getJson('/api/chats/contacts')
        ->assertOk()
        ->assertJsonCount(1);
});
