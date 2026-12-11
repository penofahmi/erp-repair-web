import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarCheck2,
    CalendarDays,
    Camera,
    CheckCircle2,
    Clock,
    FilePlus2,
    LogIn,
    LogOut,
    MapPin,
    Navigation,
    ShieldAlert,
    ShieldCheck,
    SlidersHorizontal,
    Timer,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Textarea } from '@/components/ui/textarea';
import { useAppSettings } from '@/hooks/use-app-settings';
import { usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';

interface AttendanceSettingInfo {
    mode: 'flexible' | 'strict';
    work_start_time: string;
    work_end_time: string;
    late_tolerance_minutes: number;
    early_leave_tolerance_minutes: number;
    early_clock_in_limit_minutes: number;
    work_days: number[];
    enforce_work_days: boolean;
    require_gps: boolean;
    block_outside_geofence: boolean;
    office_latitude: number | null;
    office_longitude: number | null;
    geofence_radius_meters: number;
    require_selfie: boolean;
    require_selfie_on_clock_out: boolean;
    allow_self_clock_in: boolean;
}

interface AttendanceRecord {
    id: number;
    attendance_date: string;
    mode_used: string;
    clock_in_at: string | null;
    clock_out_at: string | null;
    status: string;
    late_minutes: number;
    early_leave_minutes: number;
    work_duration_minutes: number;
    overtime_minutes: number;
    clock_in_distance_meters: number | null;
    clock_out_distance_meters: number | null;
    clock_in_photo_url: string | null;
    clock_out_photo_url: string | null;
    clock_in_note: string | null;
    clock_out_note: string | null;
    is_geofence_valid: boolean;
    flags: string[];
    admin_notes: string | null;
}

interface LeaveRequestItem {
    id: number;
    type: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: 'pending' | 'approved' | 'rejected';
    reviewer_name: string | null;
    review_note: string | null;
    created_at: string | null;
}

interface AttendanceIndexProps {
    setting: AttendanceSettingInfo;
    todayRecord: AttendanceRecord | null;
    history: AttendanceRecord[];
    leaveRequests: LeaveRequestItem[];
    monthlySummary: {
        present_days: number;
        late_days: number;
        leave_days: number;
        total_work_minutes: number;
        total_overtime_minutes: number;
    };
    filters: {
        month: string;
    };
}

function formatDuration(minutes: number): string {
    if (!minutes || minutes <= 0) {
        return '-';
    }
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;

    return `${h}j ${m}m`;
}

function statusBadge(status: string) {
    const map: Record<string, { label: string; className: string }> = {
        present: {
            label: 'Hadir',
            className: 'bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
        },
        late: {
            label: 'Terlambat',
            className: 'bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300',
        },
        half_day: {
            label: 'Setengah Hari',
            className: 'bg-sky-100 text-sky-800 dark:bg-sky-950/60 dark:text-sky-300',
        },
        absent: {
            label: 'Alpa',
            className: 'bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300',
        },
        leave: {
            label: 'Izin',
            className: 'bg-indigo-100 text-indigo-800 dark:bg-indigo-950/60 dark:text-indigo-300',
        },
        sick: {
            label: 'Sakit',
            className: 'bg-purple-100 text-purple-800 dark:bg-purple-950/60 dark:text-purple-300',
        },
        annual: {
            label: 'Cuti Tahunan',
            className: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
        },
        remote: {
            label: 'Tugas Luar / WFH',
            className: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
        },
    };
    const item = map[status] ?? { label: status, className: 'bg-muted text-foreground' };

    return <Badge className={cn('font-medium', item.className)}>{item.label}</Badge>;
}

function leaveStatusBadge(status: string) {
    if (status === 'approved') {
        return (
            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                Disetujui
            </Badge>
        );
    }
    if (status === 'rejected') {
        return (
            <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                Ditolak
            </Badge>
        );
    }

    return (
        <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
            Menunggu
        </Badge>
    );
}

export default function AttendanceIndex({
    setting,
    todayRecord,
    history,
    leaveRequests,
    monthlySummary,
    filters,
}: AttendanceIndexProps) {
    const { can } = usePermission();
    const { formatDate, formatTime, timezone } = useAppSettings();
    const [now, setNow] = useState<Date>(() => new Date());
    const [geoLoading, setGeoLoading] = useState(false);
    const [geoError, setGeoError] = useState<string | null>(null);
    const [photoPreview, setPhotoPreview] = useState<string | null>(null);
    const [leaveModalOpen, setLeaveModalOpen] = useState(false);

    useEffect(() => {
        const timer = setInterval(() => setNow(new Date()), 1000);

        return () => clearInterval(timer);
    }, []);

    const isStrict = setting.mode === 'strict';
    const hasClockedIn = Boolean(todayRecord?.clock_in_at);
    const hasClockedOut = Boolean(todayRecord?.clock_out_at);
    const nextAction: 'in' | 'out' | 'done' = !hasClockedIn
        ? 'in'
        : !hasClockedOut
          ? 'out'
          : 'done';

    const needsSelfie =
        isStrict &&
        ((nextAction === 'in' && setting.require_selfie) ||
            (nextAction === 'out' && setting.require_selfie_on_clock_out));
    const needsGps = isStrict && setting.require_gps;

    const photoInputRef = useRef<HTMLInputElement>(null);

    const getLocalDateString = () => {
        const d = new Date();
        const year = d.getFullYear();
        const month = String(d.getMonth() + 1).padStart(2, '0');
        const day = String(d.getDate()).padStart(2, '0');

        return `${year}-${month}-${day}`;
    };

    const clockForm = useForm<{
        latitude: string;
        longitude: string;
        note: string;
        photo: File | null;
    }>({
        latitude: '',
        longitude: '',
        note: '',
        photo: null,
    });

    const leaveForm = useForm<{
        type: 'leave' | 'sick' | 'annual' | 'remote';
        start_date: string;
        end_date: string;
        reason: string;
    }>({
        type: 'leave',
        start_date: getLocalDateString(),
        end_date: getLocalDateString(),
        reason: '',
    });

    useEffect(() => {
        return () => {
            if (photoPreview) {
                URL.revokeObjectURL(photoPreview);
            }
        };
    }, [photoPreview]);

    const captureLocation = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGeoError('Browser perangkat ini tidak mendukung deteksi GPS.');

            return;
        }

        setGeoLoading(true);
        setGeoError(null);

        navigator.geolocation.getCurrentPosition(
            (pos) => {
                clockForm.setData((prev) => ({
                    ...prev,
                    latitude: pos.coords.latitude.toFixed(7),
                    longitude: pos.coords.longitude.toFixed(7),
                }));
                setGeoLoading(false);
            },
            (err) => {
                setGeoError(
                    err.code === 1
                        ? 'Izin lokasi GPS ditolak. Aktifkan izin lokasi pada browser Anda.'
                        : 'Gagal mendapatkan koordinat GPS. Pastikan GPS aktif.',
                );
                setGeoLoading(false);
            },
            { enableHighAccuracy: true, timeout: 12000 },
        );
    };

    const handlePhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0] ?? null;
        clockForm.setData('photo', file);
        if (photoPreview) {
            URL.revokeObjectURL(photoPreview);
        }
        if (file) {
            const url = URL.createObjectURL(file);
            setPhotoPreview(url);
        } else {
            setPhotoPreview(null);
        }
    };

    const handleClockAction = (e: React.FormEvent) => {
        e.preventDefault();
        const endpoint = nextAction === 'in' ? '/attendance/clock-in' : '/attendance/clock-out';

        clockForm.post(endpoint, {
            forceFormData: true,
            preserveScroll: true,
            onSuccess: () => {
                clockForm.reset('latitude', 'longitude', 'note', 'photo');
                if (photoPreview) {
                    URL.revokeObjectURL(photoPreview);
                }
                setPhotoPreview(null);
                if (photoInputRef.current) {
                    photoInputRef.current.value = '';
                }
            },
        });
    };

    const handleLeaveSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        leaveForm.post('/attendance/leave-requests', {
            preserveScroll: true,
            onSuccess: () => {
                leaveForm.reset('reason');
                setLeaveModalOpen(false);
            },
        });
    };

    const handleMonthChange = (month: string) => {
        router.get('/attendance', { month }, { preserveState: true, preserveScroll: true });
    };

    return (
        <>
            <Head title="Absensi Harian" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Absensi Harian Pegawai"
                        description="Catat kehadiran masuk & pulang harian, pantau jam kerja, dan ajukan izin atau cuti."
                    />
                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            variant="outline"
                            size="sm"
                            onClick={() => setLeaveModalOpen(true)}
                        >
                            <FilePlus2 className="mr-1.5 h-4 w-4" />
                            Ajukan Izin / Cuti
                        </Button>
                        {can('attendance.view_all') && (
                            <Button variant="outline" size="sm" asChild>
                                <Link href="/attendance/monitor">Monitoring Tim</Link>
                            </Button>
                        )}
                        {can('attendance.settings') && (
                            <Button variant="secondary" size="sm" asChild>
                                <Link href="/attendance/settings">
                                    <SlidersHorizontal className="mr-1.5 h-4 w-4" />
                                    Kebijakan Absensi
                                </Link>
                            </Button>
                        )}
                    </div>
                </div>

                {/* Active Mode Banner */}
                <div
                    className={cn(
                        'flex flex-col justify-between gap-3 rounded-xl border p-4 sm:flex-row sm:items-center',
                        isStrict
                            ? 'border-amber-300 bg-amber-50/70 dark:border-amber-900 dark:bg-amber-950/30'
                            : 'border-emerald-300 bg-emerald-50/70 dark:border-emerald-900 dark:bg-emerald-950/30',
                    )}
                >
                    <div className="flex items-start gap-3">
                        {isStrict ? (
                            <ShieldAlert className="mt-0.5 h-5 w-5 shrink-0 text-amber-600 dark:text-amber-400" />
                        ) : (
                            <ShieldCheck className="mt-0.5 h-5 w-5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                        )}
                        <div>
                            <div className="flex flex-wrap items-center gap-2">
                                <span className="text-sm font-semibold">
                                    {isStrict
                                        ? 'Sistem Absensi Mode Ketat (Strict) Aktif'
                                        : 'Sistem Absensi Mode Fleksibel Aktif'}
                                </span>
                                <Badge variant={isStrict ? 'destructive' : 'secondary'}>
                                    {isStrict ? 'KETAT' : 'FLEKSIBEL'}
                                </Badge>
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {isStrict
                                    ? `Jam kerja ${setting.work_start_time} – ${setting.work_end_time} (toleransi telat ${setting.late_tolerance_minutes} menit)${setting.require_gps ? ` • Wajib GPS (radius ${setting.geofence_radius_meters}m)` : ''}${setting.require_selfie ? ' • Wajib Selfie' : ''}.`
                                    : `Anda dapat melakukan absen masuk & pulang secara fleksibel tanpa blokir jam atau geofence. Jam referensi: ${setting.work_start_time} – ${setting.work_end_time}.`}
                            </p>
                        </div>
                    </div>
                    <Badge variant="outline" className="w-fit shrink-0 font-mono text-xs">
                        {timezone}
                    </Badge>
                </div>

                {/* Main Grid: Live Clock & Clock-In/Out Card + Monthly Stats */}
                <div className="grid gap-6 lg:grid-cols-12">
                    {/* Clock-In / Clock-Out Panel */}
                    <Card className="lg:col-span-7">
                        <CardHeader className="border-b bg-muted/25 pb-4">
                            <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <Clock className="h-4 w-4 text-primary" />
                                        Presensi Hari Ini
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        {formatDate(now)}
                                    </CardDescription>
                                </div>
                                <div className="font-mono text-2xl font-bold tracking-tight text-primary sm:text-3xl">
                                    {formatTime(now, true)}
                                </div>
                            </div>
                        </CardHeader>

                        <CardContent className="space-y-5 pt-5">
                            {/* Status Hari Ini */}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3">
                                <div className="rounded-lg border bg-muted/30 p-3">
                                    <div className="text-[11px] text-muted-foreground">
                                        Jam Masuk
                                    </div>
                                    <div className="mt-1 font-mono text-lg font-bold">
                                        {todayRecord?.clock_in_at
                                            ? formatTime(todayRecord.clock_in_at)
                                            : '--:--'}
                                    </div>
                                </div>
                                <div className="rounded-lg border bg-muted/30 p-3">
                                    <div className="text-[11px] text-muted-foreground">
                                        Jam Pulang
                                    </div>
                                    <div className="mt-1 font-mono text-lg font-bold">
                                        {todayRecord?.clock_out_at
                                            ? formatTime(todayRecord.clock_out_at)
                                            : '--:--'}
                                    </div>
                                </div>
                                <div className="col-span-2 rounded-lg border bg-muted/30 p-3 sm:col-span-1">
                                    <div className="text-[11px] text-muted-foreground">Status</div>
                                    <div className="mt-1">
                                        {todayRecord ? (
                                            statusBadge(todayRecord.status)
                                        ) : (
                                            <Badge variant="outline">Belum Absen</Badge>
                                        )}
                                    </div>
                                </div>
                            </div>

                            {nextAction === 'done' ? (
                                <div className="flex items-center gap-3 rounded-xl border border-emerald-200 bg-emerald-50/60 p-4 text-sm text-emerald-800 dark:border-emerald-900 dark:bg-emerald-950/30 dark:text-emerald-300">
                                    <CheckCircle2 className="h-5 w-5 shrink-0" />
                                    <div>
                                        <div className="font-semibold">
                                            Absensi hari ini sudah lengkap!
                                        </div>
                                        <p className="text-xs opacity-90">
                                            Total durasi kerja tercatat:{' '}
                                            <strong>
                                                {formatDuration(
                                                    todayRecord?.work_duration_minutes ?? 0,
                                                )}
                                            </strong>
                                            {(todayRecord?.overtime_minutes ?? 0) > 0 && (
                                                <>
                                                    {' '}
                                                    • Lembur:{' '}
                                                    <strong>
                                                        {formatDuration(
                                                            todayRecord?.overtime_minutes ?? 0,
                                                        )}
                                                    </strong>
                                                </>
                                            )}
                                        </p>
                                    </div>
                                </div>
                            ) : !setting.allow_self_clock_in && nextAction === 'in' ? (
                                <div className="flex items-center gap-3 rounded-xl border border-amber-200 bg-amber-50/60 p-4 text-xs text-amber-800 dark:border-amber-900 dark:bg-amber-950/30 dark:text-amber-300">
                                    <AlertTriangle className="h-5 w-5 shrink-0" />
                                    <span>
                                        Absensi mandiri dinonaktifkan oleh Administrator. Hubungi
                                        admin untuk pencatatan kehadiran manual.
                                    </span>
                                </div>
                            ) : (
                                <form onSubmit={handleClockAction} className="space-y-4">
                                    {/* Error general dari AttendanceService */}
                                    <InputError
                                        message={(clockForm.errors as Record<string, string>).attendance}
                                    />

                                    {/* GPS Capture */}
                                    {(needsGps || setting.office_latitude !== null) && (
                                        <div className="space-y-2 rounded-lg border p-3.5">
                                            <div className="flex flex-wrap items-center justify-between gap-2">
                                                <div className="flex items-center gap-2 text-xs font-medium">
                                                    <MapPin className="h-4 w-4 text-primary" />
                                                    <span>
                                                        Lokasi GPS{' '}
                                                        {needsGps ? (
                                                            <span className="text-destructive">
                                                                (Wajib)
                                                            </span>
                                                        ) : (
                                                            <span className="text-muted-foreground">
                                                                (Opsional)
                                                            </span>
                                                        )}
                                                    </span>
                                                </div>
                                                <Button
                                                    type="button"
                                                    size="sm"
                                                    variant="outline"
                                                    onClick={captureLocation}
                                                    disabled={geoLoading}
                                                >
                                                    <Navigation className="mr-1.5 h-3.5 w-3.5" />
                                                    {geoLoading
                                                        ? 'Mendeteksi...'
                                                        : clockForm.data.latitude
                                                          ? 'Perbarui GPS'
                                                          : 'Ambil Lokasi GPS'}
                                                </Button>
                                            </div>
                                            {clockForm.data.latitude && (
                                                <p className="font-mono text-xs text-emerald-700 dark:text-emerald-400">
                                                    Koordinat: {clockForm.data.latitude},{' '}
                                                    {clockForm.data.longitude}
                                                </p>
                                            )}
                                            {geoError && (
                                                <p className="text-xs text-destructive">{geoError}</p>
                                            )}
                                            <InputError message={clockForm.errors.latitude || clockForm.errors.longitude} />
                                        </div>
                                    )}

                                    {/* Selfie Capture */}
                                    {(needsSelfie || isStrict) && (
                                        <div className="space-y-2 rounded-lg border p-3.5">
                                            <Label
                                                htmlFor="attendance-photo"
                                                className="flex items-center gap-2 text-xs font-medium"
                                            >
                                                <Camera className="h-4 w-4 text-primary" />
                                                Foto Selfie Kehadiran{' '}
                                                {needsSelfie ? (
                                                    <span className="text-destructive">(Wajib)</span>
                                                ) : (
                                                    <span className="text-muted-foreground">
                                                        (Opsional)
                                                    </span>
                                                )}
                                            </Label>
                                            <Input
                                                ref={photoInputRef}
                                                id="attendance-photo"
                                                type="file"
                                                accept="image/*"
                                                capture="user"
                                                onChange={handlePhotoChange}
                                            />
                                            {photoPreview && (
                                                <img
                                                    src={photoPreview}
                                                    alt="Preview Selfie"
                                                    className="mt-2 h-28 w-28 rounded-lg border object-cover"
                                                />
                                            )}
                                            <InputError message={clockForm.errors.photo} />
                                        </div>
                                    )}

                                    {/* Catatan */}
                                    <div className="space-y-1.5">
                                        <Label htmlFor="attendance-note" className="text-xs">
                                            Catatan (Opsional)
                                        </Label>
                                        <Input
                                            id="attendance-note"
                                            value={clockForm.data.note}
                                            onChange={(e) =>
                                                clockForm.setData('note', e.target.value)
                                            }
                                            placeholder={
                                                nextAction === 'in'
                                                    ? 'Misal: Shift pagi / tugas lapangan...'
                                                    : 'Misal: Serah terima kasir selesai...'
                                            }
                                        />
                                        <InputError message={clockForm.errors.note} />
                                    </div>

                                    <Button
                                        type="submit"
                                        size="lg"
                                        disabled={clockForm.processing}
                                        className={cn(
                                            'w-full font-semibold',
                                            nextAction === 'out' &&
                                                'bg-amber-600 text-white hover:bg-amber-700',
                                        )}
                                    >
                                        {nextAction === 'in' ? (
                                            <>
                                                <LogIn className="mr-2 h-4 w-4" />
                                                {clockForm.processing
                                                    ? 'Memproses Absen Masuk...'
                                                    : 'Absen Masuk (Clock In)'}
                                            </>
                                        ) : (
                                            <>
                                                <LogOut className="mr-2 h-4 w-4" />
                                                {clockForm.processing
                                                    ? 'Memproses Absen Pulang...'
                                                    : 'Absen Pulang (Clock Out)'}
                                            </>
                                        )}
                                    </Button>
                                </form>
                            )}
                        </CardContent>
                    </Card>

                    {/* Ringkasan Bulanan */}
                    <div className="grid grid-cols-2 gap-4 lg:col-span-5">
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                    Hadir Bulan Ini
                                </CardTitle>
                                <CalendarCheck2 className="h-4 w-4 text-emerald-600" />
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold">
                                    {monthlySummary.present_days}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">hari kerja</p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                    Terlambat
                                </CardTitle>
                                <AlertTriangle className="h-4 w-4 text-amber-500" />
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold">
                                    {monthlySummary.late_days}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">kali</p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                    Izin / Sakit / Cuti
                                </CardTitle>
                                <CalendarDays className="h-4 w-4 text-indigo-500" />
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold">
                                    {monthlySummary.leave_days}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">hari disetujui</p>
                            </CardContent>
                        </Card>

                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                    Total Jam Kerja
                                </CardTitle>
                                <Timer className="h-4 w-4 text-primary" />
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold">
                                    {formatDuration(monthlySummary.total_work_minutes)}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Lembur: {formatDuration(monthlySummary.total_overtime_minutes)}
                                </p>
                            </CardContent>
                        </Card>
                    </div>
                </div>

                {/* Tabs: Riwayat Absensi & Pengajuan Izin */}
                <Tabs defaultValue="history" className="space-y-4">
                    <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                        <TabsList className="w-full sm:w-auto">
                            <TabsTrigger value="history" className="flex-1 sm:flex-initial">
                                Riwayat Absensi ({history.length})
                            </TabsTrigger>
                            <TabsTrigger value="leaves" className="flex-1 sm:flex-initial">
                                Pengajuan Izin/Cuti ({leaveRequests.length})
                            </TabsTrigger>
                        </TabsList>

                        <div className="flex items-center gap-2">
                            <Label htmlFor="month-filter" className="text-xs text-muted-foreground">
                                Bulan:
                            </Label>
                            <Input
                                id="month-filter"
                                type="month"
                                value={filters.month}
                                onChange={(e) => handleMonthChange(e.target.value)}
                                className="w-44"
                            />
                        </div>
                    </div>

                    <TabsContent value="history">
                        <Card>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Tanggal</TableHead>
                                            <TableHead>Mode</TableHead>
                                            <TableHead>Masuk</TableHead>
                                            <TableHead>Pulang</TableHead>
                                            <TableHead>Durasi</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead>Catatan</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {history.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={7}
                                                    className="py-10 text-center text-sm text-muted-foreground"
                                                >
                                                    Belum ada data absensi pada bulan ini.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            history.map((item) => (
                                                <TableRow key={item.id}>
                                                    <TableCell className="font-medium whitespace-nowrap">
                                                        {formatDate(item.attendance_date)}
                                                    </TableCell>
                                                    <TableCell>
                                                        <Badge
                                                            variant="outline"
                                                            className="text-[11px] uppercase"
                                                        >
                                                            {item.mode_used === 'strict'
                                                                ? 'Ketat'
                                                                : 'Fleksibel'}
                                                        </Badge>
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs whitespace-nowrap">
                                                        {item.clock_in_at
                                                            ? formatTime(item.clock_in_at)
                                                            : '-'}
                                                        {item.late_minutes > 0 && (
                                                            <span className="ml-1.5 text-amber-600 dark:text-amber-400">
                                                                (+{item.late_minutes}m)
                                                            </span>
                                                        )}
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs whitespace-nowrap">
                                                        {item.clock_out_at
                                                            ? formatTime(item.clock_out_at)
                                                            : '-'}
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs whitespace-nowrap">
                                                        {formatDuration(item.work_duration_minutes)}
                                                    </TableCell>
                                                    <TableCell>{statusBadge(item.status)}</TableCell>
                                                    <TableCell className="max-w-xs truncate text-xs text-muted-foreground">
                                                        {item.admin_notes ||
                                                            item.clock_in_note ||
                                                            item.clock_out_note ||
                                                            '-'}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </Card>
                    </TabsContent>

                    <TabsContent value="leaves">
                        <Card>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Jenis</TableHead>
                                            <TableHead>Periode</TableHead>
                                            <TableHead>Alasan</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead>Catatan Peninjau</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {leaveRequests.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={5}
                                                    className="py-10 text-center text-sm text-muted-foreground"
                                                >
                                                    Belum ada pengajuan izin, sakit, atau cuti.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            leaveRequests.map((lr) => (
                                                <TableRow key={lr.id}>
                                                    <TableCell>{statusBadge(lr.type)}</TableCell>
                                                    <TableCell className="text-xs whitespace-nowrap">
                                                        {formatDate(lr.start_date)} –{' '}
                                                        {formatDate(lr.end_date)}
                                                    </TableCell>
                                                    <TableCell className="max-w-sm text-xs">
                                                        {lr.reason}
                                                    </TableCell>
                                                    <TableCell>
                                                        {leaveStatusBadge(lr.status)}
                                                    </TableCell>
                                                    <TableCell className="text-xs text-muted-foreground">
                                                        {lr.review_note || lr.reviewer_name || '-'}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </Card>
                    </TabsContent>
                </Tabs>
            </div>

            {/* Modal Ringan: Pengajuan Izin / Sakit / Cuti (4 field) */}
            <Dialog open={leaveModalOpen} onOpenChange={setLeaveModalOpen}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={handleLeaveSubmit} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Ajukan Izin / Sakit / Cuti</DialogTitle>
                            <DialogDescription>
                                Pengajuan akan diteruskan ke Administrator untuk ditinjau dan
                                otomatis tercatat pada absensi bila disetujui.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label>Jenis Pengajuan</Label>
                                <Select
                                    value={leaveForm.data.type}
                                    onValueChange={(v) =>
                                        leaveForm.setData(
                                            'type',
                                            v as 'leave' | 'sick' | 'annual' | 'remote',
                                        )
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="leave">Izin Pribadi</SelectItem>
                                        <SelectItem value="sick">Sakit</SelectItem>
                                        <SelectItem value="annual">Cuti Tahunan</SelectItem>
                                        <SelectItem value="remote">Tugas Luar / Remote</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="leave-start">Tanggal Mulai</Label>
                                    <Input
                                        id="leave-start"
                                        type="date"
                                        value={leaveForm.data.start_date}
                                        onChange={(e) =>
                                            leaveForm.setData('start_date', e.target.value)
                                        }
                                        required
                                    />
                                    <InputError message={leaveForm.errors.start_date} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="leave-end">Tanggal Selesai</Label>
                                    <Input
                                        id="leave-end"
                                        type="date"
                                        value={leaveForm.data.end_date}
                                        onChange={(e) =>
                                            leaveForm.setData('end_date', e.target.value)
                                        }
                                        required
                                    />
                                    <InputError message={leaveForm.errors.end_date} />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="leave-reason">Alasan / Keterangan</Label>
                                <Textarea
                                    id="leave-reason"
                                    rows={3}
                                    value={leaveForm.data.reason}
                                    onChange={(e) => leaveForm.setData('reason', e.target.value)}
                                    placeholder="Jelaskan alasan pengajuan izin/cuti secara singkat..."
                                    required
                                />
                                <InputError message={leaveForm.errors.reason} />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setLeaveModalOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={leaveForm.processing}>
                                {leaveForm.processing ? 'Mengirim...' : 'Kirim Pengajuan'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

AttendanceIndex.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Absensi Harian', href: '/attendance' }]}>{page}</AppLayout>
);
