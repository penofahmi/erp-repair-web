<?php

namespace App\Http\Controllers\Settings;

use App\Http\Controllers\Controller;
use App\Models\StoreSetting;
use App\Support\ActivityLogger;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Illuminate\Support\Facades\Storage;
use Inertia\Inertia;
use Inertia\Response;

class StoreSettingController extends Controller
{
    public function index(): Response
    {
        $store = StoreSetting::first();
        if (! $store) {
            $store = StoreSetting::create(['store_name' => 'Anugerah Computer']);
        }

        return Inertia::render('settings/store', [
            'store' => $store,
        ]);
    }

    public function update(Request $request): RedirectResponse
    {
        $store = StoreSetting::first() ?? StoreSetting::create(['store_name' => 'Anugerah Computer']);

        $validated = $request->validate([
            'store_name' => ['required', 'string', 'max:255'],
            'hero_badge' => ['nullable', 'string', 'max:255'],
            'hero_headline' => ['nullable', 'string', 'max:255'],
            'hero_headline_highlight' => ['nullable', 'string', 'max:255'],
            'hero_description' => ['nullable', 'string'],
            'address' => ['nullable', 'string', 'max:255'],
            'phone' => ['nullable', 'string', 'max:255'],
            'whatsapp_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'facebook_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'instagram_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'tiktok_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'youtube_url' => ['nullable', 'string', 'url:http,https', 'max:255'],
            'open_hours' => ['nullable', 'string', 'max:255'],
            'map_embed_url' => ['nullable', 'string', 'url:http,https', 'max:1000'],
            'services' => ['nullable', 'array', 'max:20'],
            'features' => ['nullable', 'array', 'max:20'],
            'existing_slider_images' => ['nullable', 'array', 'max:10'],
            'existing_slider_images.*' => ['string'],
            'logo' => ['nullable', 'image:allow_svg', 'mimes:jpeg,png,jpg,webp,svg', 'max:2048'],
            'remove_logo' => ['nullable'],
            'new_slider_images' => ['nullable', 'array', 'max:10'],
            'new_slider_images.*' => ['image', 'mimes:jpeg,png,jpg,webp', 'max:4096'],
        ]);

        // 1. Kelola Slider Images + bersihkan file fisik slider lama yang dihapus
        $oldSliders = is_array($store->slider_images) ? $store->slider_images : [];
        $keptSliders = array_values(array_filter(
            (array) $request->input('existing_slider_images', []),
            fn ($item) => is_string($item) && $item !== '' && in_array($item, $oldSliders, true)
        ));

        $removedSliders = array_diff($oldSliders, $keptSliders);
        foreach ($removedSliders as $removedUrl) {
            $cleanPath = ltrim(str_replace('/storage/', '', $removedUrl), '/');
            if ($cleanPath !== '' && str_starts_with($cleanPath, 'landing/')) {
                Storage::disk('public')->delete($cleanPath);
            }
        }

        if ($request->hasFile('new_slider_images')) {
            foreach ($request->file('new_slider_images') as $file) {
                $path = $file->store('landing/slider', 'public');
                $keptSliders[] = '/storage/'.$path;
            }
        }
        $validated['slider_images'] = array_slice($keptSliders, 0, 10);

        // 2. Kelola Logo Toko (ganti / hapus)
        $removeLogo = filter_var($request->input('remove_logo', false), FILTER_VALIDATE_BOOLEAN);

        if ($request->hasFile('logo')) {
            if ($store->logo_path) {
                $oldPath = ltrim(str_replace('/storage/', '', $store->logo_path), '/');
                if (str_starts_with($oldPath, 'landing/')) {
                    Storage::disk('public')->delete($oldPath);
                }
            }
            $logoPath = $request->file('logo')->store('landing', 'public');
            $validated['logo_path'] = '/storage/'.$logoPath;
        } elseif ($removeLogo && $store->logo_path) {
            $oldPath = ltrim(str_replace('/storage/', '', $store->logo_path), '/');
            if (str_starts_with($oldPath, 'landing/')) {
                Storage::disk('public')->delete($oldPath);
            }
            $validated['logo_path'] = null;
        }

        unset($validated['existing_slider_images'], $validated['new_slider_images'], $validated['logo'], $validated['remove_logo']);

        if ($request->boolean('_sync_sections')) {
            $validated['services'] = $validated['services'] ?? [];
            $validated['features'] = $validated['features'] ?? [];
        }

        $store->update($validated);

        Cache::forget('store_name');
        Cache::forget('store_branding');
        Cache::forget('ai_store_identity');

        ActivityLogger::record(
            'settings',
            'update_store',
            "Memperbarui pengaturan toko ({$store->store_name})",
            $store,
            ['store_name' => $store->store_name],
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => 'Pengaturan toko berhasil diperbarui dan langsung aktif di seluruh aplikasi.',
        ]);

        return redirect()->back();
    }
}
