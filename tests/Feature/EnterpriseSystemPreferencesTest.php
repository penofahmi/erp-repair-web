<?php

use App\Enums\ProductStatus;
use App\Models\Product;
use App\Models\StoreSetting;
use App\Models\User;
use App\Support\SystemPreferences;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

test('administrator dapat mengatur bahasa, tema, format mata uang, dan zona waktu global', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $this->actingAs($admin)
        ->get('/settings/system')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('settings/system'));

    $this->actingAs($admin)
        ->put('/settings/system', [
            'locale' => 'en',
            'theme_preset' => 'ocean',
            'default_appearance' => 'dark',
            'currency_code' => 'USD',
            'currency_symbol' => '$',
            'currency_position' => 'prefix',
            'currency_thousand_separator' => ',',
            'currency_decimal_separator' => '.',
            'currency_decimals' => 2,
            'timezone' => 'Asia/Singapore',
            'date_format' => 'Y-m-d',
            'time_format' => '12h',
        ])
        ->assertRedirect();

    $store = StoreSetting::firstOrFail();
    expect($store->locale)->toBe('en')
        ->and($store->theme_preset)->toBe('ocean')
        ->and($store->currency_code)->toBe('USD')
        ->and($store->currency_symbol)->toBe('$')
        ->and($store->currency_decimals)->toBe(2)
        ->and($store->timezone)->toBe('Asia/Singapore')
        ->and($store->time_format)->toBe('12h');

    // Shared Inertia props & middleware otomatis memakai preferensi global baru
    $this->actingAs($admin)
        ->get('/dashboard')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->where('appSettings.locale', 'en')
            ->where('appSettings.theme_preset', 'ocean')
            ->where('appSettings.currency.code', 'USD')
            ->where('appSettings.timezone', 'Asia/Singapore')
            ->where('appSettings.time_format', '12h')
        );

    expect(app()->getLocale())->toBe('en')
        ->and(config('app.timezone'))->toBe('Asia/Singapore');
});

test('pengguna biasa ditolak mengakses pengaturan sistem global namun dapat menyimpan preferensi bahasa dan tema pribadi', function () {
    $kasir = User::factory()->create(['is_active' => true]);
    $kasir->assignRole('kasir');

    // Ditolak untuk pengaturan sistem global
    $this->actingAs($kasir)->get('/settings/system')->assertForbidden();
    $this->actingAs($kasir)->put('/settings/system', ['locale' => 'en'])->assertForbidden();

    // Diizinkan untuk preferensi pribadi (bahasa & tema)
    $this->actingAs($kasir)
        ->patch('/settings/preferences', [
            'locale' => 'ms',
            'theme_preset' => 'emerald',
        ])
        ->assertRedirect();

    $kasir->refresh();
    expect($kasir->locale)->toBe('ms')
        ->and($kasir->theme_preset)->toBe('emerald');

    $resolved = SystemPreferences::resolve($kasir);
    expect($resolved['locale'])->toBe('ms')
        ->and($resolved['theme_preset'])->toBe('emerald');
});

test('halaman penuh tambah dan edit produk katalog dapat diakses oleh pengguna berizin', function () {
    $kasir = User::factory()->create(['is_active' => true]);
    $kasir->assignRole('kasir');

    $product = Product::create([
        'slug' => 'thinkpad-x1-carbon-test',
        'name' => 'ThinkPad X1 Carbon Gen 9',
        'brand' => 'Lenovo',
        'purchase_price' => 8000000,
        'selling_price' => 10500000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    $this->actingAs($kasir)
        ->get('/inventory/products/create')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('inventory/products/form')
            ->where('mode', 'create')
        );

    $this->actingAs($kasir)
        ->get("/inventory/products/{$product->id}/edit")
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('inventory/products/form')
            ->where('mode', 'edit')
            ->where('product.id', $product->id)
        );
});
