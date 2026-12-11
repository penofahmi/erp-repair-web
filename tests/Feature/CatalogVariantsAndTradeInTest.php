<?php

use App\Enums\ProductStatus;
use App\Enums\TradeInDisposition;
use App\Models\OnlineBooking;
use App\Models\Product;
use App\Models\ProductVariant;
use App\Models\PurchaseOrder;
use App\Models\User;
use App\Models\Warranty;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;

uses(RefreshDatabase::class);

function makeCatalogManager(): User
{
    $role = Role::firstOrCreate(['name' => 'administrator', 'guard_name' => 'web']);

    $permissions = [
        'sales.trade_in',
        'sales.pos',
        'sales.online_booking',
        'inventory.products.view',
        'inventory.products.manage',
        'inventory.products.delete',
        'inventory.view_cost_price',
    ];

    foreach ($permissions as $perm) {
        Permission::firstOrCreate(['name' => $perm, 'guard_name' => 'web']);
    }

    $role->syncPermissions($permissions);

    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);

    return $user;
}

it('records cannibal trade-in without creating a catalog product', function () {
    $admin = makeCatalogManager();

    $response = $this->actingAs($admin)->post(route('sales.trade-in.store'), [
        'phone' => '081234567890',
        'name' => 'Budi Penjual',
        'item_name' => 'Laptop Rusak Mati Total',
        'brand' => 'Acer',
        'specification_summary' => 'Core i3, layar pecah, mobo mati',
        'condition_notes' => 'Khusus diambil keyboard dan casing',
        'purchase_price' => 450000,
        'payment_method' => 'cash',
        'disposition' => TradeInDisposition::Cannibal->value,
    ]);

    $response->assertRedirect();

    $po = PurchaseOrder::first();
    expect($po)->not->toBeNull()
        ->and($po->disposition)->toBe(TradeInDisposition::Cannibal)
        ->and($po->catalog_product_id)->toBeNull()
        ->and(Product::count())->toBe(0);
});

it('creates trade-in directly into catalog when disposition is catalog_ready', function () {
    $admin = makeCatalogManager();

    $response = $this->actingAs($admin)->post(route('sales.trade-in.store'), [
        'phone' => '081299998888',
        'name' => 'Siti Penjual',
        'item_name' => 'Lenovo ThinkPad T480',
        'brand' => 'Lenovo',
        'specification_summary' => 'Core i5-8350U, 8GB, 256GB SSD',
        'condition_notes' => 'Mulus 95%, charger ori',
        'purchase_price' => 2800000,
        'payment_method' => 'transfer',
        'disposition' => TradeInDisposition::CatalogReady->value,
        'catalog_mode' => 'new_product',
        'processor' => 'Intel Core i5-8350U',
        'ram' => '8GB',
        'storage' => '256GB SSD',
        'vga' => 'Intel UHD 620',
        'selling_price' => 3600000,
        'warranty_days' => 30,
    ]);

    $response->assertRedirect();

    $po = PurchaseOrder::firstOrFail();
    $product = Product::with('variants')->firstOrFail();

    expect($po->disposition)->toBe(TradeInDisposition::CatalogReady)
        ->and($po->catalog_product_id)->toBe($product->id)
        ->and($po->catalog_variant_id)->toBe($product->variants->first()->id)
        ->and($product->stock_qty)->toBe(1)
        ->and((float) $product->selling_price)->toBe(3600000.0)
        ->and($product->variants)->toHaveCount(1);
});

it('can promote inspection trade-in into existing product variant stock and add a new spec variant', function () {
    $admin = makeCatalogManager();

    // Buat produk awal 1 varian
    $this->actingAs($admin)->post(route('products.store'), [
        'name' => 'Lenovo ThinkPad T480',
        'brand' => 'Lenovo',
        'warranty_days' => 30,
        'condition_notes' => 'Unit bisnis bekas mulus',
        'variants' => [
            [
                'label' => 'i5 / 8GB / 256GB',
                'processor' => 'Intel Core i5-8350U',
                'ram' => '8GB',
                'storage' => '256GB SSD',
                'vga' => 'Intel UHD',
                'purchase_price' => 2700000,
                'selling_price' => 3500000,
                'stock_qty' => 1,
            ],
        ],
    ])->assertRedirect(route('products.index'));

    $product = Product::with('variants')->firstOrFail();
    $firstVariant = $product->variants->firstOrFail();

    // 1. Pembelian bekas (Perlu Cek) spek sama → gabung tambah stok varian
    $this->actingAs($admin)->post(route('sales.trade-in.store'), [
        'phone' => '081311112222',
        'name' => 'Penjual A',
        'item_name' => 'ThinkPad T480',
        'specification_summary' => 'i5 8GB 256GB',
        'condition_notes' => 'Perlu install ulang',
        'purchase_price' => 2700000,
        'payment_method' => 'cash',
        'disposition' => TradeInDisposition::Inspection->value,
    ])->assertRedirect();

    $poSameSpec = PurchaseOrder::latest('id')->firstOrFail();

    $this->actingAs($admin)->post(route('sales.trade-in.promote', $poSameSpec), [
        'catalog_mode' => 'existing_variant',
        'target_product_id' => $product->id,
        'target_variant_id' => $firstVariant->id,
    ])->assertRedirect();

    expect($firstVariant->fresh()->stock_qty)->toBe(2)
        ->and($product->fresh()->stock_qty)->toBe(2)
        ->and($poSameSpec->fresh()->catalog_product_id)->toBe($product->id);

    // 2. Pembelian bekas (Perlu Cek) spek beda → tambah varian baru pada produk yang sama
    $this->actingAs($admin)->post(route('sales.trade-in.store'), [
        'phone' => '081333334444',
        'name' => 'Penjual B',
        'item_name' => 'ThinkPad T480',
        'specification_summary' => 'i7 16GB 512GB',
        'condition_notes' => 'Perlu bersihkan fan',
        'purchase_price' => 3400000,
        'payment_method' => 'cash',
        'disposition' => TradeInDisposition::Inspection->value,
    ])->assertRedirect();

    $poDiffSpec = PurchaseOrder::latest('id')->firstOrFail();

    $this->actingAs($admin)->post(route('sales.trade-in.promote', $poDiffSpec), [
        'catalog_mode' => 'new_variant',
        'target_product_id' => $product->id,
        'variant_label' => 'i7 / 16GB / 512GB',
        'processor' => 'Intel Core i7-8650U',
        'ram' => '16GB',
        'storage' => '512GB SSD',
        'selling_price' => 4400000,
    ])->assertRedirect();

    $product->refresh()->load('variants');
    expect($product->variants)->toHaveCount(2)
        ->and($product->stock_qty)->toBe(3)
        ->and($poDiffSpec->fresh()->disposition)->toBe(TradeInDisposition::CatalogReady);
});

it('handles POS checkout and online booking accurately per variant and stock quantity', function () {
    $admin = makeCatalogManager();

    $product = Product::create([
        'slug' => 'thinkpad-x280-multi',
        'name' => 'Lenovo ThinkPad X280',
        'brand' => 'Lenovo',
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
        'purchase_price' => 2500000,
        'selling_price' => 3300000,
    ]);

    $variantA = ProductVariant::create([
        'product_id' => $product->id,
        'label' => '8GB / 256GB',
        'processor' => 'Core i5-8250U',
        'ram' => '8GB',
        'storage' => '256GB SSD',
        'purchase_price' => 2500000,
        'selling_price' => 3300000,
        'stock_qty' => 2,
        'sort_order' => 0,
    ]);

    $variantB = ProductVariant::create([
        'product_id' => $product->id,
        'label' => '16GB / 512GB',
        'processor' => 'Core i5-8350U',
        'ram' => '16GB',
        'storage' => '512GB SSD',
        'purchase_price' => 3000000,
        'selling_price' => 4100000,
        'stock_qty' => 1,
        'sort_order' => 1,
    ]);

    $product->syncFromVariants();

    // 1. Booking online 1 unit dari variantA (stok 2 -> 1, produk tetap READY!)
    $this->post('/katalog/book', [
        'product_id' => $product->id,
        'product_variant_id' => $variantA->id,
        'customer_name' => 'Pelanggan Web',
        'customer_phone' => '081234560000',
    ])->assertRedirect();

    $booking = OnlineBooking::firstOrFail();
    expect($booking->product_variant_id)->toBe($variantA->id)
        ->and($variantA->fresh()->stock_qty)->toBe(1)
        ->and($variantA->fresh()->booked_qty)->toBe(1)
        ->and($product->fresh()->status)->toBe(ProductStatus::READY)
        ->and($product->fresh()->stock_qty)->toBe(2);

    // 2. Batal booking → stok variantA kembali ke 2
    $this->actingAs($admin)->patch(route('sales.online.status', $booking), [
        'status' => 'cancelled',
    ])->assertRedirect();

    expect($variantA->fresh()->stock_qty)->toBe(2)
        ->and($variantA->fresh()->booked_qty)->toBe(0)
        ->and($product->fresh()->stock_qty)->toBe(3);

    // 3. Checkout POS 2 unit variantA sekaligus → stok variantA jadi 0, variantB masih 1, produk masih READY, 2 garansi terbit!
    $this->actingAs($admin)->post(route('pos.store'), [
        'cart_items' => [
            [
                'type' => 'product',
                'id' => $product->id,
                'variant_id' => $variantA->id,
                'quantity' => 2,
            ],
        ],
        'discount' => 0,
        'paid_amount' => 6600000,
        'payment_method' => 'cash',
    ])->assertRedirect();

    expect($variantA->fresh()->stock_qty)->toBe(0)
        ->and($variantA->fresh()->sold_qty)->toBe(2)
        ->and($variantB->fresh()->stock_qty)->toBe(1)
        ->and($product->fresh()->status)->toBe(ProductStatus::READY)
        ->and($product->fresh()->stock_qty)->toBe(1)
        ->and(Warranty::count())->toBe(2);
});
