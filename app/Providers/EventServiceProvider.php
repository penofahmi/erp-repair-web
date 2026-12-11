<?php

namespace App\Providers;

use Illuminate\Auth\Listeners\SendEmailVerificationNotification;
use Illuminate\Foundation\Support\Providers\EventServiceProvider as ServiceProvider;

class EventServiceProvider extends ServiceProvider
{
    /**
     * Mendaftarkan Event dan Listener
     */
    protected $listen = [
        // Laravel 13 sudah mendaftarkan SendEmailVerificationNotification secara otomatis
    ];

    /**
     * Register any events for your application.
     */
    public function boot(): void
    {
        //
    }

    /**
     * Determine if events and listeners should be automatically discovered.
     */
    public function shouldDiscoverEvents(): bool
    {
        return false;
    }

    /**
     * Cegah pendaftaran ganda SendEmailVerificationNotification (sudah didaftarkan oleh framework).
     */
    protected function configureEmailVerification(): void
    {
        //
    }
}
