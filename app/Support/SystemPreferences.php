<?php

namespace App\Support;

use App\Models\StoreSetting;
use App\Models\User;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Schema;

class SystemPreferences
{
    public const CACHE_KEY = 'store_system_preferences';

    /**
     * @return array<int, array{code: string, label: string, native: string}>
     */
    public static function supportedLocales(): array
    {
        return [
            ['code' => 'id', 'label' => 'Indonesian', 'native' => 'Bahasa Indonesia'],
            ['code' => 'en', 'label' => 'English', 'native' => 'English'],
            ['code' => 'ms', 'label' => 'Malay', 'native' => 'Bahasa Melayu'],
        ];
    }

    /**
     * @return array<int, array{id: string, label: string, description: string, swatch: string}>
     */
    public static function themePresets(): array
    {
        return [
            [
                'id' => 'wood',
                'label' => 'Warm Wood',
                'description' => 'Tema kayu hangat klasik khas Anugerah Computer.',
                'swatch' => '#7c4d2b',
            ],
            [
                'id' => 'ocean',
                'label' => 'Enterprise Blue',
                'description' => 'Biru korporat profesional yang bersih dan tegas.',
                'swatch' => '#1d4ed8',
            ],
            [
                'id' => 'emerald',
                'label' => 'Modern Emerald',
                'description' => 'Hijau zamrud segar cocok untuk fokus operasional harian.',
                'swatch' => '#047857',
            ],
            [
                'id' => 'indigo',
                'label' => 'Corporate Indigo',
                'description' => 'Indigo modern bergaya SaaS enterprise.',
                'swatch' => '#4338ca',
            ],
            [
                'id' => 'slate',
                'label' => 'Executive Slate',
                'description' => 'Abu-abu monokrom minimalis dengan kontras tinggi.',
                'swatch' => '#334155',
            ],
            [
                'id' => 'rose',
                'label' => 'Ruby Rose',
                'description' => 'Aksen merah ruby elegan dan energik.',
                'swatch' => '#be123c',
            ],
        ];
    }

    /**
     * @return array<int, array{code: string, name: string, symbol: string, position: string, thousand_separator: string, decimal_separator: string, decimals: int}>
     */
    public static function currencyPresets(): array
    {
        return [
            [
                'code' => 'IDR',
                'name' => 'Indonesian Rupiah (IDR)',
                'symbol' => 'Rp',
                'position' => 'prefix',
                'thousand_separator' => '.',
                'decimal_separator' => ',',
                'decimals' => 0,
            ],
            [
                'code' => 'USD',
                'name' => 'US Dollar (USD)',
                'symbol' => '$',
                'position' => 'prefix',
                'thousand_separator' => ',',
                'decimal_separator' => '.',
                'decimals' => 2,
            ],
            [
                'code' => 'SGD',
                'name' => 'Singapore Dollar (SGD)',
                'symbol' => 'S$',
                'position' => 'prefix',
                'thousand_separator' => ',',
                'decimal_separator' => '.',
                'decimals' => 2,
            ],
            [
                'code' => 'MYR',
                'name' => 'Malaysian Ringgit (MYR)',
                'symbol' => 'RM',
                'position' => 'prefix',
                'thousand_separator' => ',',
                'decimal_separator' => '.',
                'decimals' => 2,
            ],
            [
                'code' => 'EUR',
                'name' => 'Euro (EUR)',
                'symbol' => '€',
                'position' => 'suffix',
                'thousand_separator' => '.',
                'decimal_separator' => ',',
                'decimals' => 2,
            ],
        ];
    }

    /**
     * @return array<int, array{value: string, label: string}>
     */
    public static function timezones(): array
    {
        return [
            ['value' => 'Asia/Jakarta', 'label' => 'WIB — Asia/Jakarta (UTC+07:00)'],
            ['value' => 'Asia/Makassar', 'label' => 'WITA — Asia/Makassar (UTC+08:00)'],
            ['value' => 'Asia/Jayapura', 'label' => 'WIT — Asia/Jayapura (UTC+09:00)'],
            ['value' => 'Asia/Singapore', 'label' => 'SGT — Asia/Singapore (UTC+08:00)'],
            ['value' => 'Asia/Kuala_Lumpur', 'label' => 'MYT — Asia/Kuala Lumpur (UTC+08:00)'],
            ['value' => 'UTC', 'label' => 'UTC — Universal Coordinated Time (UTC+00:00)'],
        ];
    }

    /**
     * @return array<int, array{value: string, label: string}>
     */
    public static function dateFormats(): array
    {
        return [
            ['value' => 'd M Y', 'label' => '09 Des 2026 (d M Y)'],
            ['value' => 'd/m/Y', 'label' => '09/12/2026 (DD/MM/YYYY)'],
            ['value' => 'Y-m-d', 'label' => '2026-12-09 (YYYY-MM-DD)'],
            ['value' => 'M d, Y', 'label' => 'Dec 09, 2026 (M d, Y)'],
        ];
    }

    /**
     * @return array<string, mixed>
     */
    public static function defaults(): array
    {
        return [
            'locale' => 'id',
            'theme_preset' => 'wood',
            'default_appearance' => 'system',
            'currency_code' => 'IDR',
            'currency_symbol' => 'Rp',
            'currency_position' => 'prefix',
            'currency_thousand_separator' => '.',
            'currency_decimal_separator' => ',',
            'currency_decimals' => 0,
            'timezone' => 'Asia/Jakarta',
            'date_format' => 'd M Y',
            'time_format' => '24h',
        ];
    }

    /**
     * Mengambil preferensi sistem global dari store_settings (di-cache).
     *
     * @return array<string, mixed>
     */
    public static function storeDefaults(): array
    {
        return Cache::remember(self::CACHE_KEY, 86400, function () {
            $defaults = self::defaults();

            if (! Schema::hasTable('store_settings')) {
                return $defaults;
            }

            $store = StoreSetting::first();
            if (! $store) {
                return $defaults;
            }

            return [
                'locale' => $store->locale ?: $defaults['locale'],
                'theme_preset' => $store->theme_preset ?: $defaults['theme_preset'],
                'default_appearance' => $store->default_appearance ?: $defaults['default_appearance'],
                'currency_code' => $store->currency_code ?: $defaults['currency_code'],
                'currency_symbol' => $store->currency_symbol ?: $defaults['currency_symbol'],
                'currency_position' => $store->currency_position ?: $defaults['currency_position'],
                'currency_thousand_separator' => $store->currency_thousand_separator ?? $defaults['currency_thousand_separator'],
                'currency_decimal_separator' => $store->currency_decimal_separator ?? $defaults['currency_decimal_separator'],
                'currency_decimals' => (int) ($store->currency_decimals ?? $defaults['currency_decimals']),
                'timezone' => $store->timezone ?: $defaults['timezone'],
                'date_format' => $store->date_format ?: $defaults['date_format'],
                'time_format' => $store->time_format ?: $defaults['time_format'],
            ];
        });
    }

    /**
     * Mengembalikan preferensi efektif (gabungan global + override pribadi user).
     *
     * @return array<string, mixed>
     */
    public static function resolve(?User $user = null): array
    {
        $store = self::storeDefaults();
        $validLocales = array_column(self::supportedLocales(), 'code');
        $validThemes = array_column(self::themePresets(), 'id');

        $effectiveLocale = ($user && $user->locale && in_array($user->locale, $validLocales, true))
            ? $user->locale
            : $store['locale'];

        $effectiveTheme = ($user && $user->theme_preset && in_array($user->theme_preset, $validThemes, true))
            ? $user->theme_preset
            : $store['theme_preset'];

        return [
            'locale' => $effectiveLocale,
            'store_locale' => $store['locale'],
            'user_locale' => $user?->locale,
            'theme_preset' => $effectiveTheme,
            'store_theme_preset' => $store['theme_preset'],
            'user_theme_preset' => $user?->theme_preset,
            'default_appearance' => $store['default_appearance'],
            'currency' => [
                'code' => $store['currency_code'],
                'symbol' => $store['currency_symbol'],
                'position' => $store['currency_position'],
                'thousand_separator' => $store['currency_thousand_separator'],
                'decimal_separator' => $store['currency_decimal_separator'],
                'decimals' => (int) $store['currency_decimals'],
            ],
            'timezone' => $store['timezone'],
            'date_format' => $store['date_format'],
            'time_format' => $store['time_format'],
        ];
    }

    public static function forgetCache(): void
    {
        Cache::forget(self::CACHE_KEY);
    }
}
