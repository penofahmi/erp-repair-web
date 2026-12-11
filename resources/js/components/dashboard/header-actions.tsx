import { router, usePage } from '@inertiajs/react';
import { Check, Globe, Moon, Palette, RotateCcw, Sun, User } from 'lucide-react';
import { useState } from 'react';

import { AdminAiCopilotDrawer } from '@/components/dashboard/admin-ai-copilot-drawer';
import { UserMenuContent } from '@/components/dashboard/user-menu-content';
import { NotificationPopover } from '@/components/notifications/notification-popover';
import { Avatar, AvatarFallback, AvatarImage } from '@/components/ui/avatar';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { useSidebar } from '@/components/ui/sidebar';
import {
    APP_LOCALE_OPTIONS,
    APP_THEME_OPTIONS,
    applyColorTheme,
    useAppSettings,
} from '@/hooks/use-app-settings';
import { useAppearance } from '@/hooks/use-appearance';
import { useIsMobile } from '@/hooks/use-mobile';
import { usePermission } from '@/hooks/use-permission';
import { update as updatePreferences } from '@/routes/preferences';

export function HeaderActions() {
    const { auth } = usePage().props as any;
    const { can } = usePermission();
    const isMobile = useIsMobile();
    const { state } = useSidebar();
    const { resolvedAppearance, updateAppearance } = useAppearance();
    const { settings, t } = useAppSettings();
    const [updatingPref, setUpdatingPref] = useState(false);

    const activeTheme =
        APP_THEME_OPTIONS.find((item) => item.id === settings.theme_preset) ??
        APP_THEME_OPTIONS[0];

    const toggleAppearance = () => {
        updateAppearance(resolvedAppearance === 'dark' ? 'light' : 'dark');
    };

    const handleChangeLocale = (locale: string | null) => {
        if (updatingPref) {
            return;
        }
        if (locale === settings.user_locale && locale !== null) {
            return;
        }

        setUpdatingPref(true);
        router.patch(
            updatePreferences.url(),
            { locale },
            {
                preserveScroll: true,
                preserveState: true,
                onFinish: () => setUpdatingPref(false),
            },
        );
    };

    const handleChangeTheme = (themePreset: string | null) => {
        if (updatingPref) {
            return;
        }

        const nextEffective = themePreset ?? settings.store_theme_preset;
        applyColorTheme(nextEffective);

        setUpdatingPref(true);
        router.patch(
            updatePreferences.url(),
            { theme_preset: themePreset },
            {
                preserveScroll: true,
                preserveState: true,
                onError: () => applyColorTheme(settings.theme_preset),
                onFinish: () => setUpdatingPref(false),
            },
        );
    };

    return (
        <div className="flex items-center gap-1 sm:gap-1.5">
            {can('ai.copilot') && <AdminAiCopilotDrawer />}

            {/* PILIH BAHASA CEPAT */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="sm"
                        disabled={updatingPref}
                        className="h-9 gap-1.5 px-2.5 text-xs font-medium"
                        aria-label={t('header.language', 'Bahasa')}
                        title={t('header.language', 'Bahasa')}
                    >
                        <Globe className="h-4 w-4 text-muted-foreground" />
                        <span className="hidden uppercase sm:inline">
                            {settings.locale}
                        </span>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-48 rounded-lg">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                        {t('header.language', 'Bahasa')}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {APP_LOCALE_OPTIONS.map((loc) => {
                        const isActive = settings.locale === loc.code;

                        return (
                            <DropdownMenuItem
                                key={loc.code}
                                onClick={() => handleChangeLocale(loc.code)}
                                className="flex cursor-pointer items-center justify-between gap-2"
                            >
                                <div className="flex flex-col">
                                    <span className="text-sm font-medium">
                                        {loc.native}
                                    </span>
                                    <span className="text-[11px] text-muted-foreground">
                                        {loc.label}
                                    </span>
                                </div>
                                {isActive && (
                                    <Check className="h-4 w-4 shrink-0 text-primary" />
                                )}
                            </DropdownMenuItem>
                        );
                    })}
                    {settings.user_locale !== null && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={() => handleChangeLocale(null)}
                                className="cursor-pointer text-xs text-muted-foreground"
                            >
                                <RotateCcw className="mr-2 h-3.5 w-3.5" />
                                {t('header.follow_store_default', 'Ikuti Default Toko')}
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            {/* PILIH TEMA WARNA CEPAT */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        disabled={updatingPref}
                        className="relative h-9 w-9"
                        aria-label={t('header.theme', 'Tema Warna')}
                        title={`${t('header.theme', 'Tema Warna')}: ${activeTheme.label}`}
                    >
                        <Palette className="h-[1.15rem] w-[1.15rem]" />
                        <span
                            className="absolute right-1.5 bottom-1.5 h-2 w-2 rounded-full ring-2 ring-background"
                            style={{ backgroundColor: activeTheme.swatch }}
                        />
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent align="end" className="w-52 rounded-lg">
                    <DropdownMenuLabel className="text-xs text-muted-foreground">
                        {t('header.theme', 'Tema Warna')}
                    </DropdownMenuLabel>
                    <DropdownMenuSeparator />
                    {APP_THEME_OPTIONS.map((theme) => {
                        const isActive = settings.theme_preset === theme.id;

                        return (
                            <DropdownMenuItem
                                key={theme.id}
                                onClick={() => handleChangeTheme(theme.id)}
                                className="flex cursor-pointer items-center justify-between gap-2"
                            >
                                <span className="flex items-center gap-2.5">
                                    <span
                                        className="h-4 w-4 shrink-0 rounded-full border shadow-2xs"
                                        style={{ backgroundColor: theme.swatch }}
                                    />
                                    <span className="text-sm">{theme.label}</span>
                                </span>
                                {isActive && (
                                    <Check className="h-4 w-4 shrink-0 text-primary" />
                                )}
                            </DropdownMenuItem>
                        );
                    })}
                    {settings.user_theme_preset !== null && (
                        <>
                            <DropdownMenuSeparator />
                            <DropdownMenuItem
                                onClick={() => handleChangeTheme(null)}
                                className="cursor-pointer text-xs text-muted-foreground"
                            >
                                <RotateCcw className="mr-2 h-3.5 w-3.5" />
                                {t('header.follow_store_default', 'Ikuti Default Toko')}
                            </DropdownMenuItem>
                        </>
                    )}
                </DropdownMenuContent>
            </DropdownMenu>

            {/* MODE TERANG / GELAP */}
            <Button
                variant="ghost"
                size="icon"
                onClick={toggleAppearance}
                className="h-9 w-9"
                aria-label={t('header.toggle_appearance', 'Ganti Mode Terang / Gelap')}
                title={t('header.toggle_appearance', 'Ganti Mode Terang / Gelap')}
            >
                <Sun className="h-[1.2rem] w-[1.2rem] scale-100 rotate-0 transition-all dark:scale-0 dark:-rotate-90" />
                <Moon className="absolute h-[1.2rem] w-[1.2rem] scale-0 rotate-90 transition-all dark:scale-100 dark:rotate-0" />
            </Button>

            {/* KOMPONEN NOTIFIKASI SISTEM (LONCENG) */}
            <NotificationPopover />

            {/* DROPDOWN USER */}
            <DropdownMenu>
                <DropdownMenuTrigger asChild>
                    <Button
                        variant="ghost"
                        size="icon"
                        className="h-9 w-9 rounded-full"
                    >
                        <Avatar className="size-8 overflow-hidden rounded-full">
                            <AvatarImage src={auth.user?.avatar} />
                            <AvatarFallback>
                                <User className="h-4 w-4" />
                            </AvatarFallback>
                        </Avatar>
                    </Button>
                </DropdownMenuTrigger>
                <DropdownMenuContent
                    className="min-w-56 rounded-lg"
                    align="end"
                    side={
                        isMobile
                            ? 'bottom'
                            : state === 'collapsed'
                              ? 'left'
                              : 'bottom'
                    }
                >
                    {auth?.user && <UserMenuContent user={auth.user} />}
                </DropdownMenuContent>
            </DropdownMenu>
        </div>
    );
}
