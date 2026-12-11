<?php

use App\Enums\ServiceStatus;
use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Enums\WarrantyStatus;
use App\Events\ServiceOrderCreated;
use App\Jobs\SendFinalReceiptPdf;
use App\Jobs\SendWaNotification;
use App\Listeners\GenerateReceiptPdf;
use App\Models\ServiceOrder;
use App\Models\SparePart;
use App\Models\Transaction;
use App\Models\User;
use App\Models\Warranty;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Http;
use Illuminate\Support\Facades\Queue;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    Queue::fake();
    Event::fake([ServiceOrderCreated::class]);

    foreach (['administrator', 'kasir', 'teknisi'] as $roleName) {
        Role::firstOrCreate(['name' => $roleName]);
    }
});

function makeStaff(string $role): User
{
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);

    return $user;
}

test('registrasi servis baru dengan DP mencatat transaksi DP dan memvalidasi batas DP', function () {
    $pegawai = makeStaff('kasir');

    // Gagal jika DP melebihi estimasi
    $this->actingAs($pegawai)
        ->post('/services', [
            'phone' => '081234567890',
            'name' => 'Budi Santoso',
            'device_type' => 'Laptop',
            'brand' => 'Asus',
            'model' => 'Vivobook 14',
            'complaint' => 'Mati total',
            'is_technician_on_site' => true,
            'is_unit_left_at_store' => true,
            'estimated_cost' => 300000,
            'down_payment' => 400000,
            'payment_method' => 'transfer',
            'send_wa' => false,
        ])
        ->assertSessionHasErrors('down_payment');

    // Gagal jika inden bawa pulang tapi tanpa DP
    $this->actingAs($pegawai)
        ->post('/services', [
            'phone' => '081234567890',
            'name' => 'Budi Santoso',
            'device_type' => 'Laptop',
            'brand' => 'Asus',
            'model' => 'Vivobook 14',
            'complaint' => 'Ganti keyboard inden',
            'is_technician_on_site' => true,
            'is_unit_left_at_store' => false,
            'estimated_cost' => 350000,
            'down_payment' => 0,
            'payment_method' => 'cash',
            'send_wa' => false,
        ])
        ->assertSessionHasErrors('down_payment');

    // Berhasil registrasi normal dengan DP Transfer
    $this->actingAs($pegawai)
        ->post('/services', [
            'phone' => '081234567890',
            'name' => 'Budi Santoso',
            'device_type' => 'Laptop',
            'brand' => 'Asus',
            'model' => 'Vivobook 14',
            'complaint' => 'Ganti LCD retak',
            'is_technician_on_site' => true,
            'is_unit_left_at_store' => true,
            'estimated_cost' => 500000,
            'down_payment' => 150000,
            'payment_method' => 'transfer',
            'send_wa' => false,
        ])
        ->assertRedirect();

    $order = ServiceOrder::firstOrFail();
    expect((float) $order->down_payment)->toBe(150000.0);

    $dpTx = Transaction::where('service_order_id', $order->id)
        ->where('category', TransactionCategory::DP_SERVICE)
        ->first();

    expect($dpTx)->not->toBeNull()
        ->and((float) $dpTx->amount)->toBe(150000.0)
        ->and($dpTx->payment_method)->toBe('transfer');
});

test('fast-track servis dan pelunasan menjaga metode bayar DP, catat pelunasan, dan terbitkan garansi', function () {
    $pegawai = makeStaff('kasir');
    $teknisi = makeStaff('teknisi');

    $this->actingAs($pegawai)->post('/services', [
        'phone' => '081299988877',
        'name' => 'Siti Aminah',
        'device_type' => 'Laptop',
        'brand' => 'Lenovo',
        'model' => 'ThinkPad X1',
        'complaint' => 'Tidak mau charge',
        'is_technician_on_site' => true,
        'is_unit_left_at_store' => true,
        'estimated_cost' => 500000,
        'down_payment' => 150000,
        'payment_method' => 'transfer',
        'send_wa' => false,
    ])->assertRedirect();

    $order = ServiceOrder::firstOrFail();

    // Pegawai tidak boleh loncat langsung ke TAKEN (Two-Step Financial Gate)
    $this->actingAs($pegawai)
        ->put("/services/{$order->id}", [
            'status' => ServiceStatus::TAKEN->value,
            'final_cost' => 500000,
            'payment_method' => 'cash',
            'send_wa' => false,
        ])
        ->assertSessionHasErrors('status');

    // Fast-Track ke COMPLETED dengan menunjuk teknisi
    $this->actingAs($pegawai)
        ->put("/services/{$order->id}", [
            'status' => ServiceStatus::COMPLETED->value,
            'technician_id' => $teknisi->id,
            'final_cost' => 500000,
            'warranty_days' => 30,
            'technician_notes' => 'Ganti IC charging selesai',
            'send_wa' => false,
        ])
        ->assertRedirect();

    $order->refresh();
    expect($order->status)->toBe(ServiceStatus::COMPLETED)
        ->and($order->technician_id)->toBe($teknisi->id);

    // Serahkan & Lunas (TAKEN) dengan metode bayar TUNAI (cash)
    $this->actingAs($pegawai)
        ->put("/services/{$order->id}", [
            'status' => ServiceStatus::TAKEN->value,
            'final_cost' => 500000,
            'warranty_days' => 30,
            'payment_method' => 'cash',
            'send_wa' => false,
        ])
        ->assertRedirect();

    $order->refresh();
    expect($order->status)->toBe(ServiceStatus::TAKEN);

    // Metode bayar DP hari pertama wajib tetap 'transfer', tidak tertimpa 'cash'
    $dpTx = Transaction::where('service_order_id', $order->id)
        ->where('category', TransactionCategory::DP_SERVICE)
        ->firstOrFail();
    expect($dpTx->payment_method)->toBe('transfer');

    // Pelunasan = 500.000 - 150.000 = 350.000 tunai
    $finalTx = Transaction::where('service_order_id', $order->id)
        ->where('category', TransactionCategory::FINAL_SERVICE)
        ->firstOrFail();
    expect((float) $finalTx->amount)->toBe(350000.0)
        ->and($finalTx->payment_method)->toBe('cash');

    // Kartu garansi otomatis terbit
    $warranty = Warranty::where('service_order_id', $order->id)->first();
    expect($warranty)->not->toBeNull()
        ->and($warranty->status)->toBe(WarrantyStatus::ACTIVE);
});

test('kelebihan bayar DP otomatis mencatat kas keluar REFUND saat unit diambil (TAKEN)', function () {
    $admin = makeStaff('administrator');

    $this->actingAs($admin)->post('/services', [
        'phone' => '081311223344',
        'name' => 'Andi Wijaya',
        'device_type' => 'Laptop',
        'brand' => 'HP',
        'model' => 'Pavilion',
        'complaint' => 'Servis ringan',
        'is_technician_on_site' => true,
        'is_unit_left_at_store' => true,
        'estimated_cost' => 300000,
        'down_payment' => 300000,
        'payment_method' => 'transfer',
        'send_wa' => false,
    ])->assertRedirect();

    $order = ServiceOrder::firstOrFail();

    // Biaya akhir turun jadi 200.000 (lebih murah dari DP 300.000)
    $this->actingAs($admin)->put("/services/{$order->id}", [
        'status' => ServiceStatus::COMPLETED->value,
        'final_cost' => 200000,
        'warranty_days' => 14,
        'send_wa' => false,
    ])->assertRedirect();

    $this->actingAs($admin)->put("/services/{$order->id}", [
        'status' => ServiceStatus::TAKEN->value,
        'final_cost' => 200000,
        'payment_method' => 'cash',
        'send_wa' => false,
    ])->assertRedirect();

    $refundTx = Transaction::where('service_order_id', $order->id)
        ->where('category', TransactionCategory::REFUND)
        ->where('type', TransactionType::EXPENSE)
        ->first();

    expect($refundTx)->not->toBeNull()
        ->and((float) $refundTx->amount)->toBe(100000.0);
});

test('pembatalan servis memblokir RETURNED jika sparepart masih terpasang dan mencatat refund secara cash-basis', function () {
    $admin = makeStaff('administrator');

    $part = SparePart::create([
        'sku' => 'SSD-256-TEST',
        'name' => 'SSD NVMe 256GB',
        'purchase_price' => 250000,
        'selling_price' => 400000,
        'stock' => 5,
        'is_always_indent' => false,
    ]);

    $this->actingAs($admin)->post('/services', [
        'phone' => '081355667788',
        'name' => 'Rina Kartika',
        'device_type' => 'Laptop',
        'brand' => 'Acer',
        'model' => 'Aspire 5',
        'complaint' => 'Upgrade SSD & cek board',
        'is_technician_on_site' => true,
        'is_unit_left_at_store' => true,
        'estimated_cost' => 500000,
        'down_payment' => 200000,
        'payment_method' => 'cash',
        'send_wa' => false,
    ])->assertRedirect();

    $order = ServiceOrder::firstOrFail();

    // Pasang sparepart -> stok berkurang jadi 4
    $this->actingAs($admin)
        ->post("/services/{$order->id}/spareparts", [
            'spare_part_id' => $part->id,
            'quantity' => 1,
        ])
        ->assertRedirect();

    expect($part->fresh()->stock)->toBe(4);

    // Ubah ke CANCELLED -> BELUM mencatat transaksi REFUND (Cash-Basis)
    $this->actingAs($admin)
        ->put("/services/{$order->id}", [
            'status' => ServiceStatus::CANCELLED->value,
            'final_cost' => 50000,
            'send_wa' => false,
        ])
        ->assertRedirect();

    expect(
        Transaction::where('service_order_id', $order->id)
            ->where('category', TransactionCategory::REFUND)
            ->exists()
    )->toBeFalse();

    // Coba RETURNED saat sparepart masih terpasang -> HARUS DITOLAK
    $this->actingAs($admin)
        ->put("/services/{$order->id}", [
            'status' => ServiceStatus::RETURNED->value,
            'final_cost' => 50000,
            'refund_amount' => 150000,
            'payment_method' => 'cash',
            'send_wa' => false,
        ])
        ->assertSessionHasErrors('status');

    // Copot sparepart -> stok kembali ke 5
    $pivotId = $order->spareParts()->firstOrFail()->pivot->id;
    $this->actingAs($admin)
        ->delete("/services/{$order->id}/spareparts/{$pivotId}")
        ->assertRedirect();

    expect($part->fresh()->stock)->toBe(5);

    // Sekarang RETURNED berhasil & mencatat REFUND Rp 150.000
    $this->actingAs($admin)
        ->put("/services/{$order->id}", [
            'status' => ServiceStatus::RETURNED->value,
            'final_cost' => 50000,
            'refund_amount' => 150000,
            'payment_method' => 'cash',
            'send_wa' => false,
        ])
        ->assertRedirect();

    $refundTx = Transaction::where('service_order_id', $order->id)
        ->where('category', TransactionCategory::REFUND)
        ->first();

    expect($order->fresh()->status)->toBe(ServiceStatus::RETURNED)
        ->and($refundTx)->not->toBeNull()
        ->and((float) $refundTx->amount)->toBe(150000.0);
});

test('alur kirim WA dan non-WA pada registrasi servis, penawaran, selesai, dan serah terima berjalan akurat + fallback teks jika PDF gagal', function () {
    Storage::fake('public');
    $pegawai = makeStaff('kasir');

    // 1. Registrasi dengan send_wa = true -> Event ServiceOrderCreated membawa sendWa = true & appBaseUrl
    $this->actingAs($pegawai)->post('/services', [
        'phone' => '081233445566',
        'name' => 'Dewi Lestari',
        'device_type' => 'Laptop',
        'brand' => 'Lenovo',
        'model' => 'Yoga 7',
        'complaint' => 'Layar berkedip',
        'send_wa' => true,
    ])->assertRedirect();

    Event::assertDispatched(ServiceOrderCreated::class, function (ServiceOrderCreated $event) {
        return $event->sendWa === true && ! empty($event->appBaseUrl);
    });

    $order = ServiceOrder::firstOrFail();

    // 2. Uji listener GenerateReceiptPdf dengan sendWa = true (sukses kirim PDF dokumen)
    //    lalu langkah 3 menguji fallback teks otomatis saat endpoint /send-document Baileys gagal (HTTP 500)
    Http::fake([
        '*/send-document' => Http::sequence()
            ->push(['status' => true, 'messageId' => 'MSG-DOC-1'], 200)
            ->push(['error' => 'fetch failed'], 500),
        '*/send-message' => Http::response(['status' => true, 'messageId' => 'MSG-TXT-1'], 200),
    ]);

    (new GenerateReceiptPdf)->handle(new ServiceOrderCreated($order, true, 'http://127.0.0.1:8000'));

    Storage::disk('public')->assertExists("documents/receipts/nota-{$order->order_number}.pdf");
    Http::assertSent(fn ($req) => str_ends_with($req->url(), '/send-document')
        && str_starts_with((string) $req['document'], 'http://127.0.0.1:8000/')
        && str_contains((string) $req['caption'], $order->order_number));

    // 3. Uji fallback teks otomatis jika endpoint /send-document Baileys gagal (HTTP 500)
    (new GenerateReceiptPdf)->handle(new ServiceOrderCreated($order, true, 'http://127.0.0.1:8000'));

    Http::assertSent(fn ($req) => str_ends_with($req->url(), '/send-message')
        && str_contains((string) $req['message'], $order->order_number));

    // 4. Uji listener GenerateReceiptPdf dengan sendWa = false -> PDF tetap tersimpan, TIDAK mengirim HTTP ke WA
    Http::clearResolvedInstances();
    Http::fake();
    (new GenerateReceiptPdf)->handle(new ServiceOrderCreated($order, false, 'http://127.0.0.1:8000'));
    Http::assertNothingSent();

    // 5. Transisi ke waiting_approval dengan send_wa = true -> dispatch SendWaNotification('offer')
    $this->actingAs($pegawai)->put("/services/{$order->id}", [
        'status' => ServiceStatus::WAITING_APPROVAL->value,
        'estimated_cost' => 450000,
        'send_wa' => true,
    ])->assertRedirect();

    Queue::assertPushed(SendWaNotification::class, fn ($job) => $job->type === 'offer');

    // 6. Transisi ke completed dengan send_wa = false -> TIDAK dispatch SendWaNotification('update')
    $this->actingAs($pegawai)->put("/services/{$order->id}", [
        'status' => ServiceStatus::COMPLETED->value,
        'final_cost' => 450000,
        'send_wa' => false,
    ])->assertRedirect();

    Queue::assertNotPushed(SendWaNotification::class, fn ($job) => $job->type === 'update');

    // 7. Transisi ke taken dengan send_wa = true -> dispatch SendFinalReceiptPdf dengan sendWa = true
    $this->actingAs($pegawai)->put("/services/{$order->id}", [
        'status' => ServiceStatus::TAKEN->value,
        'final_cost' => 450000,
        'warranty_days' => 30,
        'payment_method' => 'cash',
        'send_wa' => true,
    ])->assertRedirect();

    Queue::assertPushed(SendFinalReceiptPdf::class, fn ($job) => $job->sendWa === true && ! empty($job->appBaseUrl));
});

test('registrasi servis pelanggan lama mendukung pilihan perangkat lama maupun new_device serta pencarian HP ternormalisasi', function () {
    $pegawai = makeStaff('kasir');

    // Buat pelanggan lama beserta 1 perangkat
    $this->actingAs($pegawai)->post('/services', [
        'phone' => '081244556677',
        'name' => 'Hendra Gunawan',
        'device_type' => 'Laptop',
        'brand' => 'Dell',
        'model' => 'Latitude 5420',
        'complaint' => 'Ganti baterai',
        'send_wa' => false,
    ])->assertRedirect();

    $firstOrder = ServiceOrder::firstOrFail();

    // Cari pelanggan memakai format 0812... maupun 62812...
    $this->actingAs($pegawai)
        ->getJson('/api/search-customer?phone=08124455')
        ->assertOk()
        ->assertJsonFragment(['name' => 'Hendra Gunawan']);

    // Daftar servis lagi dengan customer_id lama & device_id = 'new_device' (harus lolos validasi, bukan error 422!)
    $this->actingAs($pegawai)->post('/services', [
        'phone' => '6281244556677',
        'name' => 'Hendra Gunawan',
        'customer_id' => $firstOrder->customer_id,
        'device_id' => 'new_device',
        'device_type' => 'Printer',
        'brand' => 'Epson',
        'model' => 'L3210',
        'complaint' => 'Tinta mampet',
        'send_wa' => false,
    ])->assertRedirect()->assertSessionHasNoErrors();

    // Daftar servis lagi memilih device_id lama langsung
    $this->actingAs($pegawai)->post('/services', [
        'phone' => '6281244556677',
        'name' => 'Hendra Gunawan',
        'customer_id' => $firstOrder->customer_id,
        'device_id' => $firstOrder->device_id,
        'complaint' => 'Upgrade RAM',
        'send_wa' => false,
    ])->assertRedirect()->assertSessionHasNoErrors();

    expect(ServiceOrder::where('customer_id', $firstOrder->customer_id)->count())->toBe(3);
});
