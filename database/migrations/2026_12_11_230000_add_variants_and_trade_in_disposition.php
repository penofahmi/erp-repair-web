<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        if (! Schema::hasTable('product_variants')) {
            Schema::create('product_variants', function (Blueprint $table) {
                $table->id();
                $table->foreignId('product_id')->constrained('products')->cascadeOnDelete();
                $table->string('label', 120)->nullable();
                $table->string('processor', 100)->nullable();
                $table->string('ram', 50)->nullable();
                $table->string('storage', 100)->nullable();
                $table->string('vga', 100)->nullable();
                $table->text('condition_notes')->nullable();
                $table->decimal('purchase_price', 12, 2)->default(0);
                $table->decimal('selling_price', 12, 2)->default(0);
                $table->unsignedInteger('stock_qty')->default(1);
                $table->unsignedInteger('booked_qty')->default(0);
                $table->unsignedInteger('sold_qty')->default(0);
                $table->unsignedSmallInteger('sort_order')->default(0);
                $table->timestamps();

                $table->index(['product_id', 'sort_order']);
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                if (! Schema::hasColumn('products', 'stock_qty')) {
                    $table->unsignedInteger('stock_qty')->default(1)->after('warranty_days');
                }
                if (! Schema::hasColumn('products', 'booked_qty')) {
                    $table->unsignedInteger('booked_qty')->default(0)->after('stock_qty');
                }
                if (! Schema::hasColumn('products', 'sold_qty')) {
                    $table->unsignedInteger('sold_qty')->default(0)->after('booked_qty');
                }
            });
        }

        if (Schema::hasTable('purchase_orders')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                if (! Schema::hasColumn('purchase_orders', 'brand')) {
                    $table->string('brand', 50)->nullable()->after('item_name');
                }
                if (! Schema::hasColumn('purchase_orders', 'disposition')) {
                    $table->string('disposition', 30)->default('inspection')->index()->after('purchase_price');
                }
                if (! Schema::hasColumn('purchase_orders', 'catalog_product_id')) {
                    $table->foreignId('catalog_product_id')
                        ->nullable()
                        ->after('disposition')
                        ->constrained('products')
                        ->nullOnDelete();
                }
                if (! Schema::hasColumn('purchase_orders', 'catalog_variant_id')) {
                    $table->foreignId('catalog_variant_id')
                        ->nullable()
                        ->after('catalog_product_id')
                        ->constrained('product_variants')
                        ->nullOnDelete();
                }
            });
        }

        if (Schema::hasTable('pos_transaction_items')) {
            Schema::table('pos_transaction_items', function (Blueprint $table) {
                if (! Schema::hasColumn('pos_transaction_items', 'product_variant_id')) {
                    $table->foreignId('product_variant_id')
                        ->nullable()
                        ->after('product_id')
                        ->constrained('product_variants')
                        ->nullOnDelete();
                }
            });
        }

        if (Schema::hasTable('online_bookings')) {
            Schema::table('online_bookings', function (Blueprint $table) {
                if (! Schema::hasColumn('online_bookings', 'product_variant_id')) {
                    $table->foreignId('product_variant_id')
                        ->nullable()
                        ->after('product_id')
                        ->constrained('product_variants')
                        ->nullOnDelete();
                }
            });
        }

        // Backfill produk lama menjadi masing-masing 1 varian default agar 100% kompatibel
        if (Schema::hasTable('products') && Schema::hasTable('product_variants')) {
            $existingVariantProductIds = DB::table('product_variants')
                ->distinct()
                ->pluck('product_id')
                ->all();

            $legacyProducts = DB::table('products')
                ->when(count($existingVariantProductIds) > 0, fn ($q) => $q->whereNotIn('id', $existingVariantProductIds))
                ->get();

            $now = now();
            foreach ($legacyProducts as $product) {
                $status = (string) ($product->status ?? 'ready');
                $stockQty = $status === 'ready' ? 1 : 0;
                $bookedQty = $status === 'booked' ? 1 : 0;
                $soldQty = $status === 'sold' ? 1 : 0;

                DB::table('product_variants')->insert([
                    'product_id' => $product->id,
                    'label' => null,
                    'processor' => $product->processor,
                    'ram' => $product->ram,
                    'storage' => $product->storage,
                    'vga' => $product->vga,
                    'condition_notes' => $product->condition_notes,
                    'purchase_price' => $product->purchase_price ?? 0,
                    'selling_price' => $product->selling_price ?? 0,
                    'stock_qty' => $stockQty,
                    'booked_qty' => $bookedQty,
                    'sold_qty' => $soldQty,
                    'sort_order' => 0,
                    'created_at' => $product->created_at ?? $now,
                    'updated_at' => $product->updated_at ?? $now,
                ]);

                DB::table('products')
                    ->where('id', $product->id)
                    ->update([
                        'stock_qty' => $stockQty,
                        'booked_qty' => $bookedQty,
                        'sold_qty' => $soldQty,
                    ]);
            }
        }
    }

    public function down(): void
    {
        if (Schema::hasTable('online_bookings') && Schema::hasColumn('online_bookings', 'product_variant_id')) {
            Schema::table('online_bookings', function (Blueprint $table) {
                $table->dropConstrainedForeignId('product_variant_id');
            });
        }

        if (Schema::hasTable('pos_transaction_items') && Schema::hasColumn('pos_transaction_items', 'product_variant_id')) {
            Schema::table('pos_transaction_items', function (Blueprint $table) {
                $table->dropConstrainedForeignId('product_variant_id');
            });
        }

        if (Schema::hasTable('purchase_orders')) {
            Schema::table('purchase_orders', function (Blueprint $table) {
                if (Schema::hasColumn('purchase_orders', 'catalog_variant_id')) {
                    $table->dropConstrainedForeignId('catalog_variant_id');
                }
                if (Schema::hasColumn('purchase_orders', 'catalog_product_id')) {
                    $table->dropConstrainedForeignId('catalog_product_id');
                }
                if (Schema::hasColumn('purchase_orders', 'disposition')) {
                    $table->dropColumn('disposition');
                }
                if (Schema::hasColumn('purchase_orders', 'brand')) {
                    $table->dropColumn('brand');
                }
            });
        }

        if (Schema::hasTable('products')) {
            Schema::table('products', function (Blueprint $table) {
                $cols = array_values(array_filter(
                    ['stock_qty', 'booked_qty', 'sold_qty'],
                    fn (string $col) => Schema::hasColumn('products', $col)
                ));
                if (count($cols) > 0) {
                    $table->dropColumn($cols);
                }
            });
        }

        Schema::dropIfExists('product_variants');
    }
};
