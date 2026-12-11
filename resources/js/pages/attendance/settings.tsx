import { Head, Link, useForm } from '@inertiajs/react';
import {
    ArrowLeft,
    Camera,
    Check,
    Clock,
    MapPin,
    Navigation,
    Network,
    Save,
    ShieldAlert,
    ShieldCheck,
} from 'lucide-react';
import { useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import { Switch } from '@/components/ui/switch';
import { Textarea } from '@/components/ui/textarea';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';

interface AttendanceSettingFormProps {
    setting: {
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
        office_latitude: string;
        office_longitude: string;
        geofence_radius_meters: number;
        require_selfie: boolean;
        require_selfie_on_clock_out: boolean;
        allow_self_clock_in: boolean;
        allowed_ip_addresses: string;
    };
}

const WEEKDAYS = [
    { day: 1, label: 'Senin', short: 'Sen' },
    { day: 2, label: 'Selasa', short: 'Sel' },
    { day: 3, label: 'Rabu', short: 'Rab' },
    { day: 4, label: 'Kamis', short: 'Kam' },
    { day: 5, label: 'Jumat', short: 'Jum' },
    { day: 6, label: 'Sabtu', short: 'Sab' },
    { day: 7, label: 'Minggu', short: 'Min' },
];

export default function AttendanceSettingsPage({ setting }: AttendanceSettingFormProps) {
    const [locating, setLocating] = useState(false);
    const [geoError, setGeoError] = useState<string | null>(null);
    const { data, setData, put, processing, errors } = useForm({
        ...setting,
    });

    const isStrict = data.mode === 'strict';

    const toggleWorkDay = (day: number) => {
        if (data.work_days.includes(day)) {
            if (data.work_days.length <= 1) {
                return;
            }
            setData(
                'work_days',
                data.work_days.filter((d) => d !== day),
            );
        } else {
            setData('work_days', [...data.work_days, day].sort());
        }
    };

    const detectCurrentOfficeLocation = () => {
        if (typeof navigator === 'undefined' || !navigator.geolocation) {
            setGeoError('Browser perangkat ini tidak mendukung deteksi GPS.');

            return;
        }
        setLocating(true);
        setGeoError(null);
        navigator.geolocation.getCurrentPosition(
            (pos) => {
                setData((prev) => ({
                    ...prev,
                    office_latitude: pos.coords.latitude.toFixed(7),
                    office_longitude: pos.coords.longitude.toFixed(7),
                }));
                setLocating(false);
            },
            (err) => {
                setGeoError(
                    err.code === 1
                        ? 'Izin lokasi GPS ditolak oleh browser. Mohon aktifkan izin lokasi.'
                        : 'Gagal mengambil koordinat lokasi saat ini. Pastikan GPS aktif.',
                );
                setLocating(false);
            },
            { enableHighAccuracy: true, timeout: 12000 },
        );
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        put('/attendance/settings', { preserveScroll: true });
    };

    return (
        <>
            <Head title="Kebijakan Absensi" />

            <form
                onSubmit={handleSubmit}
                className="mx-auto flex w-full max-w-5xl flex-1 flex-col gap-6 p-4 md:p-6"
            >
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center">
                    <div className="space-y-1">
                        <Button variant="ghost" size="sm" asChild className="-ml-2 h-8 px-2">
                            <Link href="/attendance/monitor">
                                <ArrowLeft className="mr-1 h-4 w-4" />
                                Kembali ke Monitoring Absensi
                            </Link>
                        </Button>
                        <Heading
                            title="Kebijakan Sistem Absensi"
                            description="Admin dapat beralih kapan saja antara Sistem Absensi Fleksibel atau Sistem Absensi Ketat (Enterprise Strict) sesuai kebutuhan operasional toko."
                        />
                    </div>

                    <Button type="submit" disabled={processing} className="w-full shrink-0 sm:w-auto">
                        <Save className="mr-2 h-4 w-4" />
                        {processing ? 'Menyimpan...' : 'Simpan Kebijakan'}
                    </Button>
                </div>

                {/* 1. Pemilih Mode Utama: Fleksibel vs Ketat */}
                <div className="grid gap-4 md:grid-cols-2">
                    <button
                        type="button"
                        onClick={() => setData('mode', 'flexible')}
                        className={cn(
                            'flex flex-col justify-between rounded-2xl border-2 p-5 text-left transition-all',
                            data.mode === 'flexible'
                                ? 'border-emerald-600 bg-emerald-50/50 shadow-sm dark:border-emerald-500 dark:bg-emerald-950/25'
                                : 'border-border hover:border-muted-foreground/40',
                        )}
                    >
                        <div>
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                                    <span className="text-base font-bold">
                                        Mode Absensi Fleksibel
                                    </span>
                                </div>
                                {data.mode === 'flexible' && (
                                    <Badge className="bg-emerald-600 text-white">
                                        <Check className="mr-1 h-3 w-3" /> Aktif
                                    </Badge>
                                )}
                            </div>
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                                Cocok untuk toko dengan shift dinamis, teknisi lapangan, atau tim
                                yang mengutamakan kemudahan pencatatan kehadiran tanpa hambatan.
                            </p>
                            <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                                <li>• Absen masuk &amp; pulang bebas kapan saja (tanpa blokir jam)</li>
                                <li>• Tidak ada penalti otomatis terlambat / pulang cepat</li>
                                <li>• Tidak memblokir lokasi GPS, foto selfie, maupun alamat IP</li>
                                <li>• Durasi kerja harian tetap dihitung otomatis secara akurat</li>
                            </ul>
                        </div>
                    </button>

                    <button
                        type="button"
                        onClick={() => setData('mode', 'strict')}
                        className={cn(
                            'flex flex-col justify-between rounded-2xl border-2 p-5 text-left transition-all',
                            data.mode === 'strict'
                                ? 'border-amber-600 bg-amber-50/50 shadow-sm dark:border-amber-500 dark:bg-amber-950/25'
                                : 'border-border hover:border-muted-foreground/40',
                        )}
                    >
                        <div>
                            <div className="flex items-center justify-between gap-2">
                                <div className="flex items-center gap-2">
                                    <ShieldAlert className="h-5 w-5 text-amber-600 dark:text-amber-400" />
                                    <span className="text-base font-bold">
                                        Mode Absensi Ketat (Enterprise Strict)
                                    </span>
                                </div>
                                {data.mode === 'strict' && (
                                    <Badge className="bg-amber-600 text-white">
                                        <Check className="mr-1 h-3 w-3" /> Aktif
                                    </Badge>
                                )}
                            </div>
                            <p className="mt-2 text-xs leading-relaxed text-muted-foreground">
                                Cocok untuk disiplin tinggi dan kontrol cabang: menegakkan jadwal
                                shift, keterlambatan, batas radius GPS toko, foto selfie, hingga IP
                                WiFi kantor.
                            </p>
                            <ul className="mt-3 space-y-1.5 text-xs text-muted-foreground">
                                <li>• Deteksi otomatis terlambat, pulang cepat &amp; lembur</li>
                                <li>• Batas absen terlalu awal &amp; penegakan hari kerja aktif</li>
                                <li>• Verifikasi GPS Geofence radius kantor (blokir / tandai)</li>
                                <li>• Opsi wajib foto selfie &amp; whitelist IP WiFi toko</li>
                            </ul>
                        </div>
                    </button>
                </div>

                {/* 2. Jadwal Kerja & Toleransi */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Clock className="h-4 w-4 text-primary" />
                            Jadwal Shift &amp; Toleransi Waktu
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Jam kerja digunakan sebagai acuan pelaporan pada Mode Fleksibel dan
                            ditegakkan sebagai aturan wajib pada Mode Ketat.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-5">
                            <div className="space-y-1.5">
                                <Label htmlFor="work-start">Jam Masuk</Label>
                                <Input
                                    id="work-start"
                                    type="time"
                                    value={data.work_start_time}
                                    onChange={(e) => setData('work_start_time', e.target.value)}
                                />
                                <InputError message={errors.work_start_time} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="work-end">Jam Pulang</Label>
                                <Input
                                    id="work-end"
                                    type="time"
                                    value={data.work_end_time}
                                    onChange={(e) => setData('work_end_time', e.target.value)}
                                />
                                <InputError message={errors.work_end_time} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="late-tol">Toleransi Telat (mnt)</Label>
                                <Input
                                    id="late-tol"
                                    type="number"
                                    min={0}
                                    max={240}
                                    value={data.late_tolerance_minutes}
                                    onChange={(e) =>
                                        setData(
                                            'late_tolerance_minutes',
                                            e.target.value === '' ? 0 : Number(e.target.value),
                                        )
                                    }
                                />
                                <InputError message={errors.late_tolerance_minutes} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="early-out-tol">Toleransi Pulang Awal</Label>
                                <Input
                                    id="early-out-tol"
                                    type="number"
                                    min={0}
                                    max={240}
                                    value={data.early_leave_tolerance_minutes}
                                    onChange={(e) =>
                                        setData(
                                            'early_leave_tolerance_minutes',
                                            e.target.value === '' ? 0 : Number(e.target.value),
                                        )
                                    }
                                />
                                <InputError message={errors.early_leave_tolerance_minutes} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="early-in-limit">Buka Absen (mnt sblm)</Label>
                                <Input
                                    id="early-in-limit"
                                    type="number"
                                    min={0}
                                    max={360}
                                    value={data.early_clock_in_limit_minutes}
                                    onChange={(e) =>
                                        setData(
                                            'early_clock_in_limit_minutes',
                                            e.target.value === '' ? 0 : Number(e.target.value),
                                        )
                                    }
                                />
                                <InputError message={errors.early_clock_in_limit_minutes} />
                            </div>
                        </div>

                        {/* Hari Kerja Aktif */}
                        <div className="space-y-2 border-t pt-4">
                            <Label className="text-xs font-medium">Hari Kerja Aktif</Label>
                            <div className="flex flex-wrap gap-2">
                                {WEEKDAYS.map((w) => {
                                    const active = data.work_days.includes(w.day);

                                    return (
                                        <Button
                                            key={w.day}
                                            type="button"
                                            size="sm"
                                            variant={active ? 'default' : 'outline'}
                                            onClick={() => toggleWorkDay(w.day)}
                                        >
                                            {w.label}
                                        </Button>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Toggles Umum */}
                        <div className="grid gap-4 border-t pt-4 sm:grid-cols-2">
                            <div className="flex items-center justify-between gap-3 rounded-lg border p-3.5">
                                <div>
                                    <div className="text-sm font-medium">
                                        Izinkan Absensi Mandiri Pegawai
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Jika dimatikan, hanya admin yang dapat mencatat absensi.
                                    </p>
                                </div>
                                <Switch
                                    checked={data.allow_self_clock_in}
                                    onCheckedChange={(v) => setData('allow_self_clock_in', v)}
                                />
                            </div>

                            <div className="flex items-center justify-between gap-3 rounded-lg border p-3.5">
                                <div>
                                    <div className="text-sm font-medium">
                                        Blokir Absen di Luar Hari Kerja (Ketat)
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Tolak clock-in pada hari libur saat Mode Ketat aktif.
                                    </p>
                                </div>
                                <Switch
                                    checked={data.enforce_work_days}
                                    onCheckedChange={(v) => setData('enforce_work_days', v)}
                                />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* 3. Kontrol Verifikasi Mode Ketat (GPS, Selfie, IP) */}
                <Card className={cn(!isStrict && 'opacity-75')}>
                    <CardHeader className="pb-3">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <MapPin className="h-4 w-4 text-primary" />
                                    Kontrol Verifikasi Ketat (GPS Geofence, Selfie &amp; IP Kantor)
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    {isStrict
                                        ? 'Aturan verifikasi di bawah ini langsung ditegakkan karena Mode Ketat sedang aktif.'
                                        : 'Mode Fleksibel aktif — Anda tetap bisa menyiapkan aturan ini agar siap dipakai saat beralih ke Mode Ketat.'}
                                </CardDescription>
                            </div>
                            <Badge variant={isStrict ? 'destructive' : 'outline'}>
                                {isStrict ? 'Ditegakkan' : 'Standby'}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-6">
                        {/* GPS Geofencing */}
                        <div className="space-y-4 rounded-xl border p-4">
                            <div className="flex flex-wrap items-center justify-between gap-3">
                                <div>
                                    <div className="text-sm font-semibold">
                                        Wajib Verifikasi Lokasi GPS (Geofencing)
                                    </div>
                                    <p className="text-xs text-muted-foreground">
                                        Validasi jarak pegawai terhadap titik koordinat toko/kantor.
                                    </p>
                                </div>
                                <Switch
                                    checked={data.require_gps}
                                    onCheckedChange={(v) => setData('require_gps', v)}
                                />
                            </div>

                            <div className="grid gap-4 sm:grid-cols-3">
                                <div className="space-y-1.5">
                                    <Label htmlFor="office-lat">Latitude Kantor</Label>
                                    <Input
                                        id="office-lat"
                                        value={data.office_latitude}
                                        onChange={(e) =>
                                            setData('office_latitude', e.target.value)
                                        }
                                        placeholder="-6.2000000"
                                    />
                                    <InputError message={errors.office_latitude} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="office-lng">Longitude Kantor</Label>
                                    <Input
                                        id="office-lng"
                                        value={data.office_longitude}
                                        onChange={(e) =>
                                            setData('office_longitude', e.target.value)
                                        }
                                        placeholder="106.8166667"
                                    />
                                    <InputError message={errors.office_longitude} />
                                </div>
                                <div className="space-y-1.5">
                                    <Label htmlFor="geo-radius">Radius Maksimal (meter)</Label>
                                    <Input
                                        id="geo-radius"
                                        type="number"
                                        min={20}
                                        max={10000}
                                        value={data.geofence_radius_meters}
                                        onChange={(e) =>
                                            setData(
                                                'geofence_radius_meters',
                                                e.target.value === '' ? 20 : Number(e.target.value),
                                            )
                                        }
                                    />
                                    <InputError message={errors.geofence_radius_meters} />
                                </div>
                            </div>

                            <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                                <div className="space-y-1">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={detectCurrentOfficeLocation}
                                        disabled={locating}
                                    >
                                        <Navigation className="mr-1.5 h-3.5 w-3.5" />
                                        {locating
                                            ? 'Mengambil Koordinat...'
                                            : 'Ambil Koordinat Lokasi Saat Ini'}
                                    </Button>
                                    {geoError && (
                                        <p className="text-xs text-destructive">{geoError}</p>
                                    )}
                                </div>

                                <div className="flex items-center gap-2.5">
                                    <Switch
                                        id="block-geofence"
                                        checked={data.block_outside_geofence}
                                        onCheckedChange={(v) =>
                                            setData('block_outside_geofence', v)
                                        }
                                    />
                                    <Label htmlFor="block-geofence" className="text-xs">
                                        Blokir absen di luar radius (jika off, hanya ditandai flag)
                                    </Label>
                                </div>
                            </div>
                        </div>

                        {/* Selfie */}
                        <div className="grid gap-4 sm:grid-cols-2">
                            <div className="flex items-center justify-between gap-3 rounded-xl border p-4">
                                <div className="flex items-start gap-2.5">
                                    <Camera className="mt-0.5 h-4 w-4 text-primary" />
                                    <div>
                                        <div className="text-sm font-medium">
                                            Wajib Selfie Saat Masuk
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Pegawai wajib melampirkan foto saat Clock-In.
                                        </p>
                                    </div>
                                </div>
                                <Switch
                                    checked={data.require_selfie}
                                    onCheckedChange={(v) => setData('require_selfie', v)}
                                />
                            </div>

                            <div className="flex items-center justify-between gap-3 rounded-xl border p-4">
                                <div className="flex items-start gap-2.5">
                                    <Camera className="mt-0.5 h-4 w-4 text-primary" />
                                    <div>
                                        <div className="text-sm font-medium">
                                            Wajib Selfie Saat Pulang
                                        </div>
                                        <p className="text-xs text-muted-foreground">
                                            Pegawai wajib melampirkan foto saat Clock-Out.
                                        </p>
                                    </div>
                                </div>
                                <Switch
                                    checked={data.require_selfie_on_clock_out}
                                    onCheckedChange={(v) =>
                                        setData('require_selfie_on_clock_out', v)
                                    }
                                />
                            </div>
                        </div>

                        {/* Whitelist IP Kantor */}
                        <div className="space-y-1.5 rounded-xl border p-4">
                            <Label
                                htmlFor="allowed-ips"
                                className="flex items-center gap-2 text-sm font-medium"
                            >
                                <Network className="h-4 w-4 text-primary" />
                                Whitelist IP WiFi Kantor (Opsional)
                            </Label>
                            <p className="text-xs text-muted-foreground">
                                Kosongkan jika mengizinkan semua jaringan. Isi satu alamat IP per
                                baris untuk membatasi absensi hanya dari WiFi toko saat Mode Ketat
                                aktif.
                            </p>
                            <Textarea
                                id="allowed-ips"
                                rows={3}
                                value={data.allowed_ip_addresses}
                                onChange={(e) => setData('allowed_ip_addresses', e.target.value)}
                                placeholder={"182.253.10.12\n103.45.21.9"}
                                className="font-mono text-xs"
                            />
                            <InputError message={errors.allowed_ip_addresses} />
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end">
                    <Button type="submit" disabled={processing} className="w-full sm:w-auto">
                        <Save className="mr-2 h-4 w-4" />
                        {processing ? 'Menyimpan...' : 'Simpan Kebijakan Absensi'}
                    </Button>
                </div>
            </form>
        </>
    );
}

AttendanceSettingsPage.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Absensi Harian', href: '/attendance' },
            { title: 'Kebijakan Absensi', href: '/attendance/settings' },
        ]}
    >
        {page}
    </AppLayout>
);
