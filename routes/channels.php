<?php

use Illuminate\Support\Facades\Broadcast;

Broadcast::channel('App.Models.User.{id}', function ($user, $id) {
    return (bool) $user->is_active && (int) $user->id === (int) $id;
});

// 1. Lonceng Notifikasi Global (semua staf aktif dengan role apa pun)
Broadcast::channel('admin.notifications', function ($user) {
    return (bool) $user->is_active && ($user->hasRole('administrator') || $user->roles()->exists());
});

// 2. Ruang Live Chat per-nota
Broadcast::channel('chat.service.{serviceOrderId}', function ($user, $serviceOrderId) {
    return (bool) $user->is_active && $user->can('chat.manage');
});
