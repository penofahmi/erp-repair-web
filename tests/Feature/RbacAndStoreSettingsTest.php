<?php

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\StoreSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

beforeEach(function () {
    foreach (['administrator', 'kasir', 'teknisi'] as $roleName) {
        Role::firstOrCreate(['name' => $roleName]);
    }
});

function makeRoleUser(string $role): User
{
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);

    return $user;
}

test('teknisi hanya bisa mengakses modul servis, kanban, garansi, dan baca inventaris', function () {
    $teknisi = makeRoleUser('teknisi');

    // Diizinkan
    $this->actingAs($teknisi)->get('/services')->assertOk();
    $this->actingAs($teknisi)->get('/kanban')->assertOk();
    $this->actingAs($teknisi)->get('/garansi')->assertOk();
    $this->actingAs($teknisi)->get('/inventory/products')->assertOk();
    $this->actingAs($teknisi)->get('/inventory/spareparts')->assertOk();

    // Ditolak (403 Forbidden)
    $this->actingAs($teknisi)->get('/sales/pos')->assertForbidden();
    $this->actingAs($teknisi)->get('/sales/online')->assertForbidden();
    $this->actingAs($teknisi)->get('/finance/cashflow')->assertForbidden();
    $this->actingAs($teknisi)->get('/finance/profit-loss')->assertForbidden();
    $this->actingAs($teknisi)->get('/customers')->assertForbidden();
    $this->actingAs($teknisi)->get('/pegawai')->assertForbidden();
    $this->actingAs($teknisi)->get('/settings/store')->assertForbidden();
    $this->actingAs($teknisi)->get('/sampah')->assertForbidden();
});

test('pegawai (kasir) bisa akses POS dan Arus Kas namun ditolak pada modul khusus administrator', function () {
    $pegawai = makeRoleUser('kasir');

    $laptop = Product::create([
        'slug' => 'laptop-rbac-test',
        'name' => 'Acer Swift 3',
        'purchase_price' => 4000000,
        'selling_price' => 5200000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    // Diizinkan
    $this->actingAs($pegawai)->get('/sales/pos')->assertOk();
    $this->actingAs($pegawai)->get('/sales/online')->assertOk();
    $this->actingAs($pegawai)->get('/finance/cashflow')->assertOk();
    $this->actingAs($pegawai)->get('/customers')->assertOk();

    // Ditolak (403 Forbidden)
    $this->actingAs($pegawai)->get('/finance/profit-loss')->assertForbidden();
    $this->actingAs($pegawai)->get('/pegawai')->assertForbidden();
    $this->actingAs($pegawai)->get('/settings/store')->assertForbidden();
    $this->actingAs($pegawai)->post('/settings/store', ['store_name' => 'Hack'])->assertForbidden();
    $this->actingAs($pegawai)->get('/sampah')->assertForbidden();
    $this->actingAs($pegawai)->delete("/inventory/products/{$laptop->id}")->assertForbidden();
});

test('administrator dapat memperbarui pengaturan toko, upload logo, dan menghapus logo beserta file fisiknya', function () {
    Storage::fake('public');
    $admin = makeRoleUser('administrator');

    StoreSetting::create(['store_name' => 'Toko Awal']);

    $logoFile = UploadedFile::fake()->image('logo-toko.png', 300, 300);

    $this->actingAs($admin)
        ->post('/settings/store', [
            'store_name' => 'Anugerah Computer Pro',
            'address' => 'Jl. Sepakat 2 No 79',
            'phone' => '+62 821-5485-3612',
            'logo' => $logoFile,
        ])
        ->assertRedirect();

    $store = StoreSetting::firstOrFail();
    expect($store->store_name)->toBe('Anugerah Computer Pro')
        ->and($store->logo_path)->not->toBeNull();

    $storedLogoRel = ltrim(str_replace('/storage/', '', $store->logo_path), '/');
    Storage::disk('public')->assertExists($storedLogoRel);

    // Hapus logo -> file fisik ikut terhapus & kolom menjadi null
    $this->actingAs($admin)
        ->post('/settings/store', [
            'store_name' => 'Anugerah Computer Pro',
            'remove_logo' => '1',
        ])
        ->assertRedirect();

    expect($store->fresh()->logo_path)->toBeNull();
    Storage::disk('public')->assertMissing($storedLogoRel);
});
