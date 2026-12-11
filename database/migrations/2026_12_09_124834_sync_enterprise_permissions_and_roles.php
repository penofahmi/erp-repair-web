<?php

use App\Support\Permissions;
use Illuminate\Database\Migrations\Migration;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

return new class extends Migration
{
    public function up(): void
    {
        // Migrasi halus jika database lama masih memakai slug 'pegawai' dan belum ada 'kasir'
        $legacyPegawai = Role::where('name', 'pegawai')->where('guard_name', 'web')->first();
        $hasKasir = Role::where('name', 'kasir')->where('guard_name', 'web')->exists();

        if ($legacyPegawai && ! $hasKasir) {
            $legacyPegawai->update(['name' => 'kasir']);
            app(PermissionRegistrar::class)->forgetCachedPermissions();
        }

        Permissions::seedDefaultRoles();

        // Pastikan baris konfigurasi absensi default tersedia
        if (Schema::hasTable('attendance_settings') && DB::table('attendance_settings')->count() === 0) {
            DB::table('attendance_settings')->insert([
                'mode' => 'flexible',
                'work_start_time' => '08:00',
                'work_end_time' => '17:00',
                'late_tolerance_minutes' => 15,
                'early_leave_tolerance_minutes' => 15,
                'early_clock_in_limit_minutes' => 60,
                'work_days' => json_encode([1, 2, 3, 4, 5, 6]),
                'enforce_work_days' => false,
                'require_gps' => false,
                'block_outside_geofence' => true,
                'geofence_radius_meters' => 150,
                'require_selfie' => false,
                'require_selfie_on_clock_out' => false,
                'allow_self_clock_in' => true,
                'created_at' => now(),
                'updated_at' => now(),
            ]);
        }
    }

    public function down(): void
    {
        // Tidak menghapus role/permission saat rollback untuk menjaga kustomisasi admin
    }
};
