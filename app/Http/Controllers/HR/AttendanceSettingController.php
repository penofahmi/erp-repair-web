<?php

namespace App\Http\Controllers\HR;

use App\Http\Controllers\Controller;
use App\Models\AttendanceSetting;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AttendanceSettingController extends Controller
{
    /**
     * Halaman Penuh Pengaturan Kebijakan Absensi (Mode Fleksibel vs Mode Ketat).
     */
    public function index(): Response
    {
        $setting = AttendanceSetting::current();

        return Inertia::render('attendance/settings', [
            'setting' => [
                'mode' => $setting->mode,
                'work_start_time' => $setting->work_start_time,
                'work_end_time' => $setting->work_end_time,
                'late_tolerance_minutes' => (int) $setting->late_tolerance_minutes,
                'early_leave_tolerance_minutes' => (int) $setting->early_leave_tolerance_minutes,
                'early_clock_in_limit_minutes' => (int) $setting->early_clock_in_limit_minutes,
                'work_days' => $setting->work_days ?? [1, 2, 3, 4, 5, 6],
                'enforce_work_days' => (bool) $setting->enforce_work_days,
                'require_gps' => (bool) $setting->require_gps,
                'block_outside_geofence' => (bool) $setting->block_outside_geofence,
                'office_latitude' => $setting->office_latitude !== null ? (string) $setting->office_latitude : '',
                'office_longitude' => $setting->office_longitude !== null ? (string) $setting->office_longitude : '',
                'geofence_radius_meters' => (int) $setting->geofence_radius_meters,
                'require_selfie' => (bool) $setting->require_selfie,
                'require_selfie_on_clock_out' => (bool) $setting->require_selfie_on_clock_out,
                'allow_self_clock_in' => (bool) $setting->allow_self_clock_in,
                'allowed_ip_addresses' => implode("\n", (array) ($setting->allowed_ip_addresses ?? [])),
            ],
        ]);
    }

    /**
     * Simpan Pengaturan Kebijakan Absensi oleh Admin.
     */
    public function update(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'mode' => ['required', 'string', Rule::in([AttendanceSetting::MODE_FLEXIBLE, AttendanceSetting::MODE_STRICT])],
            'work_start_time' => ['required', 'date_format:H:i'],
            'work_end_time' => ['required', 'date_format:H:i'],
            'late_tolerance_minutes' => ['required', 'integer', 'min:0', 'max:240'],
            'early_leave_tolerance_minutes' => ['required', 'integer', 'min:0', 'max:240'],
            'early_clock_in_limit_minutes' => ['required', 'integer', 'min:0', 'max:360'],
            'work_days' => ['required', 'array', 'min:1'],
            'work_days.*' => ['integer', 'between:1,7'],
            'enforce_work_days' => ['boolean'],
            'require_gps' => ['boolean'],
            'block_outside_geofence' => ['boolean'],
            'office_latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'office_longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'geofence_radius_meters' => ['required', 'integer', 'min:20', 'max:10000'],
            'require_selfie' => ['boolean'],
            'require_selfie_on_clock_out' => ['boolean'],
            'allow_self_clock_in' => ['boolean'],
            'allowed_ip_addresses' => ['nullable', 'string', 'max:2000'],
        ]);

        $officeLat = $validated['office_latitude'] ?? null;
        $officeLng = $validated['office_longitude'] ?? null;

        if ($validated['mode'] === AttendanceSetting::MODE_STRICT && ! empty($validated['require_gps'])) {
            if ($officeLat === null || $officeLat === '' || $officeLng === null || $officeLng === '') {
                return back()->withErrors([
                    'office_latitude' => 'Koordinat latitude & longitude kantor wajib diisi saat verifikasi GPS diaktifkan.',
                ])->withInput();
            }
        }

        $ipLines = preg_split('/[\r\n,]+/', (string) ($validated['allowed_ip_addresses'] ?? '')) ?: [];
        $cleanIps = array_values(array_unique(array_filter(array_map('trim', $ipLines))));

        $invalidIps = array_values(array_filter(
            $cleanIps,
            fn (string $ip) => filter_var($ip, FILTER_VALIDATE_IP) === false
        ));

        if (count($invalidIps) > 0) {
            return back()->withErrors([
                'allowed_ip_addresses' => 'Format alamat IP tidak valid: '.implode(', ', $invalidIps).'. Gunakan IPv4/IPv6 tunggal yang valid (misal: 192.168.1.10).',
            ])->withInput();
        }

        $setting = AttendanceSetting::current();
        $setting->update([
            'mode' => $validated['mode'],
            'work_start_time' => $validated['work_start_time'],
            'work_end_time' => $validated['work_end_time'],
            'late_tolerance_minutes' => (int) $validated['late_tolerance_minutes'],
            'early_leave_tolerance_minutes' => (int) $validated['early_leave_tolerance_minutes'],
            'early_clock_in_limit_minutes' => (int) $validated['early_clock_in_limit_minutes'],
            'work_days' => array_values(array_unique(array_map('intval', $validated['work_days']))),
            'enforce_work_days' => (bool) ($validated['enforce_work_days'] ?? false),
            'require_gps' => (bool) ($validated['require_gps'] ?? false),
            'block_outside_geofence' => (bool) ($validated['block_outside_geofence'] ?? true),
            'office_latitude' => $officeLat !== '' && $officeLat !== null
                ? (float) $officeLat
                : null,
            'office_longitude' => $officeLng !== '' && $officeLng !== null
                ? (float) $officeLng
                : null,
            'geofence_radius_meters' => (int) $validated['geofence_radius_meters'],
            'require_selfie' => (bool) ($validated['require_selfie'] ?? false),
            'require_selfie_on_clock_out' => (bool) ($validated['require_selfie_on_clock_out'] ?? false),
            'allow_self_clock_in' => (bool) ($validated['allow_self_clock_in'] ?? true),
            'allowed_ip_addresses' => $cleanIps,
        ]);

        $modeLabel = $setting->isStrict() ? 'Mode Ketat (Strict)' : 'Mode Fleksibel';

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Kebijakan absensi berhasil diperbarui ke {$modeLabel}.",
        ]);

        return back();
    }
}
