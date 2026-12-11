<?php

namespace App\Http\Controllers\Api\V1;

use App\Http\Controllers\Controller;
use App\Http\Resources\V1\NotificationResource;
use App\Traits\ApiResponse;
use Illuminate\Http\JsonResponse;
use Illuminate\Http\Request;

class NotificationController extends Controller
{
    use ApiResponse;

    /**
     * Daftar notifikasi user yang sedang login + jumlah belum dibaca.
     */
    public function index(Request $request): JsonResponse
    {
        $perPage = min(max((int) $request->query('per_page', 20), 1), 100);
        $user = $request->user();

        $notifications = $user->notifications()->latest()->paginate($perPage);

        return $this->paginatedResponse(
            NotificationResource::collection($notifications),
            'Notifikasi berhasil dimuat.',
            ['unread_count' => $user->unreadNotifications()->count()]
        );
    }

    /**
     * Tandai satu notifikasi telah dibaca.
     */
    public function markAsRead(Request $request, string $id): JsonResponse
    {
        $notification = $request->user()->notifications()->findOrFail($id);

        if ($notification->unread()) {
            $notification->markAsRead();
        }

        return $this->successResponse(
            new NotificationResource($notification->fresh()),
            'Notifikasi ditandai telah dibaca.'
        );
    }

    /**
     * Tandai semua notifikasi telah dibaca.
     */
    public function markAllAsRead(Request $request): JsonResponse
    {
        $request->user()->unreadNotifications()->update(['read_at' => now()]);

        return $this->successResponse(null, 'Semua notifikasi telah ditandai terbaca.');
    }

    /**
     * Hapus satu notifikasi.
     */
    public function destroy(Request $request, string $id): JsonResponse
    {
        $request->user()->notifications()->findOrFail($id)->delete();

        return $this->successResponse(null, 'Notifikasi berhasil dihapus.');
    }
}
