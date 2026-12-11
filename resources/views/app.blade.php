<!DOCTYPE html>
<html
    lang="{{ str_replace('_', '-', app()->getLocale()) }}"
    @if (($themePreset ?? 'wood') !== 'wood') data-theme="{{ $themePreset }}" @endif
    data-default-appearance="{{ $defaultAppearance ?? 'system' }}"
    @class(['dark' => ($appearance ?? 'system') == 'dark'])
>
    <head>
        <meta charset="utf-8">
        <meta name="viewport" content="width=device-width, initial-scale=1">
        <meta name="csrf-token" content="{{ csrf_token() }}">

        {{-- Inline script to detect system dark mode preference and apply it immediately --}}
        <script>
            (function() {
                const appearance = '{{ $appearance ?? "system" }}';

                if (appearance === 'system') {
                    const prefersDark = window.matchMedia('(prefers-color-scheme: dark)').matches;

                    if (prefersDark) {
                        document.documentElement.classList.add('dark');
                    }
                }
            })();
        </script>

        {{-- Inline style to set the HTML background color based on our theme in app.css --}}
        <style>
            html {
                background-color: oklch(1 0 0);
            }

            html.dark {
                background-color: oklch(0.145 0 0);
            }
        </style>

        @php
            $branding = null;
            try {
                $branding = \Illuminate\Support\Facades\Cache::remember('store_branding', 86400, function () {
                    $s = \App\Models\StoreSetting::first();
                    return [
                        'name' => $s?->store_name ?: config('app.name', 'Anugerah Computer'),
                        'logo_path' => $s?->logo_path ?: null,
                        'address' => $s?->address ?: '',
                        'phone' => $s?->phone ?: '',
                        'whatsapp_url' => $s?->whatsapp_url ?: '',
                    ];
                });
            } catch (\Throwable) {
                $branding = null;
            }
            $dynamicLogo = $branding['logo_path'] ?? null;
            $dynamicStoreName = $branding['name'] ?? config('app.name', 'Anugerah Computer');
        @endphp

        @if ($dynamicLogo)
            <link rel="icon" href="{{ $dynamicLogo }}">
            <link rel="apple-touch-icon" href="{{ $dynamicLogo }}">
        @else
            <link rel="icon" href="/favicon.ico" sizes="any">
            <link rel="icon" href="/favicon.svg" type="image/svg+xml">
            <link rel="apple-touch-icon" href="/apple-touch-icon.png">
        @endif

        @viteReactRefresh
        @vite(['resources/css/app.css', 'resources/js/app.tsx', "resources/js/pages/{$page['component']}.tsx"])
        <x-inertia::head>
            <title>{{ $dynamicStoreName }}</title>
        </x-inertia::head>
    </head>
    <body class="font-sans antialiased">
        <x-inertia::app />
    </body>
</html>
