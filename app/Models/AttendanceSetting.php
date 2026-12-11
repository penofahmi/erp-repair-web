<?php

namespace App\Models;

use Illuminate\Database\Eloquent\Model;

class AttendanceSetting extends Model
{
    public const MODE_FLEXIBLE = 'flexible';

    public const MODE_STRICT = 'strict';

    protected $guarded = [];

    protected $attributes = [
        'mode' => self::MODE_FLEXIBLE,
        'work_start_time' => '08:00',
        'work_end_time' => '17:00',
        'late_tolerance_minutes' => 15,
        'early_leave_tolerance_minutes' => 15,
        'early_clock_in_limit_minutes' => 60,
        'enforce_work_days' => false,
        'require_gps' => false,
        'block_outside_geofence' => true,
        'geofence_radius_meters' => 150,
        'require_selfie' => false,
        'require_selfie_on_clock_out' => false,
        'allow_self_clock_in' => true,
    ];

    protected function casts(): array
    {
        return [
            'work_days' => 'array',
            'allowed_ip_addresses' => 'array',
            'enforce_work_days' => 'boolean',
            'require_gps' => 'boolean',
            'block_outside_geofence' => 'boolean',
            'require_selfie' => 'boolean',
            'require_selfie_on_clock_out' => 'boolean',
            'allow_self_clock_in' => 'boolean',
            'office_latitude' => 'float',
            'office_longitude' => 'float',
            'geofence_radius_meters' => 'integer',
            'late_tolerance_minutes' => 'integer',
            'early_leave_tolerance_minutes' => 'integer',
            'early_clock_in_limit_minutes' => 'integer',
        ];
    }

    public static function current(): self
    {
        return self::first() ?? self::create([
            'mode' => self::MODE_FLEXIBLE,
            'work_start_time' => '08:00',
            'work_end_time' => '17:00',
            'late_tolerance_minutes' => 15,
            'early_leave_tolerance_minutes' => 15,
            'early_clock_in_limit_minutes' => 60,
            'work_days' => [1, 2, 3, 4, 5, 6],
            'enforce_work_days' => false,
            'require_gps' => false,
            'block_outside_geofence' => true,
            'geofence_radius_meters' => 150,
            'require_selfie' => false,
            'require_selfie_on_clock_out' => false,
            'allow_self_clock_in' => true,
            'allowed_ip_addresses' => [],
        ]);
    }

    public function isStrict(): bool
    {
        return $this->mode === self::MODE_STRICT;
    }

    public function isFlexible(): bool
    {
        return ! $this->isStrict();
    }

    /**
     * Menghitung jarak Haversine dalam meter antara dua koordinat GPS.
     */
    public static function calculateDistanceMeters(
        float $lat1,
        float $lng1,
        float $lat2,
        float $lng2
    ): int {
        $earthRadius = 6371000.0;
        $dLat = deg2rad($lat2 - $lat1);
        $dLng = deg2rad($lng2 - $lng1);

        $a = sin($dLat / 2) ** 2
            + cos(deg2rad($lat1)) * cos(deg2rad($lat2)) * sin($dLng / 2) ** 2;
        $a = max(0.0, min(1.0, $a));

        $c = 2 * atan2(sqrt($a), sqrt(1 - $a));

        return (int) round($earthRadius * $c);
    }
}
