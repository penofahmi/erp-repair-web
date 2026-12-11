<?php

use App\Models\Attendance;
use App\Models\AttendanceSetting;
use App\Models\LeaveRequest;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Foundation\Testing\RefreshDatabase;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\Storage;
use Inertia\Testing\AssertableInertia as Assert;

uses(RefreshDatabase::class);

test('mode absensi fleksibel memungkinkan pegawai clock-in dan clock-out kapan saja tanpa blokir GPS atau selfie', function () {
    Carbon::setTestNow(Carbon::create(2026, 12, 9, 10, 30, 0, 'Asia/Jakarta'));

    $setting = AttendanceSetting::current();
    $setting->update([
        'mode' => AttendanceSetting::MODE_FLEXIBLE,
        'work_start_time' => '08:00',
        'work_end_time' => '17:00',
        'require_gps' => true,
        'require_selfie' => true,
    ]);

    $kasir = User::factory()->create(['is_active' => true]);
    $kasir->assignRole('kasir');

    $this->actingAs($kasir)
        ->get('/attendance')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page
            ->component('attendance/index')
            ->where('setting.mode', 'flexible')
        );

    // Clock-in tanpa GPS & selfie di jam 10:30 tetap diterima dan berstatus 'present' pada mode fleksibel
    $this->actingAs($kasir)
        ->post('/attendance/clock-in', [
            'note' => 'Shift siang fleksibel',
        ])
        ->assertRedirect();

    $record = Attendance::where('user_id', $kasir->id)->firstOrFail();
    expect($record->mode_used)->toBe('flexible')
        ->and($record->status)->toBe('present')
        ->and($record->late_minutes)->toBe(0);

    // Clock-out 6 jam kemudian
    Carbon::setTestNow(Carbon::create(2026, 12, 9, 16, 30, 0, 'Asia/Jakarta'));

    $this->actingAs($kasir)
        ->post('/attendance/clock-out', [
            'note' => 'Selesai shift',
        ])
        ->assertRedirect();

    $record->refresh();
    expect($record->clock_out_at)->not->toBeNull()
        ->and($record->work_duration_minutes)->toBe(360)
        ->and($record->early_leave_minutes)->toBe(0);

    Carbon::setTestNow();
});

test('admin dapat mengaktifkan mode absensi ketat dan sistem menegakkan GPS geofence, selfie, IP, dan keterlambatan', function () {
    Storage::fake('public');
    Carbon::setTestNow(Carbon::create(2026, 12, 9, 8, 45, 0, 'Asia/Jakarta'));

    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $teknisi = User::factory()->create(['is_active' => true]);
    $teknisi->assignRole('teknisi');

    // Admin mengubah kebijakan ke Mode Ketat via /attendance/settings
    $this->actingAs($admin)
        ->put('/attendance/settings', [
            'mode' => 'strict',
            'work_start_time' => '08:00',
            'work_end_time' => '17:00',
            'late_tolerance_minutes' => 15,
            'early_leave_tolerance_minutes' => 15,
            'early_clock_in_limit_minutes' => 60,
            'work_days' => [1, 2, 3, 4, 5, 6],
            'enforce_work_days' => true,
            'require_gps' => true,
            'block_outside_geofence' => true,
            'office_latitude' => -6.2000000,
            'office_longitude' => 106.8166667,
            'geofence_radius_meters' => 150,
            'require_selfie' => true,
            'require_selfie_on_clock_out' => false,
            'allow_self_clock_in' => true,
            'allowed_ip_addresses' => '127.0.0.1',
        ])
        ->assertRedirect();

    expect(AttendanceSetting::current()->isStrict())->toBeTrue();

    // 1. Ditolak jika lokasi GPS di luar radius (> 150m)
    $this->actingAs($teknisi)
        ->post('/attendance/clock-in', [
            'latitude' => -6.2100000,
            'longitude' => 106.8200000,
            'photo' => UploadedFile::fake()->image('selfie.jpg'),
        ])
        ->assertSessionHasErrors('latitude');

    // 2. Ditolak jika tanpa foto selfie saat require_selfie = true
    $this->actingAs($teknisi)
        ->post('/attendance/clock-in', [
            'latitude' => -6.2001000,
            'longitude' => 106.8167000,
        ])
        ->assertSessionHasErrors('photo');

    // 3. Ditolak jika IP bukan IP WiFi kantor
    $this->actingAs($teknisi)
        ->withServerVariables(['REMOTE_ADDR' => '203.0.113.55'])
        ->post('/attendance/clock-in', [
            'latitude' => -6.2001000,
            'longitude' => 106.8167000,
            'photo' => UploadedFile::fake()->image('selfie.jpg'),
        ])
        ->assertSessionHasErrors('attendance');

    // 4. Berhasil jika di dalam radius + ada selfie + IP valid, dan otomatis ditandai TERLAMBAT (08:45 vs 08:00 + 15m)
    $this->actingAs($teknisi)
        ->withServerVariables(['REMOTE_ADDR' => '127.0.0.1'])
        ->post('/attendance/clock-in', [
            'latitude' => -6.2001000,
            'longitude' => 106.8167000,
            'photo' => UploadedFile::fake()->image('selfie.jpg'),
        ])
        ->assertRedirect();

    $record = Attendance::where('user_id', $teknisi->id)->firstOrFail();
    expect($record->mode_used)->toBe('strict')
        ->and($record->status)->toBe('late')
        ->and($record->late_minutes)->toBe(45)
        ->and($record->is_geofence_valid)->toBeTrue()
        ->and($record->clock_in_photo_path)->not->toBeNull();

    Carbon::setTestNow();
});

test('pengajuan izin pegawai yang disetujui admin otomatis mencatat kehadiran izin serta monitoring dan export CSV berfungsi', function () {
    $admin = User::factory()->create(['is_active' => true]);
    $admin->assignRole('administrator');

    $kasir = User::factory()->create(['is_active' => true]);
    $kasir->assignRole('kasir');

    // Pegawai non-admin tidak boleh membuka monitoring atau pengaturan kebijakan absensi
    $this->actingAs($kasir)->get('/attendance/monitor')->assertForbidden();
    $this->actingAs($kasir)->get('/attendance/settings')->assertForbidden();

    // Pegawai mengajukan izin 2 hari
    $this->actingAs($kasir)
        ->post('/attendance/leave-requests', [
            'type' => 'sick',
            'start_date' => '2026-12-10',
            'end_date' => '2026-12-11',
            'reason' => 'Demam tinggi dan istirahat di rumah',
        ])
        ->assertRedirect();

    $leave = LeaveRequest::where('user_id', $kasir->id)->firstOrFail();
    expect($leave->status)->toBe('pending');

    // Admin menyetujui izin
    $this->actingAs($admin)
        ->patch("/attendance/leave-requests/{$leave->id}", [
            'status' => 'approved',
            'review_note' => 'Semoga lekas sembuh',
        ])
        ->assertRedirect();

    expect($leave->fresh()->status)->toBe('approved');
    expect(
        Attendance::where('user_id', $kasir->id)
            ->where('status', 'sick')
            ->count()
    )->toBe(2);

    // Admin dapat melihat halaman monitoring & mengekspor CSV
    $this->actingAs($admin)
        ->get('/attendance/monitor?month=2026-12')
        ->assertOk()
        ->assertInertia(fn (Assert $page) => $page->component('attendance/monitor'));

    $this->actingAs($admin)
        ->get('/attendance/monitor/export?month=2026-12')
        ->assertOk()
        ->assertHeader('content-type', 'text/csv; charset=UTF-8');
});
