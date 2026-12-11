<?php

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\SparePart;
use App\Models\User;
use App\Support\Permissions;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Support\Facades\Hash;
use Inertia\Testing\AssertableInertia as Assert;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

uses(RefreshDatabase::class);

function makeUserWithRole(string $roleName): User
{
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($roleName);

    return $user;
}

test('administrator dapat membuka halaman manajemen role beserta katalog permission lengkap', function () {
    $admin = makeUserWithRole('administrator');

    $this->actingAs($admin)
        ->get('/roles')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('roles/index')
            ->has('roles', 3)
            ->has('permissionGroups', count(Permissions::grouped()))
            ->where('totalPermissions', count(Permissions::allNames()))
        );
});

test('administrator dapat membuat role kustom, menugaskannya ke pegawai, dan hak akses bekerja per fitur', function () {
    $admin = makeUserWithRole('administrator');

    // Buat role baru "Kepala Gudang" dengan izin khusus inventaris & stock opname
    $this->actingAs($admin)
        ->post('/roles', [
            'name' => 'Kepala Gudang',
            'permissions' => [
                'dashboard.view',
                'inventory.products.view',
                'inventory.products.manage',
                'inventory.spareparts.view',
                'inventory.spareparts.adjust_stock',
                'inventory.view_cost_price',
            ],
        ])
        ->assertRedirect();

    $customRole = Role::where('name', 'kepala_gudang')->first();
    expect($customRole)->not->toBeNull()
        ->and($customRole->permissions->pluck('name')->all())->toContain('inventory.spareparts.adjust_stock')
        ->and($customRole->permissions->pluck('name')->all())->not->toContain('sales.pos');

    // Daftarkan pegawai baru dengan role kustom kepala_gudang
    $this->actingAs($admin)
        ->post('/pegawai', [
            'name' => 'Budi Gudang',
            'email' => 'gudang@anugerah.test',
            'phone_number' => '081234567890',
            'role' => 'kepala_gudang',
        ])
        ->assertRedirect();

    $gudangUser = User::where('email', 'gudang@anugerah.test')->firstOrFail();
    expect($gudangUser->hasRole('kepala_gudang'))->toBeTrue();

    $product = Product::create([
        'slug' => 'thinkpad-gudang-test',
        'name' => 'ThinkPad T490',
        'purchase_price' => 3500000,
        'selling_price' => 4500000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    $part = SparePart::create([
        'sku' => 'RAM-8GB-TEST',
        'name' => 'RAM DDR4 8GB',
        'stock' => 10,
        'purchase_price' => 250000,
        'selling_price' => 380000,
    ]);

    // Akses yang DIIZINKAN untuk role kepala_gudang
    $this->actingAs($gudangUser)->get('/inventory/products')->assertOk();
    $this->actingAs($gudangUser)->get('/inventory/spareparts')->assertOk();
    $this->actingAs($gudangUser)
        ->patch("/inventory/spareparts/{$part->id}/adjust-stock", [
            'mode' => 'set',
            'quantity' => 8,
            'reason' => 'Opname fisik rak A',
        ])
        ->assertRedirect();

    expect($part->fresh()->stock)->toBe(8);

    // Akses yang DITOLAK (403 Forbidden) untuk role kepala_gudang
    $this->actingAs($gudangUser)->get('/sales/pos')->assertForbidden();
    $this->actingAs($gudangUser)->get('/finance/cashflow')->assertForbidden();
    $this->actingAs($gudangUser)->get('/pegawai')->assertForbidden();
    $this->actingAs($gudangUser)->get('/roles')->assertForbidden();
    $this->actingAs($gudangUser)->delete("/inventory/products/{$product->id}")->assertForbidden();
});

test('mengubah hak akses role bawaan (teknisi) secara dinamis langsung menambah atau mencabut akses modul', function () {
    $admin = makeUserWithRole('administrator');
    $teknisi = makeUserWithRole('teknisi');
    $teknisiRole = Role::where('name', 'teknisi')->firstOrFail();

    // Sebelum diubah: teknisi tidak bisa akses POS, tapi bisa terima servis
    $this->actingAs($teknisi)->get('/sales/pos')->assertForbidden();

    // Edit role teknisi: tambahkan sales.pos dan cabut services.create
    $updatedPermissions = array_values(array_diff(
        Permissions::defaultRolePermissions()['teknisi'],
        ['services.create']
    ));
    $updatedPermissions[] = 'sales.pos';

    $this->actingAs($admin)
        ->put("/roles/{$teknisiRole->id}", [
            'name' => 'teknisi',
            'permissions' => $updatedPermissions,
        ])
        ->assertRedirect();

    app(PermissionRegistrar::class)->forgetCachedPermissions();
    $teknisi->refresh();

    // Setelah diubah: teknisi sekarang bisa akses POS, tapi ditolak saat membuat servis baru
    $this->actingAs($teknisi)->get('/sales/pos')->assertOk();
    $this->actingAs($teknisi)
        ->post('/services', [
            'customer_name' => 'Test Pelanggan',
            'customer_phone' => '081299998888',
            'device_brand' => 'Asus',
            'device_model' => 'X441',
            'complaint' => 'Mati total',
        ])
        ->assertForbidden();
});

test('hanya administrator yang terkunci; role starter (kasir & teknisi) bebas diubah nama, izin, dan dihapus jika tidak dipakai', function () {
    $admin = makeUserWithRole('administrator');
    $adminRole = Role::where('name', 'administrator')->firstOrFail();
    $kasirRole = Role::where('name', 'kasir')->firstOrFail();
    $teknisiRole = Role::where('name', 'teknisi')->firstOrFail();

    // Halaman penuh create & edit role dapat diakses
    $this->actingAs($admin)
        ->get('/roles/create')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('roles/form')->where('mode', 'create'));

    $this->actingAs($admin)
        ->get("/roles/{$kasirRole->id}/edit")
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('roles/form')->where('mode', 'edit'));

    // Role administrator tidak boleh diubah hak aksesnya maupun dihapus
    $this->actingAs($admin)
        ->put("/roles/{$adminRole->id}", [
            'name' => 'administrator',
            'permissions' => ['dashboard.view'],
        ])
        ->assertRedirect();

    expect($adminRole->fresh()->permissions()->count())
        ->toBe(count(Permissions::allNames()));

    $this->actingAs($admin)
        ->delete("/roles/{$adminRole->id}")
        ->assertRedirect();

    expect(Role::where('name', 'administrator')->exists())->toBeTrue();

    // Role starter 'kasir' DAPAT diubah nama & deskripsinya
    $this->actingAs($admin)
        ->put("/roles/{$kasirRole->id}", [
            'name' => 'Kasir Frontdesk',
            'description' => 'Kasir utama operasional toko',
            'permissions' => ['dashboard.view', 'sales.pos'],
        ])
        ->assertRedirect('/roles');

    expect($kasirRole->fresh()->name)->toBe('kasir_frontdesk')
        ->and($kasirRole->fresh()->description)->toBe('Kasir utama operasional toko');

    // Role starter 'teknisi' yang masih dipakai tidak boleh dihapus dulu
    $staff = makeUserWithRole('teknisi');
    $this->actingAs($admin)
        ->delete("/roles/{$teknisiRole->id}")
        ->assertRedirect();

    expect(Role::where('name', 'teknisi')->exists())->toBeTrue();

    // Setelah tidak dipakai lagi, role starter 'teknisi' DAPAT dihapus & TIDAK dibuat ulang saat buka /roles
    $staff->syncRoles(['kasir_frontdesk']);

    $this->actingAs($admin)
        ->delete("/roles/{$teknisiRole->id}")
        ->assertRedirect();

    expect(Role::where('name', 'teknisi')->exists())->toBeFalse();

    $this->actingAs($admin)->get('/roles')->assertOk();
    expect(Role::where('name', 'teknisi')->exists())->toBeFalse();
});

test('pengguna non-administrator dengan izin staff.manage dicegah melakukan eskalasi ke role administrator', function () {
    $admin = User::factory()->create([
        'is_active' => true,
        'password' => Hash::make('super-secret-admin-pass'),
    ]);
    $admin->assignRole('administrator');

    $hrRole = Role::create(['name' => 'manajer_hr', 'guard_name' => 'web']);
    $hrRole->syncPermissions(['dashboard.view', 'staff.manage']);

    $hrManager = makeUserWithRole('manajer_hr');

    // Bisa membuka daftar pegawai dan menambah pegawai biasa
    $this->actingAs($hrManager)->get('/pegawai')->assertOk();
    $this->actingAs($hrManager)
        ->post('/pegawai', [
            'name' => 'Kasir Baru',
            'email' => 'kasir.baru@anugerah.test',
            'role' => 'kasir',
        ])
        ->assertRedirect();

    expect(User::where('email', 'kasir.baru@anugerah.test')->exists())->toBeTrue();

    // Ditolak saat mencoba membuat user dengan role administrator
    $this->actingAs($hrManager)
        ->post('/pegawai', [
            'name' => 'Fake Admin',
            'email' => 'fake.admin@anugerah.test',
            'role' => 'administrator',
        ])
        ->assertSessionHasErrors('role');

    expect(User::where('email', 'fake.admin@anugerah.test')->exists())->toBeFalse();

    // Ditolak saat mencoba menonaktifkan, mereset password, atau menghapus akun administrator
    $originalPassword = $admin->password;

    $this->actingAs($hrManager)->patch("/pegawai/{$admin->id}/toggle-status")->assertRedirect();
    expect($admin->fresh()->is_active)->toBeTrue();

    $this->actingAs($hrManager)->patch("/pegawai/{$admin->id}/reset-password")->assertRedirect();
    expect($admin->fresh()->password)->toBe($originalPassword)
        ->and(Hash::check('password', $admin->fresh()->password))->toBeFalse();

    $this->actingAs($hrManager)->delete("/pegawai/{$admin->id}")->assertRedirect();
    expect($admin->fresh()->trashed())->toBeFalse();
});

test('HandleInertiaRequests dan API v1 membagikan daftar permissions secara akurat untuk role kustom', function () {
    $customRole = Role::create(['name' => 'cs_online', 'guard_name' => 'web']);
    $customRole->syncPermissions(['dashboard.view', 'services.view', 'sales.online_booking', 'chat.manage']);

    $csUser = makeUserWithRole('cs_online');

    $this->actingAs($csUser)
        ->get('/dashboard')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('auth.user.is_super_admin', false)
            ->where('auth.user.roles', ['cs_online'])
            ->where('auth.user.permissions', fn ($perms) => collect($perms)->sort()->values()->all() === [
                'chat.manage',
                'dashboard.view',
                'sales.online_booking',
                'services.view',
            ])
        );

    // Mobile API v1: /api/v1/auth/me mengembalikan permissions & endpoint /api/v1/services diizinkan,
    // sedangkan /api/v1/finance/cashflow (tidak diberi izin) ditolak 403
    $this->actingAs($csUser, 'sanctum')
        ->getJson('/api/v1/auth/me')
        ->assertOk()
        ->assertJsonPath('data.is_super_admin', false)
        ->assertJsonPath('data.roles', ['cs_online']);

    $this->actingAs($csUser, 'sanctum')
        ->getJson('/api/v1/services')
        ->assertOk();

    $this->actingAs($csUser, 'sanctum')
        ->getJson('/api/v1/finance/cashflow')
        ->assertForbidden();
});

test('non-administrator dengan roles.manage dicegah eskalasi izin melebihi miliknya, mengubah role lebih tinggi, atau mencabut roles.manage dari dirinya sendiri', function () {
    $limitedRole = Role::create(['name' => 'role_auditor', 'guard_name' => 'web']);
    $limitedRole->syncPermissions(['dashboard.view', 'roles.manage', 'customers.view']);

    $subAdmin = makeUserWithRole('role_auditor');
    $kasirRole = Role::where('name', 'kasir')->firstOrFail();

    // 1. Ditolak saat mencoba membuat role baru berisi izin yang tidak dimilikinya (finance.profit_loss)
    $this->actingAs($subAdmin)
        ->post('/roles', [
            'name' => 'Shadow Admin',
            'permissions' => ['dashboard.view', 'finance.profit_loss', 'staff.manage'],
        ])
        ->assertSessionHasErrors('permissions');

    expect(Role::where('name', 'shadow_admin')->exists())->toBeFalse();

    // 2. Boleh membuat role baru hanya dengan subset izin yang ia miliki
    $this->actingAs($subAdmin)
        ->post('/roles', [
            'name' => 'Viewer Pelanggan',
            'permissions' => ['dashboard.view', 'customers.view'],
        ])
        ->assertRedirect('/roles');

    expect(Role::where('name', 'viewer_pelanggan')->exists())->toBeTrue();

    // 3. Ditolak saat mencoba membuka/mengubah role kasir (yang punya izin sales.pos di luar miliknya)
    $this->actingAs($subAdmin)
        ->get("/roles/{$kasirRole->id}/edit")
        ->assertRedirect('/roles');

    $this->actingAs($subAdmin)
        ->put("/roles/{$kasirRole->id}", [
            'name' => 'kasir',
            'permissions' => ['dashboard.view'],
        ])
        ->assertRedirect('/roles');

    expect($kasirRole->fresh()->permissions->pluck('name')->all())->toContain('sales.pos');

    // 4. Ditolak saat mencoba mencabut `roles.manage` dari role yang sedang ia gunakan sendiri
    $this->actingAs($subAdmin)
        ->put("/roles/{$limitedRole->id}", [
            'name' => 'role_auditor',
            'permissions' => ['dashboard.view'],
        ])
        ->assertSessionHasErrors('permissions');

    expect($limitedRole->fresh()->permissions->pluck('name')->all())->toContain('roles.manage');
});

test('mencabut izin dashboard.view memblokir /dashboard web & API v1 serta mengarahkan login ke modul pertama yang diizinkan', function () {
    $attendanceOnlyRole = Role::create(['name' => 'staf_absensi', 'guard_name' => 'web']);
    $attendanceOnlyRole->syncPermissions(['attendance.self']);

    $staff = User::factory()->create([
        'email' => 'absensi-only@anugerah.test',
        'password' => Hash::make('password'),
        'is_active' => true,
    ]);
    $staff->assignRole($attendanceOnlyRole);

    // Web & API v1 /dashboard harus 403 Forbidden
    $this->actingAs($staff)->get('/dashboard')->assertForbidden();
    $this->actingAs($staff, 'sanctum')->getJson('/api/v1/dashboard')->assertForbidden();

    // Pengguna terautentikasi tanpa dashboard.view yang membuka /login diarahkan ke /attendance
    $this->actingAs($staff)->get('/login')->assertRedirect('/attendance');

    // Login baru lewat Fortify otomatis diarahkan ke /attendance (bukan /dashboard yang 403)
    auth('web')->logout();
    $this->post('/login', [
        'email' => 'absensi-only@anugerah.test',
        'password' => 'password',
    ])->assertRedirect('/attendance');
});

test('halaman daftar role menampilkan trashed_users_count secara akurat dan menonaktifkan can_delete saat role masih dipakai user arsip', function () {
    $admin = makeUserWithRole('administrator');
    $customRole = Role::create(['name' => 'arsip_tester', 'guard_name' => 'web']);
    $customRole->syncPermissions(['dashboard.view']);

    $trashedUser = makeUserWithRole('arsip_tester');
    $trashedUser->delete();

    $this->actingAs($admin)
        ->get('/roles')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('roles/index')
            ->where('roles', function ($roles) {
                $target = collect($roles)->firstWhere('name', 'arsip_tester');

                return $target !== null
                    && $target['users_count'] === 0
                    && $target['trashed_users_count'] === 1
                    && $target['can_delete'] === false;
            })
        );
});
