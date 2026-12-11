<?php

namespace App\Http\Middleware;

use App\Support\SystemPreferences;
use Carbon\Carbon;
use Closure;
use Illuminate\Http\Request;
use Symfony\Component\HttpFoundation\Response;

class ApplyAppPreferences
{
    public function handle(Request $request, Closure $next): Response
    {
        $prefs = SystemPreferences::resolve($request->user());

        $locale = (string) ($prefs['locale'] ?? 'id');
        $timezone = (string) ($prefs['timezone'] ?? config('app.timezone', 'Asia/Jakarta'));

        app()->setLocale($locale);
        Carbon::setLocale($locale);

        if (in_array($timezone, timezone_identifiers_list(), true)) {
            config(['app.timezone' => $timezone]);
            date_default_timezone_set($timezone);
        }

        return $next($request);
    }
}
