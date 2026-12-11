<?php

namespace App\Http\Controllers\HR;

use App\Http\Controllers\Controller;
use App\Models\Attendance;
use App\Models\AttendanceSetting;
use App\Models\LeaveRequest;
use App\Models\User;
use App\Services\AttendanceService;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Symfony\Component\HttpFoundation\StreamedResponse;

class AttendanceMonitorController extends Controller
{
    public function __construct(public AttendanceService $attendanceService) {}

    /**
     * Halaman Monitoring & Rekap Absensi Tim + Persetujuan Izin/Cuti.
     */
    public function index(Request $request): Response
    {
        $setting = AttendanceSetting::current();
        $now = Carbon::now();

        $rawDate = trim((string) $request->input('date', ''));
        $dateFilter = (preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $rawDate, $dMatch) && checkdate((int) $dMatch[2], (int) $dMatch[3], (int) $dMatch[1]))
            ? $rawDate
            : $now->toDateString();

        $rawMonth = trim((string) $request->input('month', ''));
        $monthFilter = (preg_match('/^(\d{4})-(\d{2})$/', $rawMonth, $mMatch) && checkdate((int) $mMatch[2], 1, (int) $mMatch[1]))
            ? $rawMonth
            : '';

        $userIdFilter = $request->filled('user_id') && $request->input('user_id') !== 'all'
            ? (int) $request->input('user_id')
            : null;
        $statusFilter = (string) ($request->input('status') ?: 'all');

        $query = Attendance::with(['user.roles', 'approver:id,name']);

        if ($monthFilter !== '') {
            $start = Carbon::createFromFormat('Y-m-d', $monthFilter.'-01')->startOfMonth();
            $end = $start->copy()->endOfMonth();
            $query->whereBetween('attendance_date', [$start->toDateString(), $end->toDateString()]);
        } else {
            $query->whereDate('attendance_date', $dateFilter);
        }

        if ($userIdFilter) {
            $query->where('user_id', $userIdFilter);
        }

        if ($statusFilter !== 'all') {
            $query->where('status', $statusFilter);
        }

        $records = $query
            ->orderByDesc('attendance_date')
            ->orderByDesc('clock_in_at')
            ->paginate($this->resolvePerPage($request))
            ->withQueryString()
            ->through(fn (Attendance $att) => [
                'id' => $att->id,
                'user_id' => $att->user_id,
                'user_name' => $att->user?->name ?? '-',
                'user_role' => $att->user?->roles->first()?->name ?? '-',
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
                'clock_in_ip' => $att->clock_in_ip,
                'clock_in_photo_url' => $att->clock_in_photo_path ? asset('storage/'.$att->clock_in_photo_path) : null,
                'clock_out_photo_url' => $att->clock_out_photo_path ? asset('storage/'.$att->clock_out_photo_path) : null,
                'clock_in_note' => $att->clock_in_note,
                'clock_out_note' => $att->clock_out_note,
                'is_geofence_valid' => (bool) $att->is_geofence_valid,
                'flags' => $att->flags ?? [],
                'admin_notes' => $att->admin_notes,
            ]);

        $activeStaffCount = User::where('is_active', true)->count();
        $todayStats = Attendance::whereDate('attendance_date', $dateFilter)
            ->whereHas('user', fn ($q) => $q->where('is_active', true))
            ->get();

        $accountedActiveCount = $todayStats->where('status', '!=', 'absent')->count();

        $summary = [
            'active_staff' => $activeStaffCount,
            'present_count' => $todayStats->whereIn('status', ['present', 'late', 'half_day'])->count(),
            'late_count' => $todayStats->where('status', 'late')->count(),
            'leave_count' => $todayStats->whereIn('status', ['leave', 'sick', 'annual', 'remote'])->count(),
            'not_clocked_in' => max(0, $activeStaffCount - $accountedActiveCount),
            'pending_leaves' => LeaveRequest::where('status', 'pending')->count(),
        ];

        $leaveRequests = LeaveRequest::with(['user.roles', 'reviewer:id,name'])
            ->orderByRaw("CASE status WHEN 'pending' THEN 0 WHEN 'approved' THEN 1 ELSE 2 END")
            ->latest('id')
            ->take(40)
            ->get()
            ->map(fn (LeaveRequest $lr) => [
                'id' => $lr->id,
                'user_id' => $lr->user_id,
                'user_name' => $lr->user?->name ?? '-',
                'user_role' => $lr->user?->roles->first()?->name ?? '-',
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

        $employees = User::where('is_active', true)
            ->orderBy('name')
            ->get(['id', 'name']);

        return Inertia::render('attendance/monitor', [
            'setting' => [
                'mode' => $setting->mode,
                'work_start_time' => $setting->work_start_time,
                'work_end_time' => $setting->work_end_time,
            ],
            'records' => $records,
            'summary' => $summary,
            'leaveRequests' => $leaveRequests,
            'employees' => $employees,
            'filters' => [
                'date' => $dateFilter,
                'month' => $monthFilter,
                'user_id' => $userIdFilter ? (string) $userIdFilter : 'all',
                'status' => $statusFilter,
                'per_page' => $this->resolvePerPageParam($request),
            ],
        ]);
    }

    /**
     * Input atau Koreksi Absensi Manual oleh Admin/HR.
     */
    public function storeManual(Request $request): RedirectResponse
    {
        $validated = $request->validate([
            'user_id' => ['required', 'integer', Rule::exists('users', 'id')],
            'attendance_date' => ['required', 'date'],
            'status' => ['required', 'string', Rule::in(['present', 'late', 'half_day', 'absent', 'leave', 'sick', 'annual', 'remote'])],
            'clock_in_time' => ['nullable', 'date_format:H:i'],
            'clock_out_time' => ['nullable', 'date_format:H:i'],
            'admin_notes' => ['nullable', 'string', 'max:1000'],
        ]);

        $date = Carbon::parse($validated['attendance_date'])->toDateString();
        $isNonWorkingStatus = in_array($validated['status'], ['absent', 'leave', 'sick', 'annual'], true);

        $clockInAt = (! $isNonWorkingStatus && ! empty($validated['clock_in_time']))
            ? Carbon::createFromFormat('Y-m-d H:i', $date.' '.$validated['clock_in_time'])
            : null;
        $clockOutAt = (! $isNonWorkingStatus && ! empty($validated['clock_out_time']))
            ? Carbon::createFromFormat('Y-m-d H:i', $date.' '.$validated['clock_out_time'])
            : null;

        $setting = AttendanceSetting::current();

        if ($clockInAt && $clockOutAt && $clockOutAt->lt($clockInAt)) {
            $shiftStartRef = Carbon::createFromFormat('Y-m-d H:i', $date.' '.$setting->work_start_time);
            $shiftEndRef = Carbon::createFromFormat('Y-m-d H:i', $date.' '.$setting->work_end_time);
            if ($shiftEndRef->lte($shiftStartRef)) {
                $clockOutAt->addDay();
            } else {
                return back()->withErrors([
                    'clock_out_time' => 'Jam pulang tidak boleh lebih awal dari jam masuk.',
                ])->withInput();
            }
        }

        $workDuration = ($clockInAt && $clockOutAt && $clockOutAt->gte($clockInAt))
            ? (int) $clockInAt->diffInMinutes($clockOutAt)
            : 0;

        $lateMinutes = 0;
        $earlyLeaveMinutes = 0;
        $overtimeMinutes = 0;
        $flags = [];

        if (! $isNonWorkingStatus && $clockInAt) {
            $shiftStart = Carbon::createFromFormat('Y-m-d H:i', $date.' '.$setting->work_start_time);
            $shiftEnd = Carbon::createFromFormat('Y-m-d H:i', $date.' '.$setting->work_end_time);
            if ($shiftEnd->lte($shiftStart)) {
                $shiftEnd->addDay();
            }

            if ($validated['status'] === 'late') {
                $lateDeadline = $shiftStart->copy()->addMinutes((int) $setting->late_tolerance_minutes);
                if ($clockInAt->gt($lateDeadline)) {
                    $lateMinutes = (int) max(1, $shiftStart->diffInMinutes($clockInAt));
                }
                $flags[] = 'late';
            }

            if ($clockOutAt) {
                $earlyCutoff = $shiftEnd->copy()->subMinutes((int) $setting->early_leave_tolerance_minutes);
                if ($clockOutAt->lt($earlyCutoff)) {
                    $earlyLeaveMinutes = (int) max(1, $clockOutAt->diffInMinutes($shiftEnd));
                    $flags[] = 'early_leave';
                } elseif ($clockOutAt->gt($shiftEnd)) {
                    $overtimeMinutes = (int) $shiftEnd->diffInMinutes($clockOutAt);
                }
            }
        }

        Attendance::updateOrCreate(
            [
                'user_id' => $validated['user_id'],
                'attendance_date' => $date,
            ],
            [
                'mode_used' => $setting->mode,
                'status' => $validated['status'],
                'clock_in_at' => $clockInAt,
                'clock_out_at' => $clockOutAt,
                'late_minutes' => $lateMinutes,
                'early_leave_minutes' => $earlyLeaveMinutes,
                'work_duration_minutes' => $workDuration,
                'overtime_minutes' => $overtimeMinutes,
                'flags' => array_values(array_unique($flags)),
                'approved_by' => $request->user()->id,
                'admin_notes' => $validated['admin_notes'] ?? 'Diperbarui manual oleh admin.',
            ]
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Data absensi berhasil disimpan / dikoreksi.',
        ]);

        return back();
    }

    /**
     * Setujui atau Tolak Pengajuan Izin / Sakit / Cuti.
     */
    public function reviewLeaveRequest(Request $request, LeaveRequest $leaveRequest): RedirectResponse
    {
        $validated = $request->validate([
            'status' => ['required', 'string', Rule::in(['approved', 'rejected'])],
            'review_note' => ['nullable', 'string', 'max:500'],
        ]);

        $this->attendanceService->reviewLeaveRequest(
            $leaveRequest,
            $request->user(),
            $validated['status'],
            $validated['review_note'] ?? null
        );

        $label = $validated['status'] === 'approved' ? 'disetujui' : 'ditolak';

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Pengajuan izin/cuti berhasil {$label}.",
        ]);

        return back();
    }

    /**
     * Export Rekap Absensi ke CSV.
     */
    public function export(Request $request): StreamedResponse
    {
        $rawMonth = trim((string) $request->input('month', ''));
        $rawDate = trim((string) $request->input('date', ''));
        $userIdFilter = $request->filled('user_id') && $request->input('user_id') !== 'all'
            ? (int) $request->input('user_id')
            : null;
        $statusFilter = (string) ($request->input('status') ?: 'all');

        $query = Attendance::with('user:id,name,email');

        if ($rawMonth !== '' && preg_match('/^(\d{4})-(\d{2})$/', $rawMonth, $mMatch) && checkdate((int) $mMatch[2], 1, (int) $mMatch[1])) {
            $start = Carbon::createFromFormat('Y-m-d', $rawMonth.'-01')->startOfMonth();
            $end = $start->copy()->endOfMonth();
            $query->whereBetween('attendance_date', [$start->toDateString(), $end->toDateString()]);
            $filename = "rekap-absensi-{$rawMonth}.csv";
        } elseif ($rawDate !== '' && preg_match('/^(\d{4})-(\d{2})-(\d{2})$/', $rawDate, $dMatch) && checkdate((int) $dMatch[2], (int) $dMatch[3], (int) $dMatch[1])) {
            $query->whereDate('attendance_date', $rawDate);
            $filename = "rekap-absensi-{$rawDate}.csv";
        } else {
            $month = Carbon::now()->format('Y-m');
            $start = Carbon::createFromFormat('Y-m-d', $month.'-01')->startOfMonth();
            $end = $start->copy()->endOfMonth();
            $query->whereBetween('attendance_date', [$start->toDateString(), $end->toDateString()]);
            $filename = "rekap-absensi-{$month}.csv";
        }

        if ($userIdFilter) {
            $query->where('user_id', $userIdFilter);
        }

        if ($statusFilter !== 'all') {
            $query->where('status', $statusFilter);
        }

        $rows = $query
            ->orderBy('attendance_date')
            ->orderBy('user_id')
            ->get();

        $sanitizeCsv = static function (?string $value): string {
            $text = (string) ($value ?? '');
            if ($text !== '' && preg_match('/^[=+\-@\t\r]/', $text)) {
                return "'".$text;
            }

            return $text;
        };

        return response()->streamDownload(function () use ($rows, $sanitizeCsv) {
            $out = fopen('php://output', 'w');
            fwrite($out, "\xEF\xBB\xBF");
            fputcsv($out, [
                'Tanggal',
                'Nama Pegawai',
                'Mode',
                'Status',
                'Jam Masuk',
                'Jam Pulang',
                'Terlambat (Menit)',
                'Pulang Cepat (Menit)',
                'Durasi Kerja (Menit)',
                'Lembur (Menit)',
                'Geofence Valid',
                'Catatan',
            ]);

            foreach ($rows as $row) {
                $notes = collect([$row->admin_notes, $row->clock_in_note, $row->clock_out_note])
                    ->filter(fn ($n) => is_string($n) && trim($n) !== '')
                    ->implode(' | ');

                fputcsv($out, [
                    $row->attendance_date->toDateString(),
                    $sanitizeCsv($row->user?->name ?? '-'),
                    $row->mode_used,
                    $row->status,
                    $row->clock_in_at?->format('H:i:s') ?? '-',
                    $row->clock_out_at?->format('H:i:s') ?? '-',
                    $row->late_minutes,
                    $row->early_leave_minutes,
                    $row->work_duration_minutes,
                    $row->overtime_minutes,
                    $row->is_geofence_valid ? 'Ya' : 'Tidak',
                    $sanitizeCsv($notes !== '' ? $notes : '-'),
                ]);
            }

            fclose($out);
        }, $filename, [
            'Content-Type' => 'text/csv; charset=UTF-8',
        ]);
    }
}
