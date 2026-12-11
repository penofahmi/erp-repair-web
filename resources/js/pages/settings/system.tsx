import { Head, useForm } from '@inertiajs/react';
import {
    CalendarClock,
    Check,
    Coins,
    Globe2,
    Monitor,
    Moon,
    Palette,
    Save,
    Sun,
} from 'lucide-react';
import { useEffect, useRef } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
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
import {
    applyColorTheme,
    formatDateWithSettings,
    formatMoneyWithSettings,
    formatTimeWithSettings,
    useAppSettings,
} from '@/hooks/use-app-settings';
import { cn } from '@/lib/utils';

interface SystemPreferencesPageProps {
    preferences: {
        locale: string;
        theme_preset: string;
        default_appearance: 'system' | 'light' | 'dark';
        currency_code: string;
        currency_symbol: string;
        currency_position: 'prefix' | 'suffix';
        currency_thousand_separator: string;
        currency_decimal_separator: string;
        currency_decimals: number;
        timezone: string;
        date_format: string;
        time_format: '24h' | '12h';
    };
    options: {
        locales: Array<{ code: string; label: string; native: string }>;
        themes: Array<{ id: string; label: string; description: string; swatch: string }>;
        currencies: Array<{
            code: string;
            name: string;
            symbol: string;
            position: 'prefix' | 'suffix';
            thousand_separator: string;
            decimal_separator: string;
            decimals: number;
        }>;
        timezones: Array<{ value: string; label: string }>;
        date_formats: Array<{ value: string; label: string }>;
    };
}

export default function SystemPreferencesPage({
    preferences,
    options,
}: SystemPreferencesPageProps) {
    const { settings } = useAppSettings();
    const persistedThemeRef = useRef(settings.theme_preset);
    persistedThemeRef.current = settings.theme_preset;

    useEffect(() => {
        return () => {
            applyColorTheme(persistedThemeRef.current);
        };
    }, []);

    const { data, setData, put, processing, errors } = useForm({
        ...preferences,
    });

    const handleCurrencyPreset = (code: string) => {
        const found = options.currencies.find((c) => c.code === code);
        if (found) {
            setData((prev) => ({
                ...prev,
                currency_code: found.code,
                currency_symbol: found.symbol,
                currency_position: found.position,
                currency_thousand_separator: found.thousand_separator,
                currency_decimal_separator: found.decimal_separator,
                currency_decimals: found.decimals,
            }));
        } else {
            setData('currency_code', code);
        }
    };

    const handleThemeSelect = (themeId: string) => {
        setData('theme_preset', themeId);
        applyColorTheme(themeId);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        put('/settings/system', { preserveScroll: true });
    };

    const now = new Date();
    const previewMoney = formatMoneyWithSettings(12450500.75, {
        code: data.currency_code,
        symbol: data.currency_symbol,
        position: data.currency_position,
        thousand_separator: data.currency_thousand_separator,
        decimal_separator: data.currency_decimal_separator,
        decimals: Number(data.currency_decimals),
    });

    const previewDate = formatDateWithSettings(
        now,
        {
            locale: data.locale,
            timezone: data.timezone,
            date_format: data.date_format,
            time_format: data.time_format,
        },
        true,
    );

    const previewTime = formatTimeWithSettings(
        now,
        {
            locale: data.locale,
            timezone: data.timezone,
            time_format: data.time_format,
        },
        true,
    );

    return (
        <>
            <Head title="Pengaturan Sistem & Regional" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                <form onSubmit={handleSubmit} className="mx-auto w-full max-w-5xl space-y-6">
                    <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                        <Heading
                            title="Sistem & Regional"
                            description="Atur bahasa bawaan, tema warna, mata uang, dan zona waktu."
                        />
                    <Button type="submit" disabled={processing} className="w-full shrink-0 sm:w-auto">
                        <Save className="mr-2 h-4 w-4" />
                        {processing ? 'Menyimpan...' : 'Simpan Pengaturan'}
                    </Button>
                </div>

                {/* 1. Multi-Bahasa */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Globe2 className="h-4 w-4 text-primary" />
                            Bahasa Default
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Bahasa bawaan untuk semua pengguna. Setiap akun tetap dapat memilih bahasa sendiri.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <div className="grid gap-3 sm:grid-cols-3">
                            {options.locales.map((loc) => {
                                const selected = data.locale === loc.code;

                                return (
                                    <button
                                        key={loc.code}
                                        type="button"
                                        onClick={() => setData('locale', loc.code)}
                                        className={cn(
                                            'flex items-center justify-between rounded-xl border p-3.5 text-left transition-all',
                                            selected
                                                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                                : 'hover:bg-muted/40',
                                        )}
                                    >
                                        <div>
                                            <div className="text-sm font-semibold">{loc.native}</div>
                                            <div className="text-xs text-muted-foreground">
                                                {loc.label} ({loc.code.toUpperCase()})
                                            </div>
                                        </div>
                                        {selected && <Check className="h-4 w-4 text-primary" />}
                                    </button>
                                );
                            })}
                        </div>
                        <InputError message={errors.locale} className="mt-2" />
                    </CardContent>
                </Card>

                {/* 2. Tema Warna & Mode Tampilan */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Palette className="h-4 w-4 text-primary" />
                            Tema Warna &amp; Mode Tampilan
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Pilih warna utama aplikasi dan mode tampilan bawaan.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="space-y-5">
                        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3">
                            {options.themes.map((theme) => {
                                const selected = data.theme_preset === theme.id;

                                return (
                                    <button
                                        key={theme.id}
                                        type="button"
                                        onClick={() => handleThemeSelect(theme.id)}
                                        className={cn(
                                            'flex items-start gap-3 rounded-xl border p-3.5 text-left transition-all',
                                            selected
                                                ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                                : 'hover:bg-muted/40',
                                        )}
                                    >
                                        <span
                                            className="mt-0.5 flex h-7 w-7 shrink-0 items-center justify-center rounded-full border shadow-xs"
                                            style={{ backgroundColor: theme.swatch }}
                                        >
                                            {selected && <Check className="h-3.5 w-3.5 text-white" />}
                                        </span>
                                        <div className="min-w-0">
                                            <div className="text-sm font-semibold">{theme.label}</div>
                                            <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                                {theme.description}
                                            </p>
                                        </div>
                                    </button>
                                );
                            })}
                        </div>

                        <div className="space-y-2 border-t pt-4">
                            <InputError message={errors.theme_preset} />
                            <Label className="text-xs font-medium text-muted-foreground">
                                Mode Tampilan Bawaan
                            </Label>
                            <div className="flex flex-wrap gap-2">
                                {(
                                    [
                                        { value: 'light', label: 'Terang', icon: Sun },
                                        { value: 'dark', label: 'Gelap', icon: Moon },
                                        { value: 'system', label: 'Ikuti Perangkat', icon: Monitor },
                                    ] as const
                                ).map(({ value, label, icon: Icon }) => (
                                    <Button
                                        key={value}
                                        type="button"
                                        size="sm"
                                        variant={
                                            data.default_appearance === value ? 'default' : 'outline'
                                        }
                                        onClick={() => setData('default_appearance', value)}
                                    >
                                        <Icon className="mr-1.5 h-3.5 w-3.5" />
                                        {label}
                                    </Button>
                                ))}
                            </div>
                            <InputError message={errors.default_appearance} />
                        </div>
                    </CardContent>
                </Card>

                {/* 3. Format Mata Uang */}
                <Card>
                    <CardHeader className="pb-3">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <Coins className="h-4 w-4 text-primary" />
                                    Format Mata Uang
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Atur simbol, posisi, pemisah angka, dan jumlah desimal.
                                </CardDescription>
                            </div>
                            <Badge variant="secondary" className="w-fit font-mono text-sm">
                                Pratinjau: {previewMoney}
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent className="space-y-4">
                        <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-3">
                            <div className="space-y-1.5">
                                <Label>Preset Mata Uang</Label>
                                <Select
                                    value={data.currency_code}
                                    onValueChange={handleCurrencyPreset}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {options.currencies.map((cur) => (
                                            <SelectItem key={cur.code} value={cur.code}>
                                                {cur.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.currency_code} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="currency-symbol">Simbol Mata Uang</Label>
                                <Input
                                    id="currency-symbol"
                                    value={data.currency_symbol}
                                    onChange={(e) => setData('currency_symbol', e.target.value)}
                                    placeholder="Rp / $ / RM"
                                />
                                <InputError message={errors.currency_symbol} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Posisi Simbol</Label>
                                <Select
                                    value={data.currency_position}
                                    onValueChange={(v) =>
                                        setData('currency_position', v as 'prefix' | 'suffix')
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="prefix">Di Depan (Rp 100.000)</SelectItem>
                                        <SelectItem value="suffix">Di Belakang (100.000 €)</SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.currency_position} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Pemisah Ribuan</Label>
                                <Select
                                    value={data.currency_thousand_separator}
                                    onValueChange={(v) =>
                                        setData('currency_thousand_separator', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value=".">Titik (1.000.000)</SelectItem>
                                        <SelectItem value=",">Koma (1,000,000)</SelectItem>
                                        <SelectItem value=" ">Spasi (1 000 000)</SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.currency_thousand_separator} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Pemisah Desimal</Label>
                                <Select
                                    value={data.currency_decimal_separator}
                                    onValueChange={(v) =>
                                        setData('currency_decimal_separator', v)
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value=",">Koma (,00)</SelectItem>
                                        <SelectItem value=".">Titik (.00)</SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.currency_decimal_separator} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Jumlah Desimal</Label>
                                <Select
                                    value={String(data.currency_decimals)}
                                    onValueChange={(v) => setData('currency_decimals', Number(v))}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="0">Tanpa Desimal</SelectItem>
                                        <SelectItem value="2">2 Desimal</SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.currency_decimals} />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* 4. Zona Waktu & Format Tanggal / Jam */}
                <Card>
                    <CardHeader className="pb-3">
                        <div className="flex flex-col justify-between gap-2 sm:flex-row sm:items-center">
                            <div>
                                <CardTitle className="flex items-center gap-2 text-base">
                                    <CalendarClock className="h-4 w-4 text-primary" />
                                    Zona Waktu &amp; Format Tanggal/Jam
                                </CardTitle>
                                <CardDescription className="text-xs">
                                    Digunakan pada transaksi, nota servis, laporan, dan absensi.
                                </CardDescription>
                            </div>
                            <Badge variant="outline" className="w-fit font-mono text-xs">
                                {previewDate} ({previewTime})
                            </Badge>
                        </div>
                    </CardHeader>
                    <CardContent>
                        <div className="grid gap-4 sm:grid-cols-3">
                            <div className="space-y-1.5">
                                <Label>Zona Waktu</Label>
                                <Select
                                    value={data.timezone}
                                    onValueChange={(v) => setData('timezone', v)}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {options.timezones.map((tz) => (
                                            <SelectItem key={tz.value} value={tz.value}>
                                                {tz.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.timezone} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Format Tanggal</Label>
                                <Select
                                    value={data.date_format}
                                    onValueChange={(v) => setData('date_format', v)}
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        {options.date_formats.map((df) => (
                                            <SelectItem key={df.value} value={df.value}>
                                                {df.label}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.date_format} />
                            </div>

                            <div className="space-y-1.5">
                                <Label>Format Jam</Label>
                                <Select
                                    value={data.time_format}
                                    onValueChange={(v) =>
                                        setData('time_format', v as '24h' | '12h')
                                    }
                                >
                                    <SelectTrigger>
                                        <SelectValue />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="24h">24 Jam (14:30)</SelectItem>
                                        <SelectItem value="12h">12 Jam (02:30 PM)</SelectItem>
                                    </SelectContent>
                                </Select>
                                <InputError message={errors.time_format} />
                            </div>
                        </div>
                    </CardContent>
                </Card>

                <div className="flex justify-end">
                    <Button type="submit" disabled={processing} className="w-full sm:w-auto">
                        <Save className="mr-2 h-4 w-4" />
                        {processing ? 'Menyimpan...' : 'Simpan Semua Pengaturan Sistem'}
                    </Button>
                </div>
                </form>
            </div>
        </>
    );
}

SystemPreferencesPage.layout = {
    breadcrumbs: [
        {
            title: 'Sistem & Regional',
            href: '/settings/system',
        },
    ],
};
