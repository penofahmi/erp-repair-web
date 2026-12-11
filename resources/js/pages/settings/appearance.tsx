import { Head, useForm } from '@inertiajs/react';
import { Check, Globe2, Palette, RotateCcw, Save } from 'lucide-react';
import { useEffect, useRef } from 'react';
import AppearanceTabs from '@/components/dashboard/appearance-tabs';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import InputError from '@/components/ui/input-error';
import {
    APP_LOCALE_OPTIONS,
    APP_THEME_OPTIONS,
    applyColorTheme,
    useAppSettings,
} from '@/hooks/use-app-settings';
import { cn } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { update as updatePreferences } from '@/routes/preferences';

export default function Appearance() {
    const { settings } = useAppSettings();
    const persistedThemeRef = useRef(settings.theme_preset);
    persistedThemeRef.current = settings.theme_preset;

    useEffect(() => {
        return () => {
            applyColorTheme(persistedThemeRef.current);
        };
    }, []);

    const { data, setData, patch, processing, errors } = useForm<{
        locale: string | null;
        theme_preset: string | null;
    }>({
        locale: settings.user_locale,
        theme_preset: settings.user_theme_preset,
    });

    useEffect(() => {
        setData({
            locale: settings.user_locale,
            theme_preset: settings.user_theme_preset,
        });
    }, [settings.user_locale, settings.user_theme_preset]);

    const effectiveTheme = data.theme_preset ?? settings.store_theme_preset;
    const effectiveLocale = data.locale ?? settings.store_locale;

    const handleSelectTheme = (themeId: string | null) => {
        setData('theme_preset', themeId);
        applyColorTheme(themeId ?? settings.store_theme_preset);
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        patch(updatePreferences.url(), { preserveScroll: true });
    };

    return (
        <>
            <Head title="Pengaturan Tampilan & Bahasa" />

            <h1 className="sr-only">Pengaturan Tampilan &amp; Bahasa</h1>

            <div className="max-w-3xl space-y-6">
                    <Heading
                        variant="small"
                        title="Tampilan & Bahasa"
                        description="Sesuaikan mode tampilan, tema warna, dan bahasa untuk akun Anda."
                    />

                {/* Mode Terang / Gelap */}
                <Card>
                    <CardHeader className="pb-3">
                        <CardTitle className="text-base">Mode Tampilan</CardTitle>
                        <CardDescription className="text-xs">
                            Berlaku langsung pada perangkat ini.
                        </CardDescription>
                    </CardHeader>
                    <CardContent>
                        <AppearanceTabs />
                    </CardContent>
                </Card>

                {/* Preferensi Pribadi Tersimpan di Akun */}
                <form onSubmit={handleSubmit} className="space-y-6">
                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <Palette className="h-4 w-4 text-primary" />
                                        Tema Warna Pribadi
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        {data.theme_preset
                                            ? 'Menggunakan pilihan warna pribadi Anda.'
                                            : `Mengikuti default toko (${settings.store_theme_preset}).`}
                                    </CardDescription>
                                </div>
                                {data.theme_preset && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => handleSelectTheme(null)}
                                    >
                                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                        Ikuti Default Toko
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="grid grid-cols-2 gap-2.5 sm:grid-cols-3">
                                {APP_THEME_OPTIONS.map((theme) => {
                                    const selected = effectiveTheme === theme.id;

                                    return (
                                        <button
                                            key={theme.id}
                                            type="button"
                                            onClick={() => handleSelectTheme(theme.id)}
                                            className={cn(
                                                'flex items-center gap-2.5 rounded-lg border p-3 text-left transition-all',
                                                selected
                                                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                                    : 'hover:bg-muted/40',
                                            )}
                                        >
                                            <span
                                                className="flex h-6 w-6 shrink-0 items-center justify-center rounded-full border"
                                                style={{ backgroundColor: theme.swatch }}
                                            >
                                                {selected && (
                                                    <Check className="h-3.5 w-3.5 text-white" />
                                                )}
                                            </span>
                                            <span className="truncate text-xs font-medium">
                                                {theme.label}
                                            </span>
                                        </button>
                                    );
                                })}
                            </div>
                            <InputError message={errors.theme_preset} className="mt-2" />
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="pb-3">
                            <div className="flex flex-wrap items-center justify-between gap-2">
                                <div>
                                    <CardTitle className="flex items-center gap-2 text-base">
                                        <Globe2 className="h-4 w-4 text-primary" />
                                        Bahasa Antarmuka Pribadi
                                    </CardTitle>
                                    <CardDescription className="text-xs">
                                        {data.locale
                                            ? 'Menggunakan pilihan bahasa pribadi Anda.'
                                            : `Mengikuti bahasa default toko (${settings.store_locale.toUpperCase()}).`}
                                    </CardDescription>
                                </div>
                                {data.locale && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="ghost"
                                        onClick={() => setData('locale', null)}
                                    >
                                        <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                                        Ikuti Default Toko
                                    </Button>
                                )}
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="grid gap-2.5 sm:grid-cols-3">
                                {APP_LOCALE_OPTIONS.map((loc) => {
                                    const selected = effectiveLocale === loc.code;

                                    return (
                                        <button
                                            key={loc.code}
                                            type="button"
                                            onClick={() => setData('locale', loc.code)}
                                            className={cn(
                                                'flex items-center justify-between rounded-lg border p-3 text-left transition-all',
                                                selected
                                                    ? 'border-primary bg-primary/5 ring-1 ring-primary'
                                                    : 'hover:bg-muted/40',
                                            )}
                                        >
                                            <div>
                                                <div className="text-sm font-medium">
                                                    {loc.native}
                                                </div>
                                                <div className="text-[11px] text-muted-foreground">
                                                    {loc.label}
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

                    <div className="flex justify-end">
                        <Button type="submit" disabled={processing} className="w-full sm:w-auto">
                            <Save className="mr-2 h-4 w-4" />
                            {processing ? 'Menyimpan...' : 'Simpan Preferensi Pribadi'}
                        </Button>
                    </div>
                </form>
            </div>
        </>
    );
}

Appearance.layout = {
    breadcrumbs: [
        {
            title: 'Tampilan & Bahasa',
            href: editAppearance(),
        },
    ],
};
