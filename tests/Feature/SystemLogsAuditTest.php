<?php

use App\Models\ActivityLog;
use App\Models\SparePart;
use App\Models\StoreSetting;
use App\Models\User;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

test('halaman log sistem mendukung tab AI dan tab aktivitas sistem lengkap dengan filter dan export CSV', function () {
    $admin = User::factory()->create(['is_active' => true, 'name' => 'Admin Audit']);
    $admin->assignRole('administrator');

    StoreSetting::create(['store_name' => 'Anugerah Computer']);

    // 1. Trigger aksi yang otomatis tercatat ke activity_logs
    $this->actingAs($admin)
        ->post('/settings/store', [
            'store_name' => 'Anugerah Computer Pro',
        ])
        ->assertRedirect();

    $part = SparePart::create([
        'sku' => 'SSD-AUDIT-01',
        'name' => 'SSD NVMe 512GB',
        'purchase_price' => 450000,
        'selling_price' => 650000,
        'stock' => 5,
        'is_always_indent' => false,
    ]);

    $this->actingAs($admin)
        ->patch("/inventory/spareparts/{$part->id}/adjust-stock", [
            'mode' => 'set',
            'quantity' => 8,
            'reason' => 'Hasil opname rak gudang',
        ])
        ->assertRedirect();

    expect(ActivityLog::where('module', 'settings')->where('action', 'update_store')->exists())->toBeTrue()
        ->and(ActivityLog::where('module', 'inventory')->where('action', 'adjust_stock')->where('severity', 'warning')->exists())->toBeTrue();

    // 2. Tab default (AI & WhatsApp) tetap utuh
    $this->actingAs($admin)
        ->get('/logs')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->component('logs/index')
            ->where('activeTab', 'ai')
            ->has('academicMetrics')
            ->has('activitySummary')
        );

    // 3. Tab Aktivitas Sistem dengan filter modul & severity
    $this->actingAs($admin)
        ->get('/logs?tab=activity&activity_module=inventory&activity_severity=warning')
        ->assertSuccessful()
        ->assertInertia(fn (Assert $page) => $page
            ->component('logs/index')
            ->where('activeTab', 'activity')
            ->has('activityLogs.data', 1)
            ->where('activityLogs.data.0.module', 'inventory')
            ->where('activityLogs.data.0.action', 'adjust_stock')
            ->where('activityLogs.data.0.user_name', 'Admin Audit')
        );

    // 4. Export CSV Tab Aktivitas Sistem
    $export = $this->actingAs($admin)->get('/logs/export?tab=activity&activity_module=inventory');
    $export->assertSuccessful();
    $csv = $export->streamedContent();

    expect($csv)->toContain('SSD NVMe 512GB')
        ->and($csv)->toContain('adjust_stock')
        ->and($csv)->not->toContain('update_store');
});

test('pengguna tanpa izin logs.view ditolak mengakses halaman dan export log sistem', function () {
    $teknisi = User::factory()->create(['is_active' => true]);
    $teknisi->assignRole('teknisi');

    $this->actingAs($teknisi)->get('/logs')->assertForbidden();
    $this->actingAs($teknisi)->get('/logs?tab=activity')->assertForbidden();
    $this->actingAs($teknisi)->get('/logs/export?tab=activity')->assertForbidden();
});
