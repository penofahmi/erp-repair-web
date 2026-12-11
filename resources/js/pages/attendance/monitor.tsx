import { Head, Link, router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    CalendarCheck2,
    Camera,
    Check,
    Download,
    MapPin,
    Plus,
    SlidersHorizontal,
    UserCheck,
    Users,
    UserX,
    X,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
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
import Pagination from '@/components/ui/pagination';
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
import { formatRoleLabel, usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import type { PaginatedData } from '@/types/global';

interface AttendanceRow {
    id: number;
    user_id: number;
    user_name: string;
    user_role: string;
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
    clock_in_ip: string | null;
    clock_in_photo_url: string | null;
    clock_out_photo_url: string | null;
    clock_in_note: string | null;
    clock_out_note: string | null;
    is_geofence_valid: boolean;
    flags: string[];
    admin_notes: string | null;
}

interface LeaveRow {
    id: number;
    user_id: number;
    user_name: string;
    user_role: string;
    type: string;
    start_date: string;
    end_date: string;
    reason: string;
    status: 'pending' | 'approved' | 'rejected';
    reviewer_name: string | null;
    review_note: string | null;
}

interface AttendanceMonitorProps {
    setting: {
        mode: 'flexible' | 'strict';
        work_start_time: string;
        work_end_time: string;
    };
    records: PaginatedData<AttendanceRow>;
    summary: {
        active_staff: number;
        present_count: number;
        late_count: number;
        leave_count: number;
        not_clocked_in: number;
        pending_leaves: number;
    };
    leaveRequests: LeaveRow[];
    employees: Array<{ id: number; name: string }>;
    filters: {
        date: string;
        month: string;
        user_id: string;
        status: string;
    };
}

function formatDuration(minutes: number): string {
    if (!minutes || minutes <= 0) {
        return '-';
    }

    return `${Math.floor(minutes / 60)}j ${minutes % 60}m`;
}

function renderStatusBadge(status: string) {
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
            label: 'Cuti',
            className: 'bg-teal-100 text-teal-800 dark:bg-teal-950/60 dark:text-teal-300',
        },
        remote: {
            label: 'Remote',
            className: 'bg-cyan-100 text-cyan-800 dark:bg-cyan-950/60 dark:text-cyan-300',
        },
    };
    const info = map[status] ?? { label: status, className: 'bg-muted text-foreground' };

    return <Badge className={cn('font-medium', info.className)}>{info.label}</Badge>;
}

export default function AttendanceMonitor({
    setting,
    records,
    summary,
    leaveRequests,
    employees,
    filters,
}: AttendanceMonitorProps) {
    const { can } = usePermission();
    const { formatDate, formatTime } = useAppSettings();
    const canManage = can('attendance.manage');

    const [manualOpen, setManualOpen] = useState(false);
    const [photoModal, setPhotoModal] = useState<AttendanceRow | null>(null);
    const [reviewTarget, setReviewTarget] = useState<{
        leave: LeaveRow;
        decision: 'approved' | 'rejected';
    } | null>(null);

    const manualForm = useForm({
        user_id: employees[0] ? String(employees[0].id) : '',
        attendance_date: filters.date,
        status: 'present',
        clock_in_time: setting.work_start_time,
        clock_out_time: setting.work_end_time,
        admin_notes: '',
    });

    const reviewForm = useForm({
        status: 'approved' as 'approved' | 'rejected',
        review_note: '',
    });

    const applyFilter = (patch: Partial<typeof filters>) => {
        const next = { ...filters, ...patch };
        router.get('/attendance/monitor', next, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const submitManual = (e: React.FormEvent) => {
        e.preventDefault();
        manualForm.post('/attendance/monitor/manual', {
            preserveScroll: true,
            onSuccess: () => {
                setManualOpen(false);
                manualForm.reset('admin_notes');
            },
        });
    };

    const openReview = (leave: LeaveRow, decision: 'approved' | 'rejected') => {
        reviewForm.setData({ status: decision, review_note: '' });
        setReviewTarget({ leave, decision });
    };

    const submitReview = (e: React.FormEvent) => {
        e.preventDefault();
        if (!reviewTarget) {
            return;
        }
        reviewForm.patch(`/attendance/leave-requests/${reviewTarget.leave.id}`, {
            preserveScroll: true,
            onSuccess: () => setReviewTarget(null),
        });
    };

    const exportParams = new URLSearchParams();
    if (filters.month) {
        exportParams.set('month', filters.month);
    } else if (filters.date) {
        exportParams.set('date', filters.date);
    }
    if (filters.user_id && filters.user_id !== 'all') {
        exportParams.set('user_id', filters.user_id);
    }
    if (filters.status && filters.status !== 'all') {
        exportParams.set('status', filters.status);
    }
    const exportUrl = `/attendance/monitor/export?${exportParams.toString()}`;

    const handleManualStatusChange = (status: string) => {
        const isOffStatus = ['absent', 'leave', 'sick', 'annual'].includes(status);
        manualForm.setData((prev) => ({
            ...prev,
            status,
            clock_in_time: isOffStatus ? '' : prev.clock_in_time || setting.work_start_time,
            clock_out_time: isOffStatus ? '' : prev.clock_out_time || setting.work_end_time,
        }));
    };

    return (
        <>
            <Head title="Monitoring & Rekap Absensi" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <div>
                        <div className="mb-1 flex flex-wrap items-center gap-2">
                            <Badge variant={setting.mode === 'strict' ? 'destructive' : 'secondary'}>
                                Mode Aktif: {setting.mode === 'strict' ? 'KETAT (STRICT)' : 'FLEKSIBEL'}
                            </Badge>
                            <span className="text-xs text-muted-foreground">
                                Shift: {setting.work_start_time} – {setting.work_end_time}
                            </span>
                        </div>
                        <Heading
                            title="Monitoring & Rekap Absensi Tim"
                            description="Pantau kehadiran harian/bulanan, validasi GPS & selfie, koreksi manual, dan setujui pengajuan izin/cuti."
                        />
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        <Button variant="outline" size="sm" asChild>
                            <a href={exportUrl}>
                                <Download className="mr-1.5 h-4 w-4" />
                                Export CSV
                            </a>
                        </Button>
                        {can('attendance.settings') && (
                            <Button variant="outline" size="sm" asChild>
                                <Link href="/attendance/settings">
                                    <SlidersHorizontal className="mr-1.5 h-4 w-4" />
                                    Atur Mode
                                </Link>
                            </Button>
                        )}
                        {canManage && (
                            <Button size="sm" onClick={() => setManualOpen(true)}>
                                <Plus className="mr-1.5 h-4 w-4" />
                                Catat / Koreksi
                            </Button>
                        )}
                    </div>
                </div>

                {/* KPI Summary */}
                <div className="grid grid-cols-2 gap-4 lg:grid-cols-5">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                Pegawai Aktif
                            </CardTitle>
                            <Users className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.active_staff}</div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                Hadir
                            </CardTitle>
                            <UserCheck className="h-4 w-4 text-emerald-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.present_count}
                            </div>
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
                            <div className="font-mono text-2xl font-bold">{summary.late_count}</div>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                Izin / Cuti
                            </CardTitle>
                            <CalendarCheck2 className="h-4 w-4 text-indigo-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.leave_count}</div>
                        </CardContent>
                    </Card>

                    <Card className="col-span-2 lg:col-span-1">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium text-muted-foreground uppercase">
                                Belum Absen
                            </CardTitle>
                            <UserX className="h-4 w-4 text-rose-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.not_clocked_in}
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Tabs */}
                <Tabs defaultValue="records" className="space-y-4">
                    <TabsList className="w-full sm:w-auto">
                        <TabsTrigger value="records" className="flex-1 sm:flex-initial">
                            Rekap Kehadiran ({records.total})
                        </TabsTrigger>
                        <TabsTrigger value="leaves" className="flex-1 sm:flex-initial">
                            Persetujuan Izin/Cuti
                            {summary.pending_leaves > 0 && (
                                <Badge variant="destructive" className="ml-2 h-5 px-1.5 text-[10px]">
                                    {summary.pending_leaves}
                                </Badge>
                            )}
                        </TabsTrigger>
                    </TabsList>

                    <TabsContent value="records" className="space-y-4">
                        {/* Filter Bar */}
                        <Card>
                            <CardContent className="grid gap-3 p-4 sm:grid-cols-2 lg:grid-cols-4">
                                <div className="space-y-1">
                                    <Label className="text-xs">Tanggal Harian</Label>
                                    <Input
                                        type="date"
                                        value={filters.date}
                                        onChange={(e) =>
                                            applyFilter({ date: e.target.value, month: '' })
                                        }
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs">Atau Rekap Bulanan</Label>
                                    <Input
                                        type="month"
                                        value={filters.month}
                                        onChange={(e) => applyFilter({ month: e.target.value })}
                                    />
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs">Pegawai</Label>
                                    <Select
                                        value={filters.user_id}
                                        onValueChange={(v) => applyFilter({ user_id: v })}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Semua Pegawai</SelectItem>
                                            {employees.map((emp) => (
                                                <SelectItem key={emp.id} value={String(emp.id)}>
                                                    {emp.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1">
                                    <Label className="text-xs">Status</Label>
                                    <Select
                                        value={filters.status}
                                        onValueChange={(v) => applyFilter({ status: v })}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="all">Semua Status</SelectItem>
                                            <SelectItem value="present">Hadir</SelectItem>
                                            <SelectItem value="late">Terlambat</SelectItem>
                                            <SelectItem value="half_day">Setengah Hari</SelectItem>
                                            <SelectItem value="remote">Remote / Lapangan</SelectItem>
                                            <SelectItem value="leave">Izin</SelectItem>
                                            <SelectItem value="sick">Sakit</SelectItem>
                                            <SelectItem value="annual">Cuti</SelectItem>
                                            <SelectItem value="absent">Alpa</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>
                            </CardContent>
                        </Card>

                        {/* Attendance Table */}
                        <Card>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Pegawai</TableHead>
                                            <TableHead>Tanggal</TableHead>
                                            <TableHead>Masuk / Pulang</TableHead>
                                            <TableHead>Durasi</TableHead>
                                            <TableHead>Status</TableHead>
                                            <TableHead>Verifikasi</TableHead>
                                            <TableHead className="text-right">Bukti</TableHead>
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {records.data.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={7}
                                                    className="py-10 text-center text-sm text-muted-foreground"
                                                >
                                                    Tidak ada catatan absensi pada filter ini.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            records.data.map((row) => (
                                                <TableRow key={row.id}>
                                                    <TableCell>
                                                        <div className="font-medium">
                                                            {row.user_name}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {formatRoleLabel(row.user_role)}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-xs whitespace-nowrap">
                                                        <div>{formatDate(row.attendance_date)}</div>
                                                        <span className="text-[11px] text-muted-foreground uppercase">
                                                            {row.mode_used === 'strict'
                                                                ? 'Ketat'
                                                                : 'Fleksibel'}
                                                        </span>
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs whitespace-nowrap">
                                                        <div>
                                                            In:{' '}
                                                            {row.clock_in_at
                                                                ? formatTime(row.clock_in_at)
                                                                : '-'}
                                                            {row.late_minutes > 0 && (
                                                                <span className="ml-1 text-amber-600">
                                                                    (+{row.late_minutes}m)
                                                                </span>
                                                            )}
                                                        </div>
                                                        <div className="text-muted-foreground">
                                                            Out:{' '}
                                                            {row.clock_out_at
                                                                ? formatTime(row.clock_out_at)
                                                                : '-'}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="font-mono text-xs whitespace-nowrap">
                                                        {formatDuration(row.work_duration_minutes)}
                                                    </TableCell>
                                                    <TableCell>
                                                        {renderStatusBadge(row.status)}
                                                    </TableCell>
                                                    <TableCell className="text-xs">
                                                        <div className="flex flex-wrap gap-1">
                                                            {row.clock_in_distance_meters !==
                                                                null && (
                                                                <Badge
                                                                    variant={
                                                                        row.flags?.includes(
                                                                            'outside_geofence',
                                                                        )
                                                                            ? 'destructive'
                                                                            : 'outline'
                                                                    }
                                                                    className="gap-1 text-[10px]"
                                                                >
                                                                    <MapPin className="h-3 w-3" />
                                                                    In: {row.clock_in_distance_meters}m
                                                                </Badge>
                                                            )}
                                                            {row.clock_out_distance_meters !==
                                                                null && (
                                                                <Badge
                                                                    variant={
                                                                        row.flags?.includes(
                                                                            'clock_out_outside_geofence',
                                                                        )
                                                                            ? 'destructive'
                                                                            : 'outline'
                                                                    }
                                                                    className="gap-1 text-[10px]"
                                                                >
                                                                    <MapPin className="h-3 w-3" />
                                                                    Out: {row.clock_out_distance_meters}m
                                                                </Badge>
                                                            )}
                                                            {row.clock_in_ip && (
                                                                <Badge
                                                                    variant="secondary"
                                                                    className="font-mono text-[10px]"
                                                                >
                                                                    {row.clock_in_ip}
                                                                </Badge>
                                                            )}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell className="text-right">
                                                        {row.clock_in_photo_url ||
                                                        row.clock_out_photo_url ? (
                                                            <Button
                                                                type="button"
                                                                size="sm"
                                                                variant="ghost"
                                                                onClick={() => setPhotoModal(row)}
                                                            >
                                                                <Camera className="h-4 w-4" />
                                                            </Button>
                                                        ) : (
                                                            <span className="text-xs text-muted-foreground">
                                                                -
                                                            </span>
                                                        )}
                                                    </TableCell>
                                                </TableRow>
                                            ))
                                        )}
                                    </TableBody>
                                </Table>
                            </div>
                        </Card>

                        <Pagination
                            links={records.links}
                            from={records.from}
                            to={records.to}
                            total={records.total}
                        />
                    </TabsContent>

                    <TabsContent value="leaves">
                        <Card>
                            <div className="overflow-x-auto">
                                <Table>
                                    <TableHeader>
                                        <TableRow>
                                            <TableHead>Pegawai</TableHead>
                                            <TableHead>Jenis</TableHead>
                                            <TableHead>Periode</TableHead>
                                            <TableHead>Alasan</TableHead>
                                            <TableHead>Status</TableHead>
                                            {canManage && (
                                                <TableHead className="text-right">Aksi</TableHead>
                                            )}
                                        </TableRow>
                                    </TableHeader>
                                    <TableBody>
                                        {leaveRequests.length === 0 ? (
                                            <TableRow>
                                                <TableCell
                                                    colSpan={canManage ? 6 : 5}
                                                    className="py-10 text-center text-sm text-muted-foreground"
                                                >
                                                    Belum ada pengajuan izin/cuti pegawai.
                                                </TableCell>
                                            </TableRow>
                                        ) : (
                                            leaveRequests.map((lr) => (
                                                <TableRow key={lr.id}>
                                                    <TableCell>
                                                        <div className="font-medium">
                                                            {lr.user_name}
                                                        </div>
                                                        <div className="text-xs text-muted-foreground">
                                                            {formatRoleLabel(lr.user_role)}
                                                        </div>
                                                    </TableCell>
                                                    <TableCell>
                                                        {renderStatusBadge(lr.type)}
                                                    </TableCell>
                                                    <TableCell className="text-xs whitespace-nowrap">
                                                        {formatDate(lr.start_date)} –{' '}
                                                        {formatDate(lr.end_date)}
                                                    </TableCell>
                                                    <TableCell className="max-w-xs text-xs">
                                                        {lr.reason}
                                                    </TableCell>
                                                    <TableCell>
                                                        {lr.status === 'approved' ? (
                                                            <Badge className="bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300">
                                                                Disetujui
                                                            </Badge>
                                                        ) : lr.status === 'rejected' ? (
                                                            <Badge className="bg-rose-100 text-rose-800 dark:bg-rose-950/60 dark:text-rose-300">
                                                                Ditolak
                                                            </Badge>
                                                        ) : (
                                                            <Badge className="bg-amber-100 text-amber-800 dark:bg-amber-950/60 dark:text-amber-300">
                                                                Menunggu
                                                            </Badge>
                                                        )}
                                                    </TableCell>
                                                    {canManage && (
                                                        <TableCell className="text-right">
                                                            {lr.status === 'pending' ? (
                                                                <div className="flex justify-end gap-1.5">
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-7 text-emerald-700 hover:bg-emerald-50"
                                                                        onClick={() =>
                                                                            openReview(
                                                                                lr,
                                                                                'approved',
                                                                            )
                                                                        }
                                                                    >
                                                                        <Check className="mr-1 h-3.5 w-3.5" />
                                                                        Setujui
                                                                    </Button>
                                                                    <Button
                                                                        type="button"
                                                                        size="sm"
                                                                        variant="outline"
                                                                        className="h-7 text-destructive hover:bg-destructive/10"
                                                                        onClick={() =>
                                                                            openReview(
                                                                                lr,
                                                                                'rejected',
                                                                            )
                                                                        }
                                                                    >
                                                                        <X className="mr-1 h-3.5 w-3.5" />
                                                                        Tolak
                                                                    </Button>
                                                                </div>
                                                            ) : (
                                                                <span className="text-xs text-muted-foreground">
                                                                    {lr.reviewer_name || '-'}
                                                                </span>
                                                            )}
                                                        </TableCell>
                                                    )}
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

            {/* Modal Koreksi / Input Manual */}
            <Dialog open={manualOpen} onOpenChange={setManualOpen}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={submitManual} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>Catat / Koreksi Absensi Manual</DialogTitle>
                            <DialogDescription>
                                Gunakan untuk memperbaiki lupa absen atau mencatat status kehadiran
                                khusus.
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-3">
                            <div className="space-y-1.5">
                                <Label>Pegawai</Label>
                                <Select
                                    value={manualForm.data.user_id}
                                    onValueChange={(v) => manualForm.setData('user_id', v)}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Pilih pegawai..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {employees.map((emp) => (
                                            <SelectItem key={emp.id} value={String(emp.id)}>
                                                {emp.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={manualForm.errors.user_id} />
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label>Tanggal</Label>
                                    <Input
                                        type="date"
                                        value={manualForm.data.attendance_date}
                                        onChange={(e) =>
                                            manualForm.setData('attendance_date', e.target.value)
                                        }
                                        required
                                    />
                                    <InputError message={manualForm.errors.attendance_date} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Status</Label>
                                    <Select
                                        value={manualForm.data.status}
                                        onValueChange={handleManualStatusChange}
                                    >
                                        <SelectTrigger>
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="present">Hadir</SelectItem>
                                            <SelectItem value="late">Terlambat</SelectItem>
                                            <SelectItem value="half_day">Setengah Hari</SelectItem>
                                            <SelectItem value="leave">Izin</SelectItem>
                                            <SelectItem value="sick">Sakit</SelectItem>
                                            <SelectItem value="annual">Cuti</SelectItem>
                                            <SelectItem value="remote">Remote</SelectItem>
                                            <SelectItem value="absent">Alpa</SelectItem>
                                        </SelectContent>
                                    </Select>
                                    <InputError message={manualForm.errors.status} />
                                </div>
                            </div>

                            <div className="grid grid-cols-2 gap-3">
                                <div className="space-y-1.5">
                                    <Label>Jam Masuk</Label>
                                    <Input
                                        type="time"
                                        value={manualForm.data.clock_in_time}
                                        onChange={(e) =>
                                            manualForm.setData('clock_in_time', e.target.value)
                                        }
                                    />
                                    <InputError message={manualForm.errors.clock_in_time} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label>Jam Pulang</Label>
                                    <Input
                                        type="time"
                                        value={manualForm.data.clock_out_time}
                                        onChange={(e) =>
                                            manualForm.setData('clock_out_time', e.target.value)
                                        }
                                    />
                                    <InputError message={manualForm.errors.clock_out_time} />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label>Catatan Admin</Label>
                                <Textarea
                                    rows={2}
                                    value={manualForm.data.admin_notes}
                                    onChange={(e) =>
                                        manualForm.setData('admin_notes', e.target.value)
                                    }
                                    placeholder="Alasan koreksi absensi..."
                                />
                                <InputError message={manualForm.errors.admin_notes} />
                            </div>
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setManualOpen(false)}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={manualForm.processing}>
                                {manualForm.processing ? 'Menyimpan...' : 'Simpan'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* Modal Preview Foto Selfie */}
            <Dialog open={Boolean(photoModal)} onOpenChange={(v) => !v && setPhotoModal(null)}>
                <DialogContent className="sm:max-w-lg">
                    <DialogHeader>
                        <DialogTitle>Bukti Selfie — {photoModal?.user_name}</DialogTitle>
                        <DialogDescription>
                            {photoModal && formatDate(photoModal.attendance_date)}
                        </DialogDescription>
                    </DialogHeader>
                    <div className="grid gap-4 sm:grid-cols-2">
                        {photoModal?.clock_in_photo_url && (
                            <div className="space-y-1.5">
                                <div className="text-xs font-medium">Selfie Masuk</div>
                                <img
                                    src={photoModal.clock_in_photo_url}
                                    alt="Selfie Masuk"
                                    className="aspect-square w-full rounded-lg border object-cover"
                                />
                            </div>
                        )}
                        {photoModal?.clock_out_photo_url && (
                            <div className="space-y-1.5">
                                <div className="text-xs font-medium">Selfie Pulang</div>
                                <img
                                    src={photoModal.clock_out_photo_url}
                                    alt="Selfie Pulang"
                                    className="aspect-square w-full rounded-lg border object-cover"
                                />
                            </div>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {/* Modal Review Izin / Cuti */}
            <Dialog open={Boolean(reviewTarget)} onOpenChange={(v) => !v && setReviewTarget(null)}>
                <DialogContent className="sm:max-w-md">
                    <form onSubmit={submitReview} className="space-y-4">
                        <DialogHeader>
                            <DialogTitle>
                                {reviewTarget?.decision === 'approved'
                                    ? 'Setujui Pengajuan Izin/Cuti?'
                                    : 'Tolak Pengajuan Izin/Cuti?'}
                            </DialogTitle>
                            <DialogDescription>
                                Pegawai: <strong>{reviewTarget?.leave.user_name}</strong> (
                                {reviewTarget &&
                                    `${formatDate(reviewTarget.leave.start_date)} – ${formatDate(reviewTarget.leave.end_date)}`}
                                )
                            </DialogDescription>
                        </DialogHeader>

                        <div className="space-y-1.5">
                            <Label>Catatan Peninjau (Opsional)</Label>
                            <Textarea
                                rows={3}
                                value={reviewForm.data.review_note}
                                onChange={(e) => reviewForm.setData('review_note', e.target.value)}
                                placeholder="Tambahkan catatan keputusan..."
                            />
                            <InputError message={reviewForm.errors.status || reviewForm.errors.review_note} />
                        </div>

                        <DialogFooter>
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setReviewTarget(null)}
                            >
                                Batal
                            </Button>
                            <Button
                                type="submit"
                                disabled={reviewForm.processing}
                                variant={
                                    reviewTarget?.decision === 'rejected'
                                        ? 'destructive'
                                        : 'default'
                                }
                            >
                                {reviewForm.processing
                                    ? 'Memproses...'
                                    : reviewTarget?.decision === 'approved'
                                      ? 'Konfirmasi Setujui'
                                      : 'Konfirmasi Tolak'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </>
    );
}

AttendanceMonitor.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Absensi Harian', href: '/attendance' },
            { title: 'Monitoring Absensi', href: '/attendance/monitor' },
        ]}
    >
        {page}
    </AppLayout>
);
