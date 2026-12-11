<?php

namespace App\Http\Middleware;

use App\Models\StoreSetting;
use App\Support\Permissions;
use App\Support\SystemPreferences;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Cache;
use Inertia\Middleware;

class HandleInertiaRequests extends Middleware
{
    /**
     * The root template that's loaded on the first page visit.
     *
     * @see https://inertiajs.com/server-side-setup#root-template
     *
     * @var string
     */
    protected $rootView = 'app';

    /**
     * Determines the current asset version.
     *
     * @see https://inertiajs.com/asset-versioning
     */
    public function version(Request $request): ?string
    {
        return parent::version($request);
    }

    /**
     * Define the props that are shared by default.
     *
     * @see https://inertiajs.com/shared-data
     *
     * @return array<string, mixed>
     */
    public function share(Request $request): array
    {
        $storeBranding = Cache::remember('store_branding', 86400, function () {
            $store = StoreSetting::first();

            return [
                'name' => $store?->store_name ?: config('app.name', 'Anugerah Computer'),
                'logo_path' => $store?->logo_path ?: null,
                'address' => $store?->address ?: '',
                'phone' => $store?->phone ?: '',
                'whatsapp_url' => $store?->whatsapp_url ?: '',
            ];
        });

        $user = $request->user();
        $isSuperAdmin = (bool) $user?->hasRole('administrator');
        $userPermissions = $user
            ? ($isSuperAdmin
                ? Permissions::allNames()
                : $user->getAllPermissions()->pluck('name')->values()->all())
            : [];

        $appSettings = SystemPreferences::resolve($user);

        return [
            ...parent::share($request),
            'name' => $storeBranding['name'],
            'storeBranding' => $storeBranding,
            'appSettings' => $appSettings,
            'auth' => [
                'user' => $user ? array_merge($user->toArray(), [
                    'roles' => $user->getRoleNames()->values()->all(),
                    'permissions' => $userPermissions,
                    'is_super_admin' => $isSuperAdmin,
                    'notifications' => $user->notifications()->take(10)->get(),
                    'unread_notifications_count' => $user->unreadNotifications()->count(),
                ]) : null,

            ],
            'toast' => $request->session()->get('toast'),
            'sidebarOpen' => ! $request->hasCookie('sidebar_state') || $request->cookie('sidebar_state') === 'true',
        ];
    }
}
