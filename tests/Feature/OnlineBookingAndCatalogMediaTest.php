<?php

use App\Enums\BookingStatus;
use App\Enums\ProductStatus;
use App\Enums\TransactionCategory;
use App\Models\OnlineBooking;
use App\Models\PosTransaction;
use App\Models\Product;
use App\Models\ProductImage;
use App\Models\Transaction;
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

function makeCatalogStaff(string $role = 'administrator'): User
{
    $user = User::factory()->create(['is_active' => true]);
    $user->assignRole($role);

    return $user;
}

test('upload multi-foto produk menyimpan ke product_images, sinkron cover, dan membersihkan file saat update', function () {
    Storage::fake('public');
    $admin = makeCatalogStaff('administrator');

    $file1 = UploadedFile::fake()->image('depan.jpg', 800, 600);
    $file2 = UploadedFile::fake()->image('keyboard.jpg', 800, 600);

    $this->actingAs($admin)
        ->post('/inventory/products', [
            'name' => 'Asus ROG Zephyrus G14',
            'brand' => 'Asus',
            'processor' => 'Ryzen 9',
            'ram' => '16GB',
            'storage' => '1TB SSD',
            'vga' => 'RTX 3060',
            'purchase_price' => 11000000,
            'selling_price' => 13500000,
            'warranty_days' => 30,
            'status' => 'ready',
            'new_images' => [$file1, $file2],
            'new_images_meta' => [
                ['caption' => 'Tampak Depan', 'sort_order' => 0, 'is_primary' => false],
                ['caption' => 'Keyboard', 'sort_order' => 1, 'is_primary' => true],
            ],
        ])
        ->assertRedirect();

    $product = Product::with('images')->firstOrFail();
    expect($product->images)->toHaveCount(2);

    $primary = $product->images->firstWhere('is_primary', true);
    expect($primary)->not->toBeNull()
        ->and($primary->caption)->toBe('Keyboard')
        ->and($product->image_path)->toBe($primary->image_path);

    Storage::disk('public')->assertExists($primary->image_path);

    // Update: hapus foto pertama, pertahankan foto kedua saja
    $removedImg = $product->images->firstWhere('is_primary', false);
    $keptImg = $primary;

    $this->actingAs($admin)
        ->post("/inventory/products/{$product->id}", [
            '_method' => 'put',
            'name' => $product->name,
            'brand' => $product->brand,
            'purchase_price' => 11000000,
            'selling_price' => 13500000,
            'warranty_days' => 30,
            'status' => 'ready',
            'sync_gallery' => '1',
            'existing_images' => [
                [
                    'id' => $keptImg->id,
                    'caption' => 'Cover Utama',
                    'sort_order' => 0,
                    'is_primary' => '1',
                ],
            ],
        ])
        ->assertRedirect();

    expect(ProductImage::where('product_id', $product->id)->count())->toBe(1);
    Storage::disk('public')->assertMissing($removedImg->image_path);
    Storage::disk('public')->assertExists($keptImg->image_path);
});

test('halaman publik beranda, katalog, dan detail unit dapat diakses dan booking online mengunci stok 24 jam', function () {
    $admin = makeCatalogStaff('administrator');

    $laptop = Product::create([
        'slug' => 'macbook-pro-m2-test',
        'name' => 'MacBook Pro M2 13',
        'brand' => 'Apple',
        'processor' => 'Apple M2',
        'ram' => '16GB',
        'storage' => '512GB SSD',
        'purchase_price' => 12000000,
        'selling_price' => 15000000,
        'warranty_days' => 30,
        'status' => ProductStatus::READY,
    ]);

    // Cek 3 halaman publik 200 OK
    $this->get('/')->assertOk();
    $this->get('/katalog')->assertOk();
    $this->get("/katalog/{$laptop->slug}")->assertOk();

    // Pelanggan 1 booking unit -> sukses & kunci BOOKED
    $this->post('/katalog/book', [
        'product_id' => $laptop->id,
        'customer_name' => 'Dimas Pratama',
        'customer_phone' => '081234567891',
    ])->assertRedirect();

    $booking = OnlineBooking::firstOrFail();
    expect($booking->status)->toBe(BookingStatus::PENDING)
        ->and($booking->customer_phone)->toBe('6281234567891')
        ->and($laptop->fresh()->status)->toBe(ProductStatus::BOOKED)
        ->and($admin->fresh()->notifications()->count())->toBe(1);

    // Pelanggan 2 mencoba booking unit yang sama -> ditolak (tidak membuat booking kedua)
    $this->post('/katalog/book', [
        'product_id' => $laptop->id,
        'customer_name' => 'Orang Kedua',
        'customer_phone' => '081299990000',
    ])->assertRedirect();

    expect(OnlineBooking::count())->toBe(1);

    // Admin membatalkan booking -> unit otomatis kembali READY
    $this->actingAs($admin)
        ->patch("/sales/online/{$booking->id}/status", ['status' => 'cancelled'])
        ->assertRedirect();

    expect($booking->fresh()->status)->toBe(BookingStatus::CANCELLED)
        ->and($laptop->fresh()->status)->toBe(ProductStatus::READY);

    // Pelanggan baru booking lagi -> admin selesaikan pembayaran -> SOLD & masuk Arus Kas
    $this->post('/katalog/book', [
        'product_id' => $laptop->id,
        'customer_name' => 'Dewi Lestari',
        'customer_phone' => '081377788899',
    ])->assertRedirect();

    $booking2 = OnlineBooking::latest('id')->firstOrFail();

    $this->actingAs($admin)
        ->patch("/sales/online/{$booking2->id}/status", [
            'status' => 'success',
            'payment_method' => 'transfer',
            'discount' => 200000,
        ])
        ->assertRedirect();

    expect($booking2->fresh()->status)->toBe(BookingStatus::SUCCESS)
        ->and($laptop->fresh()->status)->toBe(ProductStatus::SOLD)
        ->and(PosTransaction::count())->toBe(1);

    $tx = Transaction::where('category', TransactionCategory::POS_RETAIL)->first();
    expect($tx)->not->toBeNull()
        ->and((float) $tx->amount)->toBe(14800000.0);
});
