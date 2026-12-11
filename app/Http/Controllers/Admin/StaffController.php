<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use Carbon\Carbon;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Facades\Hash;
use Illuminate\Support\Facades\Schema;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;

class StaffController extends Controller
{
    /**
     * Normalisasi nomor telepon Indonesia ke format 62... (null jika kosong).
     */
    private function normalizePhone(?string $value): ?string
    {
        if (! $value) {
            return null;
        }

        $clean = preg_replace('/[^0-9]/', '', $value) ?? '';

        if ($clean === '') {
            return null;
        }

        if (str_starts_with($clean, '0')) {
            return '62'.substr($clean, 1);
        }

        if (str_starts_with($clean, '8')) {
            return '62'.$clean;
        }

        return $clean;
    }

    /**
     * Menampilkan daftar pegawai beserta KPI, filter pencarian, status, dan role.
     */
    public function index(Request $request): Response
    {
        $perPage = $this->resolvePerPageParam($request);
        $limit = $this->resolvePerPage($request);
        $currentUserId = auth()->id();

        $pegawais = User::with('roles')
            ->withCount([
                'handledServiceOrders',
                'createdServiceOrders',
                'posTransactions',
            ])
            ->when($request->filled('search'), function ($query) use ($request) {
                $search = trim((string) $request->input('search'));
                $normalizedPhone = $this->normalizePhone($search);

                $query->where(function ($q) use ($search, $normalizedPhone) {
                    $q->where('name', 'like', "%{$search}%")
                        ->orWhere('email', 'like', "%{$search}%")
                        ->orWhere('phone_number', 'like', "%{$search}%");

                    if ($normalizedPhone && $normalizedPhone !== $search) {
                        $q->orWhere('phone_number', 'like', "%{$normalizedPhone}%");
                    }
                });
            })
            ->when($request->filled('status') && $request->status !== 'all', function ($query) use ($request) {
                $status = $request->status === 'active';
                $query->where('is_active', $status);
            })
            ->when($request->filled('role') && $request->role !== 'all', function ($query) use ($request) {
                $query->whereHas('roles', function ($q) use ($request) {
                    $q->where('name', $request->role);
                });
            })
            ->latest()
            ->paginate($limit)
            ->withQueryString()
            ->through(fn (User $user) => [
                'id' => $user->id,
                'name' => $user->name,
                'email' => $user->email,
                'phone_number' => $user->phone_number,
                'is_active' => (bool) $user->is_active,
                'role' => $user->roles->first()?->name ?? '-',
                'is_current_user' => $user->id === $currentUserId,
                'handled_services_count' => (int) $user->handled_service_orders_count,
                'created_services_count' => (int) $user->created_service_orders_count,
                'pos_transactions_count' => (int) $user->pos_transactions_count,
                'created_at_formatted' => $user->created_at
                    ? Carbon::parse($user->created_at)->locale('id')->translatedFormat('d M Y')
                    : '-',
            ]);

        $rolesQuery = Role::where('guard_name', 'web')
            ->orderByRaw("CASE name WHEN 'administrator' THEN 0 WHEN 'kasir' THEN 1 WHEN 'teknisi' THEN 2 ELSE 3 END")
            ->orderBy('name');

        if (! auth()->user()?->hasRole('administrator')) {
            $rolesQuery->where('name', '!=', 'administrator');
        }

        $roles = $rolesQuery->get(['id', 'name']);

        $summary = [
            'total_staff' => User::count(),
            'active_staff' => User::where('is_active', true)->count(),
            'inactive_staff' => User::where('is_active', false)->count(),
            'teknisi_count' => User::whereHas('roles', fn ($q) => $q->where('name', 'teknisi'))->count(),
            'pegawai_count' => User::whereHas('roles', fn ($q) => $q->whereIn('name', ['kasir', 'pegawai']))->count(),
            'admin_count' => User::whereHas('roles', fn ($q) => $q->where('name', 'administrator'))->count(),
        ];

        return Inertia::render('staff/index', [
            'pegawais' => $pegawais,
            'roles' => $roles,
            'summary' => $summary,
            'filters' => [
                'search' => $request->input('search', ''),
                'status' => $request->input('status', 'all'),
                'role' => $request->input('role', 'all'),
                'per_page' => $perPage,
            ],
        ]);
    }

    /**
     * Menyimpan data pegawai baru ke database.
     */
    public function store(Request $request): RedirectResponse
    {
        $normalizedPhone = $this->normalizePhone($request->input('phone_number'));
        $request->merge([
            'email' => strtolower(trim((string) $request->input('email'))),
            'phone_number' => $normalizedPhone,
        ]);

        // Deteksi ramah jika email / no HP ada di Arsip Data (Soft Deleted)
        if ($request->filled('email') && User::onlyTrashed()->where('email', $request->input('email'))->exists()) {
            return back()->withErrors([
                'email' => 'Email ini sudah terdaftar di Arsip Data (Tempat Sampah). Silakan pulihkan akun lama di menu Arsip Data.',
            ])->withInput();
        }

        if ($normalizedPhone && User::onlyTrashed()->where('phone_number', $normalizedPhone)->exists()) {
            return back()->withErrors([
                'phone_number' => 'Nomor WhatsApp ini sudah terdaftar di Arsip Data (Tempat Sampah). Silakan pulihkan akun lama terlebih dahulu.',
            ])->withInput();
        }

        $input = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'string', 'email', 'max:255', Rule::unique('users', 'email')],
            'phone_number' => ['nullable', 'string', 'min:9', 'max:20', Rule::unique('users', 'phone_number')],
            'role' => ['required', 'string', Rule::exists('roles', 'name')->where('guard_name', 'web')],
            'password' => ['nullable', 'string', 'min:6', 'max:100'],
        ], [
            'name.required' => 'Nama lengkap pegawai wajib diisi.',
            'email.required' => 'Alamat email wajib diisi.',
            'email.unique' => 'Email sudah digunakan oleh akun lain.',
            'phone_number.min' => 'Nomor WhatsApp minimal 9 digit.',
            'phone_number.unique' => 'Nomor WhatsApp sudah digunakan oleh akun lain.',
            'role.exists' => 'Role yang dipilih tidak ditemukan.',
            'password.min' => 'Password awal minimal 6 karakter.',
        ]);

        if ($input['role'] === 'administrator' && ! auth()->user()?->hasRole('administrator')) {
            return back()->withErrors([
                'role' => 'Hanya Administrator yang dapat menetapkan role Administrator.',
            ])->withInput();
        }

        $customPassword = ! empty($input['password']) ? $input['password'] : null;

        $user = User::create([
            'name' => trim($input['name']),
            'email' => $input['email'],
            'phone_number' => $input['phone_number'],
            'password' => Hash::make($customPassword ?? 'password'),
            'is_active' => true,
            'email_verified_at' => now(),
        ]);

        $user->assignRole($input['role']);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => $customPassword
                ? "Pegawai {$user->name} berhasil didaftarkan dengan password khusus."
                : "Pegawai {$user->name} berhasil didaftarkan. Password default: password",
        ]);

        return back();
    }

    /**
     * Memperbarui informasi pegawai yang sudah ada.
     */
    public function update(Request $request, User $pegawai): RedirectResponse
    {
        $normalizedPhone = $this->normalizePhone($request->input('phone_number'));
        $request->merge([
            'email' => strtolower(trim((string) $request->input('email'))),
            'phone_number' => $normalizedPhone,
        ]);

        if ($request->filled('email') && User::onlyTrashed()->where('email', $request->input('email'))->exists()) {
            return back()->withErrors([
                'email' => 'Email ini sudah dipakai oleh akun di Arsip Data (Tempat Sampah).',
            ])->withInput();
        }

        if ($normalizedPhone && User::onlyTrashed()->where('phone_number', $normalizedPhone)->exists()) {
            return back()->withErrors([
                'phone_number' => 'Nomor WhatsApp ini sudah dipakai oleh akun di Arsip Data (Tempat Sampah).',
            ])->withInput();
        }

        $input = $request->validate([
            'name' => ['required', 'string', 'max:255'],
            'email' => ['required', 'email', 'max:255', Rule::unique('users', 'email')->ignore($pegawai->id)],
            'phone_number' => ['nullable', 'string', 'min:9', 'max:20', Rule::unique('users', 'phone_number')->ignore($pegawai->id)],
            'role' => ['required', 'string', Rule::exists('roles', 'name')->where('guard_name', 'web')],
        ], [
            'name.required' => 'Nama lengkap pegawai wajib diisi.',
            'email.unique' => 'Email sudah digunakan oleh akun lain.',
            'phone_number.min' => 'Nomor WhatsApp minimal 9 digit.',
            'phone_number.unique' => 'Nomor WhatsApp sudah digunakan oleh akun lain.',
            'role.exists' => 'Role yang dipilih tidak ditemukan.',
        ]);

        // Proteksi eskalasi role: non-administrator tidak boleh memodifikasi akun administrator atau menaikkan ke administrator
        if (! auth()->user()?->hasRole('administrator') && ($pegawai->hasRole('administrator') || $input['role'] === 'administrator')) {
            return back()->withErrors([
                'role' => 'Hanya Administrator yang dapat mengelola atau menetapkan role Administrator.',
            ])->withInput();
        }

        // Proteksi: Administrator tidak boleh menurunkan role akunnya sendiri agar tidak terkunci keluar
        if ($pegawai->id === auth()->id() && $pegawai->hasRole('administrator') && $input['role'] !== 'administrator') {
            return back()->withErrors([
                'role' => 'Anda tidak dapat menurunkan role akun Anda sendiri dari Administrator.',
            ])->withInput();
        }

        $pegawai->update([
            'name' => trim($input['name']),
            'email' => $input['email'],
            'phone_number' => $input['phone_number'],
        ]);

        $pegawai->syncRoles($input['role']);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Data pegawai {$pegawai->name} berhasil diperbarui.",
        ]);

        return back();
    }

    /**
     * Menghapus pegawai (Soft Delete) sekaligus mencabut seluruh token sesi aktif.
     */
    public function destroy(User $pegawai): RedirectResponse
    {
        if ($pegawai->id === auth()->id()) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Aksi ditolak! Anda tidak dapat menghapus akun Anda sendiri.',
            ]);

            return back();
        }

        if ($pegawai->hasRole('administrator') && ! auth()->user()?->hasRole('administrator')) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Aksi ditolak! Hanya Administrator yang dapat menghapus akun Administrator.',
            ]);

            return back();
        }

        $pegawai->tokens()->delete();
        $this->invalidateUserWebSessions($pegawai->id);
        $pegawai->delete();

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Akun {$pegawai->name} berhasil dipindahkan ke Arsip Data.",
        ]);

        return back();
    }

    /**
     * Mengaktifkan atau menonaktifkan status akses pegawai (mencabut token saat dinonaktifkan).
     */
    public function toggleStatus(User $pegawai): RedirectResponse
    {
        if ($pegawai->id === auth()->id()) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Aksi ditolak! Anda tidak dapat menonaktifkan akun Anda sendiri.',
            ]);

            return back();
        }

        if ($pegawai->hasRole('administrator') && ! auth()->user()?->hasRole('administrator')) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Aksi ditolak! Hanya Administrator yang dapat mengubah status akun Administrator.',
            ]);

            return back();
        }

        $nextActive = ! $pegawai->is_active;
        $pegawai->update(['is_active' => $nextActive]);

        if (! $nextActive) {
            $pegawai->tokens()->delete();
            $this->invalidateUserWebSessions($pegawai->id);
        }

        $statusLabel = $nextActive ? 'diaktifkan' : 'dinonaktifkan';

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Akun {$pegawai->name} berhasil {$statusLabel}.",
        ]);

        return back();
    }

    /**
     * Mereset kata sandi pegawai kembali ke kata sandi default ('password').
     */
    public function resetPassword(User $pegawai): RedirectResponse
    {
        if ($pegawai->id === auth()->id()) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Untuk keamanan, ganti password akun Anda sendiri melalui menu Pengaturan → Keamanan.',
            ]);

            return back();
        }

        if ($pegawai->hasRole('administrator') && ! auth()->user()?->hasRole('administrator')) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Aksi ditolak! Hanya Administrator yang dapat mereset password akun Administrator.',
            ]);

            return back();
        }

        $pegawai->update([
            'password' => Hash::make('password'),
        ]);
        $pegawai->tokens()->delete();
        $this->invalidateUserWebSessions($pegawai->id);

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Password {$pegawai->name} berhasil di-reset menjadi: password",
        ]);

        return back();
    }

    protected function invalidateUserWebSessions(int $userId): void
    {
        if (config('session.driver') === 'database' && Schema::hasTable('sessions')) {
            DB::table('sessions')->where('user_id', $userId)->delete();
        }
    }
}
