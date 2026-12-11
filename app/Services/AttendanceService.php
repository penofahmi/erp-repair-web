<?php

namespace App\Services;

use App\Models\Attendance;
use App\Models\AttendanceSetting;
use App\Models\LeaveRequest;
use App\Models\User;
use Carbon\Carbon;
use Carbon\CarbonPeriod;
use Illuminate\Database\QueryException;
use Illuminate\Http\UploadedFile;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Storage;
use Illuminate\Validation\ValidationException;

class AttendanceService
{
    /**
     * Proses Clock-In pegawai sesuai mode aktif (Fleksibel atau Ketat).
     *
     * @param  array{latitude?: float|null, longitude?: float|null, note?: string|null}  $payload
     */
    public function clockIn(User $user, array $payload, ?UploadedFile $photo, string $ip): Attendance
    {
        $setting = AttendanceSetting::current();

        if (! $setting->allow_self_clock_in) {
            throw ValidationException::withMessages([
                'attendance' => 'Absensi mandiri saat ini sedang dinonaktifkan oleh Administrator.',
            ]);
        }

        $now = Carbon::now();
        $today = $now->toDateString();

        $existing = Attendance::where('user_id', $user->id)
            ->whereDate('attendance_date', $today)
            ->first();

        if ($existing && $existing->clock_in_at) {
            throw ValidationException::withMessages([
                'attendance' => 'Anda sudah melakukan absen masuk hari ini.',
            ]);
        }

        if ($existing && in_array($existing->status, ['leave', 'sick', 'annual'], true)) {
            throw ValidationException::withMessages([
                'attendance' => 'Anda tercatat sedang cuti/izin/sakit yang telah disetujui hari ini. Hubungi admin untuk koreksi manual jika masuk bekerja.',
            ]);
        }

        $flags = [];
        $status = 'present';
        $lateMinutes = 0;
        $distanceMeters = null;
        $isGeofenceValid = true;

        $lat = isset($payload['latitude']) && $payload['latitude'] !== '' ? (float) $payload['latitude'] : null;
        $lng = isset($payload['longitude']) && $payload['longitude'] !== '' ? (float) $payload['longitude'] : null;

        if ($lat !== null && $lng !== null && $setting->office_latitude !== null && $setting->office_longitude !== null) {
            $distanceMeters = AttendanceSetting::calculateDistanceMeters(
                $lat,
                $lng,
                (float) $setting->office_latitude,
                (float) $setting->office_longitude
            );
        }

        if ($setting->isStrict()) {
            // 1. Cek Hari Kerja Aktif
            $workDays = is_array($setting->work_days) && count($setting->work_days) > 0
                ? array_map('intval', $setting->work_days)
                : [1, 2, 3, 4, 5, 6];

            if ($setting->enforce_work_days && ! in_array($now->dayOfWeekIso, $workDays, true)) {
                throw ValidationException::withMessages([
                    'attendance' => 'Hari ini bukan hari kerja terjadwal pada mode absensi ketat.',
                ]);
            }

            // 2. Cek Batas Absen Terlalu Awal
            $shiftStart = Carbon::createFromFormat('Y-m-d H:i', $today.' '.$setting->work_start_time, $now->timezone);
            $earliestAllowed = $shiftStart->copy()->subMinutes((int) $setting->early_clock_in_limit_minutes);

            if ($setting->early_clock_in_limit_minutes > 0 && $now->lt($earliestAllowed)) {
                throw ValidationException::withMessages([
                    'attendance' => 'Mode Ketat: Absen masuk baru dibuka pukul '.$earliestAllowed->format('H:i').'.',
                ]);
            }

            // 3. Cek Whitelist IP Kantor (jika dikonfigurasi)
            $allowedIps = array_values(array_filter(array_map('trim', (array) ($setting->allowed_ip_addresses ?? []))));
            if (count($allowedIps) > 0 && ! in_array($ip, $allowedIps, true)) {
                throw ValidationException::withMessages([
                    'attendance' => "Mode Ketat: Alamat IP Anda ({$ip}) tidak terdaftar pada jaringan kantor yang diizinkan.",
                ]);
            }

            // 4. Cek GPS Geofence (jika diaktifkan)
            if ($setting->require_gps) {
                if ($lat === null || $lng === null) {
                    throw ValidationException::withMessages([
                        'latitude' => 'Mode Ketat mewajibkan izin lokasi GPS aktif sebelum melakukan absen masuk.',
                    ]);
                }

                if ($setting->office_latitude !== null && $setting->office_longitude !== null && $distanceMeters !== null) {
                    if ($distanceMeters > (int) $setting->geofence_radius_meters) {
                        $isGeofenceValid = false;
                        $flags[] = 'outside_geofence';

                        if ($setting->block_outside_geofence) {
                            throw ValidationException::withMessages([
                                'latitude' => "Lokasi Anda berada {$distanceMeters}m dari toko (batas maksimal {$setting->geofence_radius_meters}m).",
                            ]);
                        }
                    }
                }
            }

            // 5. Cek Foto Selfie Wajib (jika diaktifkan)
            if ($setting->require_selfie && ! $photo) {
                throw ValidationException::withMessages([
                    'photo' => 'Mode Ketat mewajibkan foto selfie sebagai bukti kehadiran saat absen masuk.',
                ]);
            }

            // 6. Hitung Keterlambatan terhadap Jam Masuk + Toleransi
            $lateDeadline = $shiftStart->copy()->addMinutes((int) $setting->late_tolerance_minutes);
            if ($now->gt($lateDeadline)) {
                $lateMinutes = (int) max(1, $shiftStart->diffInMinutes($now));
                $status = 'late';
                $flags[] = 'late';
            }
        }

        $photoPath = null;
        if ($photo) {
            $photoPath = $photo->store('attendance/selfies/'.$now->format('Y-m'), 'public');
        }

        $attributes = [
            'mode_used' => $setting->mode,
            'clock_in_at' => $now,
            'status' => $status,
            'late_minutes' => $lateMinutes,
            'clock_in_lat' => $lat,
            'clock_in_lng' => $lng,
            'clock_in_distance_meters' => $distanceMeters,
            'clock_in_ip' => $ip,
            'clock_in_photo_path' => $photoPath,
            'clock_in_note' => isset($payload['note']) && trim((string) $payload['note']) !== ''
                ? trim((string) $payload['note'])
                : null,
            'is_geofence_valid' => $isGeofenceValid,
            'flags' => array_values(array_unique($flags)),
        ];

        try {
            return DB::transaction(function () use ($user, $today, $attributes) {
                $lockedExisting = Attendance::where('user_id', $user->id)
                    ->whereDate('attendance_date', $today)
                    ->lockForUpdate()
                    ->first();

                if ($lockedExisting && $lockedExisting->clock_in_at) {
                    throw ValidationException::withMessages([
                        'attendance' => 'Anda sudah melakukan absen masuk hari ini.',
                    ]);
                }

                if ($lockedExisting && in_array($lockedExisting->status, ['leave', 'sick', 'annual'], true)) {
                    throw ValidationException::withMessages([
                        'attendance' => 'Anda tercatat sedang cuti/izin/sakit yang telah disetujui hari ini.',
                    ]);
                }

                if ($lockedExisting) {
                    $lockedExisting->update($attributes);

                    return $lockedExisting->fresh();
                }

                return Attendance::create(array_merge([
                    'user_id' => $user->id,
                    'attendance_date' => $today,
                ], $attributes));
            });
        } catch (QueryException $e) {
            if ($photoPath) {
                Storage::disk('public')->delete($photoPath);
            }

            throw ValidationException::withMessages([
                'attendance' => 'Anda sudah melakukan absen masuk hari ini.',
            ]);
        } catch (\Throwable $e) {
            if ($photoPath) {
                Storage::disk('public')->delete($photoPath);
            }

            throw $e;
        }
    }

    /**
     * Proses Clock-Out pegawai sesuai mode aktif (Fleksibel atau Ketat).
     *
     * @param  array{latitude?: float|null, longitude?: float|null, note?: string|null}  $payload
     */
    public function clockOut(User $user, array $payload, ?UploadedFile $photo, string $ip): Attendance
    {
        $setting = AttendanceSetting::current();
        $now = Carbon::now();
        $today = $now->toDateString();

        $attendance = Attendance::where('user_id', $user->id)
            ->whereDate('attendance_date', $today)
            ->first();

        // Dukung shift malam / lembur lewat tengah malam: cari absen terbuka dari kemarin jika hari ini belum ada
        if (! $attendance || ! $attendance->clock_in_at) {
            $yesterdayOpen = Attendance::where('user_id', $user->id)
                ->whereDate('attendance_date', $now->copy()->subDay()->toDateString())
                ->whereNotNull('clock_in_at')
                ->whereNull('clock_out_at')
                ->first();

            if ($yesterdayOpen) {
                $attendance = $yesterdayOpen;
            }
        }

        if (! $attendance || ! $attendance->clock_in_at) {
            throw ValidationException::withMessages([
                'attendance' => 'Anda belum melakukan absen masuk hari ini.',
            ]);
        }

        if ($attendance->clock_out_at) {
            throw ValidationException::withMessages([
                'attendance' => 'Anda sudah melakukan absen pulang hari ini.',
            ]);
        }

        $flags = is_array($attendance->flags) ? $attendance->flags : [];
        $distanceMeters = null;
        $isGeofenceValid = (bool) $attendance->is_geofence_valid;

        $lat = isset($payload['latitude']) && $payload['latitude'] !== '' ? (float) $payload['latitude'] : null;
        $lng = isset($payload['longitude']) && $payload['longitude'] !== '' ? (float) $payload['longitude'] : null;

        if ($lat !== null && $lng !== null && $setting->office_latitude !== null && $setting->office_longitude !== null) {
            $distanceMeters = AttendanceSetting::calculateDistanceMeters(
                $lat,
                $lng,
                (float) $setting->office_latitude,
                (float) $setting->office_longitude
            );
        }

        $earlyLeaveMinutes = 0;
        $overtimeMinutes = 0;

        if ($setting->isStrict()) {
            $allowedIps = array_values(array_filter(array_map('trim', (array) ($setting->allowed_ip_addresses ?? []))));
            if (count($allowedIps) > 0 && ! in_array($ip, $allowedIps, true)) {
                throw ValidationException::withMessages([
                    'attendance' => "Mode Ketat: Alamat IP Anda ({$ip}) tidak terdaftar pada jaringan kantor yang diizinkan.",
                ]);
            }

            if ($setting->require_gps) {
                if ($lat === null || $lng === null) {
                    throw ValidationException::withMessages([
                        'latitude' => 'Mode Ketat mewajibkan izin lokasi GPS aktif saat absen pulang.',
                    ]);
                }

                if ($setting->office_latitude !== null && $setting->office_longitude !== null && $distanceMeters !== null) {
                    if ($distanceMeters > (int) $setting->geofence_radius_meters) {
                        $isGeofenceValid = false;
                        $flags[] = 'clock_out_outside_geofence';

                        if ($setting->block_outside_geofence) {
                            throw ValidationException::withMessages([
                                'latitude' => "Lokasi Anda berada {$distanceMeters}m dari toko (batas maksimal {$setting->geofence_radius_meters}m).",
                            ]);
                        }
                    }
                }
            }

            if ($setting->require_selfie_on_clock_out && ! $photo) {
                throw ValidationException::withMessages([
                    'photo' => 'Mode Ketat mewajibkan foto selfie saat absen pulang.',
                ]);
            }

            $attendanceDateStr = $attendance->attendance_date->toDateString();
            $shiftStart = Carbon::createFromFormat('Y-m-d H:i', $attendanceDateStr.' '.$setting->work_start_time, $now->timezone);
            $shiftEnd = Carbon::createFromFormat('Y-m-d H:i', $attendanceDateStr.' '.$setting->work_end_time, $now->timezone);
            if ($shiftEnd->lte($shiftStart)) {
                $shiftEnd->addDay();
            }
            $earlyCutoff = $shiftEnd->copy()->subMinutes((int) $setting->early_leave_tolerance_minutes);

            if ($now->lt($earlyCutoff)) {
                $earlyLeaveMinutes = (int) max(1, $now->diffInMinutes($shiftEnd));
                $flags[] = 'early_leave';
            } elseif ($now->gt($shiftEnd)) {
                $overtimeMinutes = (int) $shiftEnd->diffInMinutes($now);
            }
        }

        $photoPath = null;
        if ($photo) {
            $photoPath = $photo->store('attendance/selfies/'.$now->format('Y-m'), 'public');
        }

        $workDurationMinutes = (int) max(0, $attendance->clock_in_at->diffInMinutes($now));

        $attendance->update([
            'clock_out_at' => $now,
            'work_duration_minutes' => $workDurationMinutes,
            'early_leave_minutes' => $earlyLeaveMinutes,
            'overtime_minutes' => $overtimeMinutes,
            'clock_out_lat' => $lat,
            'clock_out_lng' => $lng,
            'clock_out_distance_meters' => $distanceMeters,
            'clock_out_ip' => $ip,
            'clock_out_photo_path' => $photoPath,
            'clock_out_note' => isset($payload['note']) && trim((string) $payload['note']) !== ''
                ? trim((string) $payload['note'])
                : null,
            'is_geofence_valid' => $isGeofenceValid,
            'flags' => array_values(array_unique($flags)),
        ]);

        return $attendance->fresh();
    }

    /**
     * Menyetujui / Menolak pengajuan Izin / Sakit / Cuti dan otomatis mencatat absensi jika disetujui.
     */
    public function reviewLeaveRequest(
        LeaveRequest $leaveRequest,
        User $reviewer,
        string $decision,
        ?string $note = null
    ): LeaveRequest {
        return DB::transaction(function () use ($leaveRequest, $reviewer, $decision, $note) {
            $lockedLeave = LeaveRequest::whereKey($leaveRequest->id)->lockForUpdate()->firstOrFail();

            if ($lockedLeave->status !== 'pending') {
                throw ValidationException::withMessages([
                    'status' => 'Pengajuan izin/cuti ini sudah diproses sebelumnya dan tidak dapat diubah ulang.',
                ]);
            }

            if ($lockedLeave->user_id === $reviewer->id) {
                throw ValidationException::withMessages([
                    'status' => 'Anda tidak dapat menyetujui atau menolak pengajuan izin milik Anda sendiri.',
                ]);
            }

            $lockedLeave->update([
                'status' => $decision,
                'reviewed_by' => $reviewer->id,
                'reviewed_at' => Carbon::now(),
                'review_note' => $note && trim($note) !== '' ? trim($note) : null,
            ]);

            if ($decision === 'approved') {
                $period = CarbonPeriod::create($lockedLeave->start_date, $lockedLeave->end_date);
                $setting = AttendanceSetting::current();
                $isFullDayOff = in_array($lockedLeave->type, ['leave', 'sick', 'annual'], true);

                foreach ($period as $date) {
                    $updateData = [
                        'mode_used' => $setting->mode,
                        'status' => $lockedLeave->type,
                        'approved_by' => $reviewer->id,
                        'admin_notes' => 'Disetujui otomatis dari pengajuan '.strtoupper($lockedLeave->type).': '.$lockedLeave->reason,
                    ];

                    if ($isFullDayOff) {
                        $updateData = array_merge($updateData, [
                            'clock_in_at' => null,
                            'clock_out_at' => null,
                            'late_minutes' => 0,
                            'early_leave_minutes' => 0,
                            'work_duration_minutes' => 0,
                            'overtime_minutes' => 0,
                            'flags' => [],
                        ]);
                    }

                    Attendance::updateOrCreate(
                        [
                            'user_id' => $lockedLeave->user_id,
                            'attendance_date' => $date->toDateString(),
                        ],
                        $updateData
                    );
                }
            }

            return $lockedLeave->fresh();
        });
    }
}
