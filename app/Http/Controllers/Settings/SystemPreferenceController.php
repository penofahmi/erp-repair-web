<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\StoreSetting;
use App\Support\ActivityLogger;
use App\Support\SystemPreferences;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;

class SystemPreferenceController extends Controller
{
    /**
     * Halaman Pengaturan Sistem & Regional (Bahasa, Tema, Mata Uang, Zona Waktu).
     */
    public function index(): Response
    {
        $store = StoreSetting::first() ?? StoreSetting::create(['store_name' => 'Anugerah Computer']);

        return Inertia::render('settings/system', [
            'preferences' => SystemPreferences::storeDefaults(),
            'options' => [
                'locales' => SystemPreferences::supportedLocales(),
                'themes' => SystemPreferences::themePresets(),
                'currencies' => SystemPreferences::currencyPresets(),
                'timezones' => SystemPreferences::timezones(),
                'date_formats' => SystemPreferences::dateFormats(),
            ],
            'storeName' => $store->store_name,
        ]);
    }

    /**
     * Perbarui Pengaturan Sistem & Regional Global oleh Administrator.
     */
    public function update(Request $request): RedirectResponse
    {
        $validLocales = array_column(SystemPreferences::supportedLocales(), 'code');
        $validThemes = array_column(SystemPreferences::themePresets(), 'id');
        $validDateFormats = array_column(SystemPreferences::dateFormats(), 'value');

        if ($request->input('currency_thousand_separator') === 'space') {
            $request->merge(['currency_thousand_separator' => ' ']);
        }

        $validated = $request->validate([
            'locale' => ['required', 'string', Rule::in($validLocales)],
            'theme_preset' => ['required', 'string', Rule::in($validThemes)],
            'default_appearance' => ['required', 'string', Rule::in(['system', 'light', 'dark'])],
            'currency_code' => ['required', 'string', 'max:10'],
            'currency_symbol' => ['required', 'string', 'max:10'],
            'currency_position' => ['required', 'string', Rule::in(['prefix', 'suffix'])],
            'currency_thousand_separator' => ['present', 'string', Rule::in(['.', ',', ' '])],
            'currency_decimal_separator' => ['required', 'string', Rule::in([',', '.'])],
            'currency_decimals' => ['required', 'integer', 'min:0', 'max:2'],
            'timezone' => ['required', 'string', 'timezone'],
            'date_format' => ['required', 'string', Rule::in($validDateFormats)],
            'time_format' => ['required', 'string', Rule::in(['24h', '12h'])],
        ]);

        $store = StoreSetting::first() ?? StoreSetting::create(['store_name' => 'Anugerah Computer']);
        $store->update($validated);

        SystemPreferences::forgetCache();

        ActivityLogger::record(
            'settings',
            'update_system',
            "Memperbarui preferensi sistem ({$validated['locale']}, {$validated['theme_preset']}, {$validated['currency_code']}, {$validated['timezone']})",
            $store,
            $validated,
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Pengaturan sistem, bahasa, tema, mata uang, dan zona waktu berhasil diperbarui.',
        ]);

        return back();
    }

    /**
     * Perbarui Preferensi Pribadi User (override Bahasa & Tema Warna per pengguna).
     */
    public function updatePersonal(Request $request): RedirectResponse
    {
        $validLocales = array_column(SystemPreferences::supportedLocales(), 'code');
        $validThemes = array_column(SystemPreferences::themePresets(), 'id');

        $validated = $request->validate([
            'locale' => ['nullable', 'string', Rule::in($validLocales)],
            'theme_preset' => ['nullable', 'string', Rule::in($validThemes)],
        ]);

        $user = $request->user();
        $updates = [];
        if (array_key_exists('locale', $validated)) {
            $updates['locale'] = $validated['locale'];
        }
        if (array_key_exists('theme_preset', $validated)) {
            $updates['theme_preset'] = $validated['theme_preset'];
        }
        if ($updates !== []) {
            $user->update($updates);
        }

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Preferensi bahasa dan tema pribadi Anda berhasil disimpan.',
        ]);

        return back();
    }
}
