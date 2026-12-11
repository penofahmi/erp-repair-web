<?php

namespace App\Providers;

use App\Models\ServiceOrder;
use App\Models\User;
use App\Observers\ServiceOrderObserver;
use App\Support\ActivityLogger;
use Carbon\CarbonImmutable;
use Illuminate\Auth\Events\Failed;
use Illuminate\Auth\Events\Login;
use Illuminate\Auth\Events\Logout;
use Illuminate\Support\Facades\Date;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Event;
use Illuminate\Support\Facades\Gate;
use Illuminate\Support\Facades\URL;
use Illuminate\Support\ServiceProvider;
use Illuminate\Validation\Rules\Password;

class AppServiceProvider extends ServiceProvider
{
    /**
     * Register any application services.
     */
    public function register(): void
    {
        //
    }

    /**
     * Bootstrap any application services.
     */
    public function boot(): void
    {
        $this->configureDefaults();
        if (config('app.env') === 'production') {
            URL::forceScheme('https');
        }

        ServiceOrder::observe(ServiceOrderObserver::class);

        // Super-Admin Bypass: role 'administrator' selalu memiliki akses penuh terhadap seluruh permission
        Gate::before(function (User $user, string $ability): ?bool {
            return $user->hasRole('administrator') ? true : null;
        });

        // Catat aktivitas autentikasi ke Audit Log Sistem
        Event::listen(Login::class, function (Login $event): void {
            if ($event->user instanceof User) {
                ActivityLogger::record(
                    'auth',
                    'login',
                    "Masuk ke sistem sebagai {$event->user->name}",
                    $event->user,
                    ['guard' => $event->guard],
                    'info',
                    $event->user,
                );
            }
        });

        Event::listen(Logout::class, function (Logout $event): void {
            if ($event->user instanceof User) {
                ActivityLogger::record(
                    'auth',
                    'logout',
                    "Keluar dari sistem ({$event->user->name})",
                    $event->user,
                    ['guard' => $event->guard],
                    'info',
                    $event->user,
                );
            }
        });

        Event::listen(Failed::class, function (Failed $event): void {
            $email = (string) ($event->credentials['email'] ?? 'tidak diketahui');
            ActivityLogger::record(
                'auth',
                'login_failed',
                "Percobaan login gagal untuk akun {$email}",
                $event->user instanceof User ? $event->user : null,
                ['email' => $email, 'guard' => $event->guard],
                'warning',
                $event->user instanceof User ? $event->user : null,
            );
        });

    }

    /**
     * Configure default behaviors for production-ready applications.
     */
    protected function configureDefaults(): void
    {
        Date::use(CarbonImmutable::class);

        DB::prohibitDestructiveCommands(
            app()->isProduction(),
        );

        Password::defaults(fn (): Password => Password::min(8));
    }
}
