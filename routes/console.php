<?php

use App\Enums\BookingStatus;
use App\Enums\ProductStatus;
use App\Enums\WarrantyStatus;
use App\Models\OnlineBooking;
use App\Models\Product;
use App\Models\Warranty;
use Illuminate\Foundation\Inspiring;
use Illuminate\Support\Facades\Artisan;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Schedule;

Artisan::command('inspire', function () {
    $this->comment(Inspiring::quote());
})->purpose('Display an inspiring quote');

Artisan::command('bookings:expire-stale', function () {
    $expiredCount = 0;

    OnlineBooking::whereIn('status', [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value])
        ->whereNotNull('expires_at')
        ->where('expires_at', '<=', now())
        ->chunkById(50, function ($bookings) use (&$expiredCount) {
            foreach ($bookings as $booking) {
                DB::transaction(function () use ($booking, &$expiredCount) {
                    $locked = OnlineBooking::whereKey($booking->id)->lockForUpdate()->first();
                    if (! $locked || ! in_array($locked->status->value, [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value], true)) {
                        return;
                    }

                    $locked->update(['status' => BookingStatus::CANCELLED]);
                    $expiredCount++;

                    if ($locked->product_id) {
                        $product = Product::lockForUpdate()->find($locked->product_id);
                        $hasOtherActive = OnlineBooking::where('product_id', $locked->product_id)
                            ->where('id', '!=', $locked->id)
                            ->whereIn('status', [BookingStatus::PENDING->value, BookingStatus::CONFIRMED->value])
                            ->exists();

                        if ($product && $product->status === ProductStatus::BOOKED && ! $hasOtherActive) {
                            $product->update(['status' => ProductStatus::READY]);
                        }
                    }
                });
            }
        });

    $this->info("Kedaluwarsa booking selesai diproses: {$expiredCount} pesanan dibatalkan & stok dilepas.");
})->purpose('Batalkan otomatis booking online yang melewati batas waktu 24 jam dan lepaskan status laptop ke Ready');

Artisan::command('warranties:mark-expired', function () {
    $updated = Warranty::where('status', WarrantyStatus::ACTIVE->value)
        ->whereDate('end_date', '<', today())
        ->update(['status' => WarrantyStatus::EXPIRED->value]);

    $this->info("Pembaruan status garansi selesai: {$updated} garansi ditandai kedaluwarsa.");
})->purpose('Tandai kartu garansi aktif yang telah melewati tanggal akhir sebagai kedaluwarsa');

Schedule::command('bookings:expire-stale')->everyFifteenMinutes()->withoutOverlapping();
Schedule::command('warranties:mark-expired')->dailyAt('00:05')->withoutOverlapping();
