<?php

namespace App\Http\Controllers\HR;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceSetting;
use App\Models\LeaveRequest;
use App\Services\AttendanceService;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class AttendanceController extends Controller
{
    public function __construct(public AttendanceService $attendanceService) {}

    /**
     * Halaman Absensi Harian Pegawai (Clock-In/Out, Riwayat Pribadi, Pengajuan Izin/Cuti).
     */
    public function index(Request $request): Response
    {
        $user = $request->user();
        $setting = AttendanceSetting::current();
        $now = Carbon::now();
        $today = $now->toDateString();

        $monthParam = (string) $request->input('month', $now->format('Y-m'));
        if (! preg_match('/^(\d{4})-(\d{2})$/', $monthParam, $matches) || ! checkdate((int) $matches[2], 1, (int) $matches[1])) {
            $monthParam = $now->format('Y-m');
        }

        $monthStart = Carbon::createFromFormat('Y-m-d', $monthParam.'-01')->startOfMonth();
        $monthEnd = $monthStart->copy()->endOfMonth();

        $todayRecord = Attendance::where('user_id', $user->id)
            ->whereDate('attendance_date', $today)
            ->first();

        // Jika belum ada absen hari ini, cek apakah masih ada shift kemarin yang belum clock-out
        if (! $todayRecord) {
            $openYesterday = Attendance::where('user_id', $user->id)
                ->whereDate('attendance_date', $now->copy()->subDay()->toDateString())
                ->whereNotNull('clock_in_at')
                ->whereNull('clock_out_at')
                ->first();

            if ($openYesterday) {
                $todayRecord = $openYesterday;
            }
        }

        $history = Attendance::where('user_id', $user->id)
            ->whereBetween('attendance_date', [$monthStart->toDateString(), $monthEnd->toDateString()])
            ->orderByDesc('attendance_date')
            ->get()
            ->map(fn (Attendance $att) => $this->formatAttendance($att))
            ->values();

        $leaveRequests = LeaveRequest::with('reviewer:id,name')
            ->where('user_id', $user->id)
            ->latest('id')
            ->take(20)
            ->get()
            ->map(fn (LeaveRequest $lr) => [
                'id' => $lr->id,
                'type' => $lr->type,
                'start_date' => $lr->start_date->toDateString(),
                'end_date' => $lr->end_date->toDateString(),
                'reason' => $lr->reason,
                'status' => $lr->status,
                'reviewer_name' => $lr->reviewer?->name,
                'review_note' => $lr->review_note,
                'created_at' => $lr->created_at?->toIso8601String(),
            ])
            ->values();

        $monthlySummary = [
            'present_days' => $history->whereIn('status', ['present', 'late', 'half_day'])->count(),
            'late_days' => $history->where('status', 'late')->count(),
            'leave_days' => $history->whereIn('status', ['leave', 'sick', 'annual', 'remote'])->count(),
            'total_work_minutes' => (int) $history->sum('work_duration_minutes'),
            'total_overtime_minutes' => (int) $history->sum('overtime_minutes'),
        ];

        return Inertia::render('attendance/index', [
            'setting' => [
                'mode' => $setting->mode,
                'work_start_time' => $setting->work_start_time,
                'work_end_time' => $setting->work_end_time,
                'late_tolerance_minutes' => $setting->late_tolerance_minutes,
                'early_leave_tolerance_minutes' => $setting->early_leave_tolerance_minutes,
                'early_clock_in_limit_minutes' => $setting->early_clock_in_limit_minutes,
                'work_days' => $setting->work_days ?? [1, 2, 3, 4, 5, 6],
                'enforce_work_days' => (bool) $setting->enforce_work_days,
                'require_gps' => (bool) $setting->require_gps,
                'block_outside_geofence' => (bool) $setting->block_outside_geofence,
                'office_latitude' => $setting->office_latitude,
                'office_longitude' => $setting->office_longitude,
                'geofence_radius_meters' => $setting->geofence_radius_meters,
                'require_selfie' => (bool) $setting->require_selfie,
                'require_selfie_on_clock_out' => (bool) $setting->require_selfie_on_clock_out,
                'allow_self_clock_in' => (bool) $setting->allow_self_clock_in,
            ],
            'todayRecord' => $todayRecord ? $this->formatAttendance($todayRecord) : null,
            'history' => $history,
            'leaveRequests' => $leaveRequests,
            'monthlySummary' => $monthlySummary,
            'filters' => [
                'month' => $monthParam,
            ],
        ]);
    }

    public function clockIn(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'note' => ['nullable', 'string', 'max:500'],
            'photo' => ['nullable', 'image', 'mimes:jpeg,jpg,png,webp', 'max:4096'],
        ]);

        $attendance = $this->attendanceService->clockIn(
            $request->user(),
            $validated,
            $request->file('photo'),
            (string) $request->ip()
        );

        $statusMsg = $attendance->status === 'late'
            ? "Absen masuk tercatat (Terlambat {$attendance->late_minutes} menit)."
            : 'Absen masuk berhasil dicatat. Selamat bekerja!';

        Inertia::flash('toast', [
            'type' => $attendance->status === 'late' ? 'warning' : 'success',
            'message' => $statusMsg,
        ]);

        return back();
    }

    public function clockOut(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'latitude' => ['nullable', 'numeric', 'between:-90,90'],
            'longitude' => ['nullable', 'numeric', 'between:-180,180'],
            'note' => ['nullable', 'string', 'max:500'],
            'photo' => ['nullable', 'image', 'mimes:jpeg,jpg,png,webp', 'max:4096'],
        ]);

        $attendance = $this->attendanceService->clockOut(
            $request->user(),
            $validated,
            $request->file('photo'),
            (string) $request->ip()
        );

        $hours = intdiv((int) $attendance->work_duration_minutes, 60);
        $mins = (int) $attendance->work_duration_minutes % 60;

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Absen pulang berhasil dicatat. Total durasi kerja: {$hours}j {$mins}m.",
        ]);

        return back();
    }

    public function storeLeaveRequest(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'type' => ['required', 'string', Rule::in(['leave', 'sick', 'annual', 'remote'])],
            'start_date' => ['required', 'date'],
            'end_date' => ['required', 'date', 'after_or_equal:start_date'],
            'reason' => ['required', 'string', 'min:5', 'max:1000'],
        ], [
            'end_date.after_or_equal' => 'Tanggal selesai harus sama atau setelah tanggal mulai.',
            'reason.min' => 'Alasan pengajuan minimal 5 karakter.',
        ]);

        $startDate = Carbon::parse($validated['start_date'])->startOfDay();
        $endDate = Carbon::parse($validated['end_date'])->startOfDay();

        if ($startDate->diffInDays($endDate) > 60) {
            return back()->withErrors([
                'end_date' => 'Durasi pengajuan izin/cuti maksimal 60 hari dalam satu pengajuan.',
            ])->withInput();
        }

        $hasOverlap = LeaveRequest::where('user_id', $request->user()->id)
            ->whereIn('status', ['pending', 'approved'])
            ->whereDate('start_date', '<=', $endDate->toDateString())
            ->whereDate('end_date', '>=', $startDate->toDateString())
            ->exists();

        if ($hasOverlap) {
            return back()->withErrors([
                'start_date' => 'Rentang tanggal bertabrakan dengan pengajuan izin/cuti Anda yang sudah ada.',
            ])->withInput();
        }

        LeaveRequest::create([
            'user_id' => $request->user()->id,
            'type' => $validated['type'],
            'start_date' => $startDate->toDateString(),
            'end_date' => $endDate->toDateString(),
            'reason' => trim($validated['reason']),
            'status' => 'pending',
        ]);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Pengajuan izin/cuti berhasil dikirim dan menunggu persetujuan admin.',
        ]);

        return back();
    }

    /**
     * @return array<string, mixed>
     */
    protected function formatAttendance(Attendance $att): array
    {
        return [
            'id' => $att->id,
            'attendance_date' => $att->attendance_date->toDateString(),
            'mode_used' => $att->mode_used,
            'clock_in_at' => $att->clock_in_at?->toIso8601String(),
            'clock_out_at' => $att->clock_out_at?->toIso8601String(),
            'status' => $att->status,
            'late_minutes' => (int) $att->late_minutes,
            'early_leave_minutes' => (int) $att->early_leave_minutes,
            'work_duration_minutes' => (int) $att->work_duration_minutes,
            'overtime_minutes' => (int) $att->overtime_minutes,
            'clock_in_distance_meters' => $att->clock_in_distance_meters,
            'clock_out_distance_meters' => $att->clock_out_distance_meters,
            'clock_in_photo_url' => $att->clock_in_photo_path ? asset('storage/'.$att->clock_in_photo_path) : null,
            'clock_out_photo_url' => $att->clock_out_photo_path ? asset('storage/'.$att->clock_out_photo_path) : null,
            'clock_in_note' => $att->clock_in_note,
            'clock_out_note' => $att->clock_out_note,
            'is_geofence_valid' => (bool) $att->is_geofence_valid,
            'flags' => $att->flags ?? [],
            'admin_notes' => $att->admin_notes,
        ];
    }
}
