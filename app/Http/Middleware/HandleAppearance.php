<?php

namespace App\Http\Middleware;

use App\Support\SystemPreferences;
use Closure;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\View;
use Symfony\Component\HttpFoundation\Response;

class HandleAppearance
{
    /**
     * Handle an incoming request.
     *
     * @param  Closure(Request): (Response)  $next
     */
    public function handle(Request $request, Closure $next): Response
    {
        $preferences = SystemPreferences::resolve($request->user());
        $defaultAppearance = (string) ($preferences['default_appearance'] ?? 'system');
        $appearance = $request->cookie('appearance') ?: $defaultAppearance;

        View::share('appearance', $appearance);
        View::share('defaultAppearance', $defaultAppearance);
        View::share('themePreset', (string) ($preferences['theme_preset'] ?? 'wood'));

        return $next($request);
    }
}
