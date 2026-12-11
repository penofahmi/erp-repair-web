<?php

namespace App\Http\Middleware;

use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\Auth;
use Laravel\Sanctum\PersonalAccessToken;
use Spatie\Permission\PermissionRegistrar;
use Symfony\Component\HttpFoundation\Response;

class CheckUserIsActive
{
    /**
     * Blokir akses jika akun pegawai dinonaktifkan oleh admin.
     * Mendukung mode Web (Session/Inertia) dan Mobile API (Sanctum Stateless).
     */
    public function handle(Request $request, Closure $next): Response
    {
        $user = $request->user();

        if ($user && ! $user->is_active) {
            // Flush cache permission Spatie agar tidak ada sisa sesi
            app(PermissionRegistrar::class)->forgetCachedPermissions();

            // Mode Mobile API (Sanctum / JSON): langsung revoke token & kembalikan 403 JSON
            if ($request->expectsJson() || $request->is('api/*')) {
                if (method_exists($user, 'currentAccessToken')) {
                    $token = $user->currentAccessToken();
                    if ($token instanceof PersonalAccessToken) {
                        $token->delete();
                    }
                }

                return response()->json([
                    'success' => false,
                    'message' => 'Akun Anda telah dinonaktifkan. Hubungi administrator.',
                    'error_code' => 'ACCOUNT_INACTIVE',
                ], 403);
            }

            // Mode Web (Session / Inertia)
            Auth::logout();

            $request->session()->invalidate();
            $request->session()->regenerateToken();

            return redirect()->route('login')->withErrors([
                'email' => 'Akun Anda telah dinonaktifkan. Hubungi administrator.',
            ]);
        }

        return $next($request);
    }
}
