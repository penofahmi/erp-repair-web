import { usePage } from '@inertiajs/react';
import { useEffect } from 'react';
import { translate, type SupportedLocale } from '@/lib/i18n';

export interface AppCurrencySettings {
    code: string;
    symbol: string;
    position: 'prefix' | 'suffix';
    thousand_separator: string;
    decimal_separator: string;
    decimals: number;
}

export interface AppSettings {
    locale: SupportedLocale;
    store_locale: SupportedLocale;
    user_locale: SupportedLocale | null;
    theme_preset: string;
    store_theme_preset: string;
    user_theme_preset: string | null;
    default_appearance: 'system' | 'light' | 'dark';
    currency: AppCurrencySettings;
    timezone: string;
    date_format: string;
    time_format: '24h' | '12h';
}

export const APP_LOCALE_OPTIONS = [
    { code: 'id', short: 'ID', native: 'Bahasa Indonesia', label: 'Indonesian' },
    { code: 'en', short: 'EN', native: 'English', label: 'English' },
    { code: 'ms', short: 'MS', native: 'Bahasa Melayu', label: 'Malay' },
] as const;

export const APP_THEME_OPTIONS = [
    { id: 'wood', label: 'Warm Wood', swatch: '#7c4d2b' },
    { id: 'ocean', label: 'Enterprise Blue', swatch: '#1d4ed8' },
    { id: 'emerald', label: 'Modern Emerald', swatch: '#047857' },
    { id: 'indigo', label: 'Corporate Indigo', swatch: '#4338ca' },
    { id: 'slate', label: 'Executive Slate', swatch: '#334155' },
    { id: 'rose', label: 'Ruby Rose', swatch: '#be123c' },
] as const;

const DEFAULT_SETTINGS: AppSettings = {
    locale: 'id',
    store_locale: 'id',
    user_locale: null,
    theme_preset: 'wood',
    store_theme_preset: 'wood',
    user_theme_preset: null,
    default_appearance: 'system',
    currency: {
        code: 'IDR',
        symbol: 'Rp',
        position: 'prefix',
        thousand_separator: '.',
        decimal_separator: ',',
        decimals: 0,
    },
    timezone: 'Asia/Jakarta',
    date_format: 'd M Y',
    time_format: '24h',
};

export function applyColorTheme(preset?: string | null): void {
    if (typeof document === 'undefined') {
        return;
    }

    const theme = preset || 'wood';
    if (theme === 'wood') {
        document.documentElement.removeAttribute('data-theme');
    } else {
        document.documentElement.setAttribute('data-theme', theme);
    }

    try {
        localStorage.setItem('theme_preset', theme);
    } catch {
        // Ignore storage restrictions
    }
}

export function formatMoneyWithSettings(
    amount: number | string | null | undefined,
    currency: AppCurrencySettings = DEFAULT_SETTINGS.currency,
): string {
    const num = Number(amount ?? 0);
    if (!Number.isFinite(num)) {
        return `${currency.symbol} 0`;
    }

    const isNegative = num < 0;
    const abs = Math.abs(num);
    const decimals = Math.max(0, Math.min(2, Number(currency.decimals ?? 0)));
    const fixed = abs.toFixed(decimals);
    const [intPart, decPart] = fixed.split('.');

    const formattedInt = intPart.replace(/\B(?=(\d{3})+(?!\d))/g, currency.thousand_separator || '.');
    const formattedNumber =
        decimals > 0 && decPart !== undefined
            ? `${formattedInt}${currency.decimal_separator || ','}${decPart}`
            : formattedInt;

    const sign = isNegative ? '-' : '';
    const symbol = currency.symbol || 'Rp';

    return currency.position === 'suffix'
        ? `${sign}${formattedNumber} ${symbol}`
        : `${sign}${symbol} ${formattedNumber}`;
}

export function formatDateWithSettings(
    input: string | Date | null | undefined,
    options: {
        locale?: string;
        timezone?: string;
        date_format?: string;
        time_format?: '24h' | '12h';
    } = {},
    includeTime = false,
): string {
    if (!input) {
        return '-';
    }

    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime())) {
        return String(input);
    }

    const locale = options.locale === 'en' ? 'en-US' : options.locale === 'ms' ? 'ms-MY' : 'id-ID';
    const timeZone = options.timezone || 'Asia/Jakarta';
    const dateFormat = options.date_format || 'd M Y';
    const hour12 = options.time_format === '12h';

    const parts = new Intl.DateTimeFormat(locale, {
        timeZone,
        year: 'numeric',
        month: dateFormat.includes('M') ? 'short' : '2-digit',
        day: '2-digit',
    }).formatToParts(date);

    const get = (type: string) => parts.find((p) => p.type === type)?.value ?? '';
    const day = get('day');
    const month = get('month');
    const year = get('year');

    let formattedDate: string;
    switch (dateFormat) {
        case 'd/m/Y':
            formattedDate = `${day}/${month}/${year}`;
            break;
        case 'Y-m-d':
            formattedDate = `${year}-${month}-${day}`;
            break;
        case 'M d, Y':
            formattedDate = `${month} ${day}, ${year}`;
            break;
        case 'd M Y':
        default:
            formattedDate = `${day} ${month} ${year}`;
            break;
    }

    if (!includeTime) {
        return formattedDate;
    }

    const formattedTime = new Intl.DateTimeFormat(locale, {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        hour12,
    }).format(date);

    return `${formattedDate} ${formattedTime}`;
}

export function formatTimeWithSettings(
    input: string | Date | null | undefined,
    options: {
        locale?: string;
        timezone?: string;
        time_format?: '24h' | '12h';
    } = {},
    withSeconds = false,
): string {
    if (!input) {
        return '-';
    }

    const date = input instanceof Date ? input : new Date(input);
    if (Number.isNaN(date.getTime())) {
        return String(input);
    }

    const locale = options.locale === 'en' ? 'en-US' : options.locale === 'ms' ? 'ms-MY' : 'id-ID';
    const timeZone = options.timezone || 'Asia/Jakarta';
    const hour12 = options.time_format === '12h';

    return new Intl.DateTimeFormat(locale, {
        timeZone,
        hour: '2-digit',
        minute: '2-digit',
        ...(withSeconds ? { second: '2-digit' } : {}),
        hour12,
    }).format(date);
}

export function useAppSettings() {
    const page = usePage<{ appSettings?: Partial<AppSettings> }>();
    const raw = page.props.appSettings;

    const settings: AppSettings = {
        ...DEFAULT_SETTINGS,
        ...raw,
        currency: {
            ...DEFAULT_SETTINGS.currency,
            ...(raw?.currency ?? {}),
        },
    };

    const t = (key: string, fallback?: string): string =>
        translate(settings.locale, key, fallback);

    const formatCurrency = (amount: number | string | null | undefined): string =>
        formatMoneyWithSettings(amount, settings.currency);

    const formatDate = (input: string | Date | null | undefined): string =>
        formatDateWithSettings(input, settings, false);

    const formatDateTime = (input: string | Date | null | undefined): string =>
        formatDateWithSettings(input, settings, true);

    const formatTime = (input: string | Date | null | undefined, withSeconds = false): string =>
        formatTimeWithSettings(input, settings, withSeconds);

    return {
        settings,
        locale: settings.locale,
        themePreset: settings.theme_preset,
        currency: settings.currency,
        timezone: settings.timezone,
        dateFormat: settings.date_format,
        timeFormat: settings.time_format,
        t,
        formatCurrency,
        formatDate,
        formatDateTime,
        formatTime,
    };
}

export function useSyncAppTheme(): void {
    const { settings } = useAppSettings();

    useEffect(() => {
        applyColorTheme(settings.theme_preset);
        if (typeof document !== 'undefined') {
            document.documentElement.lang = settings.locale || 'id';
        }
    }, [settings.theme_preset, settings.locale]);
}
