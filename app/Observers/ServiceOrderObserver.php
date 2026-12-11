<?php

namespace App\Observers;

use App\Models\ServiceOrder;
use App\Models\User;
use App\Notifications\ServiceOrderStatusChanged;
use Illuminate\Database\Eloquent\Collection;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Facades\Notification;

class ServiceOrderObserver
{
    public static bool $suppressNotifications = false;

    public function created(ServiceOrder $serviceOrder): void
    {
        if (self::$suppressNotifications) {
            return;
        }

        $serviceOrder->loadMissing([
            'device' => fn ($q) => $q->withTrashed(),
            'customer' => fn ($q) => $q->withTrashed(),
        ]);

        $brand = $serviceOrder->device?->brand ?? 'Perangkat';
        $customerName = $serviceOrder->customer?->name ?? 'Pelanggan';

        $this->notifySafely(
            $serviceOrder,
            'service_new',
            'Servisan Baru Masuk',
            "{$brand} milik {$customerName} masuk antrean."
        );
    }

    public function updated(ServiceOrder $serviceOrder): void
    {
        if (self::$suppressNotifications || ! $serviceOrder->isDirty('status')) {
            return;
        }

        $serviceOrder->loadMissing([
            'device' => fn ($q) => $q->withTrashed(),
            'customer' => fn ($q) => $q->withTrashed(),
        ]);

        $newStatus = $serviceOrder->status->value;
        $brand = $serviceOrder->device?->brand ?? 'Perangkat';
        $customerName = $serviceOrder->customer?->name ?? 'Pelanggan';

        if ($newStatus === 'waiting_approval') {
            $cost = 'Rp '.number_format((float) $serviceOrder->estimated_cost, 0, ',', '.');
            $this->notifySafely(
                $serviceOrder,
                'service_waiting',
                'Persetujuan Biaya',
                "Teknisi mengestimasi biaya {$cost} untuk {$brand} milik {$customerName}. Mohon hubungi pelanggan."
            );
        } elseif ($newStatus === 'approved') {
            $this->notifySafely(
                $serviceOrder,
                'service_approved',
                'Biaya Disetujui',
                "Pelanggan {$customerName} menyetujui biaya servis untuk {$brand}. Teknisi bisa mulai pengerjaan."
            );
        } elseif ($newStatus === 'cancelled') {
            $this->notifySafely(
                $serviceOrder,
                'service_cancelled',
                'Servis Dibatalkan',
                "Pelanggan {$customerName} membatalkan servis {$brand}."
            );
        } elseif ($newStatus === 'completed') {
            $this->notifySafely(
                $serviceOrder,
                'service_completed',
                'Servis Selesai',
                "Perbaikan {$brand} milik {$customerName} sudah selesai. Segera kabari pelanggan."
            );
        }
    }

    protected function notifySafely(ServiceOrder $serviceOrder, string $type, string $title, string $message): void
    {
        $actorId = auth()->id();

        DB::afterCommit(function () use ($serviceOrder, $type, $title, $message, $actorId): void {
            try {
                $users = $this->resolveRecipients($actorId);
                if ($users->isEmpty()) {
                    return;
                }

                Notification::send($users, new ServiceOrderStatusChanged(
                    $serviceOrder,
                    $type,
                    $title,
                    $message
                ));
            } catch (\Throwable $e) {
                Log::warning('Gagal mengirim notifikasi servis real-time: '.$e->getMessage());
            }
        });
    }

    /**
     * @return Collection<int, User>
     */
    protected function resolveRecipients(?int $actorId = null): Collection
    {
        return User::where('is_active', true)
            ->when($actorId !== null, fn ($q) => $q->where('id', '!=', $actorId))
            ->where(function ($q) {
                $q->whereHas('roles', fn ($qr) => $qr->where('name', 'administrator'))
                    ->orWhereHas('roles.permissions', fn ($qp) => $qp->where('name', 'services.view'))
                    ->orWhereHas('permissions', fn ($qp) => $qp->where('name', 'services.view'));
            })
            ->get();
    }
}
