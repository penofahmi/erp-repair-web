<?php

use Illuminate\Database\Migrations\Migration;
use Illuminate\Database\Schema\Blueprint;
use Illuminate\Support\Facades\Schema;

return new class extends Migration
{
    public function up(): void
    {
        Schema::create('attendance_settings', function (Blueprint $table) {
            $table->id();
            $table->string('mode', 20)->default('flexible');
            $table->string('work_start_time', 5)->default('08:00');
            $table->string('work_end_time', 5)->default('17:00');
            $table->unsignedSmallInteger('late_tolerance_minutes')->default(15);
            $table->unsignedSmallInteger('early_leave_tolerance_minutes')->default(15);
            $table->unsignedSmallInteger('early_clock_in_limit_minutes')->default(60);
            $table->json('work_days')->nullable();
            $table->boolean('enforce_work_days')->default(false);
            $table->boolean('require_gps')->default(false);
            $table->boolean('block_outside_geofence')->default(true);
            $table->decimal('office_latitude', 10, 7)->nullable();
            $table->decimal('office_longitude', 10, 7)->nullable();
            $table->unsignedInteger('geofence_radius_meters')->default(150);
            $table->boolean('require_selfie')->default(false);
            $table->boolean('require_selfie_on_clock_out')->default(false);
            $table->boolean('allow_self_clock_in')->default(true);
            $table->json('allowed_ip_addresses')->nullable();
            $table->timestamps();
        });
    }

    public function down(): void
    {
        Schema::dropIfExists('attendance_settings');
    }
};
