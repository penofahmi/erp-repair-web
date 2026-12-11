<?php

namespace App\Support;

use App\Models\ActivityLog;
use App\Models\User;
use Illuminate\Database\Eloquent\Model;
use Illuminate\Support\Facades\Log;
use Illuminate\Support\Str;

class ActivityLogger
{
    /**
     * Daftar modul audit sistem yang didukung beserta label ramah pengguna.
     *
     * @return array<string, string>
     */
    public static function modules(): array
    {
        return [
            'auth' => 'Autentikasi',
            'service' => 'Layanan Servis',
            'warranty' => 'Garansi',
            'pos' => 'Penjualan',
            'inventory' => 'Inventaris',
            'finance' => 'Keuangan',
            'staff' => 'Pegawai',
            'role' => 'Role & Hak Akses',
            'settings' => 'Pengaturan',
            'trash' => 'Arsip Data',
        ];
    }

    /**
     * Catat aktivitas penting sistem secara aman (tidak pernah menggagalkan transaksi utama).
     *
     * @param  array<string, mixed>|null  $properties
     */
    public static function record(
        string $module,
        string $action,
        string $description,
        ?Model $subject = null,
        ?array $properties = null,
        string $severity = 'info',
        ?User $actor = null,
    ): void {
        try {
            $user = $actor ?? auth()->user();
            $request = app()->bound('request') ? request() : null;

            $userRole = null;
            if ($user instanceof User && method_exists($user, 'getRoleNames')) {
                $userRole = $user->getRoleNames()->first();
            }

            ActivityLog::create([
                'user_id' => $user instanceof User ? $user->id : null,
                'user_name' => $user instanceof User ? Str::limit($user->name, 120, '') : 'Sistem',
                'user_role' => $userRole ? Str::limit((string) $userRole, 60, '') : null,
                'module' => Str::limit($module, 50, ''),
                'action' => Str::limit($action, 50, ''),
                'severity' => in_array($severity, ['info', 'warning', 'danger'], true) ? $severity : 'info',
                'description' => Str::limit($description, 500),
                'subject_type' => $subject ? class_basename($subject) : null,
                'subject_id' => $subject?->getKey(),
                'properties' => $properties !== [] ? $properties : null,
                'ip_address' => $request?->ip(),
                'user_agent' => $request?->userAgent() ? Str::limit((string) $request->userAgent(), 255, '') : null,
                'created_at' => now(),
            ]);
        } catch (\Throwable $e) {
            Log::warning('Gagal mencatat ActivityLog: '.$e->getMessage());
        }
    }
}
