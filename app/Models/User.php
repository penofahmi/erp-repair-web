<?php

namespace App\Models;

// use Illuminate\Contracts\Auth\MustVerifyEmail;
use Database\Factories\UserFactory;
use Illuminate\Database\Eloquent\Attributes\Fillable;
use Illuminate\Database\Eloquent\Attributes\Hidden;
use Illuminate\Database\Eloquent\Factories\HasFactory;
use Illuminate\Database\Eloquent\SoftDeletes;
use Illuminate\Foundation\Auth\User as Authenticatable;
use Illuminate\Notifications\Notifiable;
use Laravel\Fortify\TwoFactorAuthenticatable;
use Laravel\Sanctum\HasApiTokens;
use Spatie\Permission\Traits\HasRoles;

#[Fillable(['name', 'email', 'password', 'phone_number', 'is_active', 'locale', 'theme_preset', 'email_verified_at'])]
#[Hidden(['password', 'two_factor_secret', 'two_factor_recovery_codes', 'remember_token'])]
class User extends Authenticatable
{
    /** @use HasFactory<UserFactory> */
    use HasApiTokens, HasFactory, HasRoles, Notifiable, SoftDeletes, TwoFactorAuthenticatable;

    protected $attributes = [
        'is_active' => true,
    ];

    /**
     * Get the attributes that should be cast.
     *
     * @return array<string, string>
     */
    protected function casts(): array
    {
        return [
            'email_verified_at' => 'datetime',
            'password' => 'hashed',
            'two_factor_confirmed_at' => 'datetime',
            'is_active' => 'boolean',
        ];
    }

    /**
     * Servisan yang ditangani oleh user ini sebagai teknisi.
     */
    public function handledServiceOrders()
    {
        return $this->hasMany(ServiceOrder::class, 'technician_id');
    }

    /**
     * Servisan yang didaftarkan/diterima oleh user ini sebagai kasir/frontdesk.
     */
    public function createdServiceOrders()
    {
        return $this->hasMany(ServiceOrder::class, 'created_by');
    }

    /**
     * Transaksi kasir (POS) yang diproses oleh user ini.
     */
    public function posTransactions()
    {
        return $this->hasMany(PosTransaction::class, 'user_id');
    }

    /**
     * Catatan absensi harian milik pegawai ini.
     */
    public function attendances()
    {
        return $this->hasMany(Attendance::class, 'user_id');
    }

    /**
     * Pengajuan izin/sakit/cuti milik pegawai ini.
     */
    public function leaveRequests()
    {
        return $this->hasMany(LeaveRequest::class, 'user_id');
    }
}
