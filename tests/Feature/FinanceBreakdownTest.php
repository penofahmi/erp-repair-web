<?php

use App\Enums\TransactionCategory;
use App\Enums\TransactionType;
use App\Models\Transaction;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

test('arus kas mengelompokkan dan memfilter induk pemasukan servis, penjualan, dan lainnya dengan akurat', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    // Servis: DP 200k + Pelunasan 300k + Biaya Cek 50k = 550k (3 transaksi)
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::DP_SERVICE,
        'amount' => 200000,
        'payment_method' => 'cash',
        'notes' => 'DP Servis Asus',
        'transaction_date' => now(),
    ]);
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::FINAL_SERVICE,
        'amount' => 300000,
        'payment_method' => 'transfer',
        'notes' => 'Pelunasan Servis Asus',
        'transaction_date' => now(),
    ]);
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::CHECKING_FEE,
        'amount' => 50000,
        'payment_method' => 'cash',
        'notes' => 'Biaya cek laptop batal',
        'transaction_date' => now(),
    ]);

    // Penjualan: 400k (1 transaksi)
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::POS_RETAIL,
        'amount' => 400000,
        'payment_method' => 'qris',
        'notes' => 'Penjualan SSD & Mouse',
        'transaction_date' => now(),
    ]);

    // Lainnya: 50k (1 transaksi) -> Total income = 1.000.000
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::OTHER_INCOME,
        'amount' => 50000,
        'payment_method' => 'cash',
        'notes' => 'Jasa install ulang ringan',
        'transaction_date' => now(),
    ]);

    // Pengeluaran: 100k (tidak boleh masuk induk pemasukan)
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::EXPENSE,
        'category' => TransactionCategory::OPERATIONAL,
        'amount' => 100000,
        'payment_method' => 'cash',
        'notes' => 'Token listrik',
        'transaction_date' => now(),
    ]);

    // 1. Cek breakdown induk pemasukan di halaman Arus Kas
    $this->actingAs($admin)
        ->get('/finance/cashflow')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->component('finance/cashflow/index')
            ->where('income_breakdown.total', 1000000)
            ->where('income_breakdown.service.amount', 550000)
            ->where('income_breakdown.service.count', 3)
            ->where('income_breakdown.service.percentage', 55)
            ->where('income_breakdown.sales.amount', 400000)
            ->where('income_breakdown.sales.count', 1)
            ->where('income_breakdown.sales.percentage', 40)
            ->where('income_breakdown.other.amount', 50000)
            ->where('income_breakdown.other.count', 1)
            ->where('income_breakdown.other.percentage', 5)
        );

    // 2. Filter hanya Pemasukan Servis -> 3 transaksi
    $this->actingAs($admin)
        ->get('/finance/cashflow?income_source=service')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.income_source', 'service')
            ->where('summary.total_income', 550000)
            ->has('transactions.data', 3)
        );

    // 3. Filter hanya Pemasukan Penjualan -> 1 transaksi
    $this->actingAs($admin)
        ->get('/finance/cashflow?income_source=sales')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.income_source', 'sales')
            ->where('summary.total_income', 400000)
            ->has('transactions.data', 1)
        );

    // 4. Filter hanya Pemasukan Lainnya -> 1 transaksi
    $this->actingAs($admin)
        ->get('/finance/cashflow?income_source=other')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->where('filters.income_source', 'other')
            ->where('summary.total_income', 50000)
            ->has('transactions.data', 1)
        );

    // 5. Export CSV Arus Kas mengikuti filter income_source=service
    $export = $this->actingAs($admin)->get('/finance/cashflow/export?income_source=service');
    $export->assertSuccessful();
    $csv = $export->streamedContent();
    expect($csv)->toContain('DP Servis Asus')
        ->and($csv)->toContain('Pelunasan Servis Asus')
        ->and($csv)->not->toContain('Penjualan SSD & Mouse')
        ->and($csv)->not->toContain('Token listrik');
});

test('laporan laba rugi menampilkan rincian induk pemasukan tahunan dan bulanan secara akurat', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $year = now()->year;
    $monthDate = now()->setDate($year, 3, 15);

    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::FINAL_SERVICE,
        'amount' => 600000,
        'payment_method' => 'cash',
        'notes' => 'Servis Motherboard',
        'transaction_date' => $monthDate,
    ]);
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::POS_RETAIL,
        'amount' => 300000,
        'payment_method' => 'transfer',
        'notes' => 'Penjualan RAM 8GB',
        'transaction_date' => $monthDate,
    ]);
    Transaction::create([
        'user_id' => $admin->id,
        'type' => TransactionType::INCOME,
        'category' => TransactionCategory::OTHER_INCOME,
        'amount' => 100000,
        'payment_method' => 'cash',
        'notes' => 'Pendapatan lain',
        'transaction_date' => $monthDate,
    ]);

    $this->actingAs($admin)
        ->get("/finance/profit-loss?year={$year}")
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->component('finance/profit-loss/index')
            ->where('summary.total_income', 1000000)
            ->where('income_groups.0.key', 'service')
            ->where('income_groups.0.total', 600000)
            ->where('income_groups.0.percentage', 60)
            ->where('income_groups.1.key', 'sales')
            ->where('income_groups.1.total', 300000)
            ->where('income_groups.1.percentage', 30)
            ->where('income_groups.2.key', 'other')
            ->where('income_groups.2.total', 100000)
            ->where('income_groups.2.percentage', 10)
            // Bulan Maret = index 2
            ->where('reports.2.service_income', 600000)
            ->where('reports.2.sales_income', 300000)
            ->where('reports.2.other_income', 100000)
        );

    $export = $this->actingAs($admin)->get("/finance/profit-loss/export?year={$year}");
    $export->assertSuccessful();
    $csv = $export->streamedContent();
    expect($csv)->toContain('INDUK PEMASUKAN')
        ->and($csv)->toContain('Pemasukan Servis (Rp)')
        ->and($csv)->toContain('Pemasukan Penjualan (Rp)');
});
