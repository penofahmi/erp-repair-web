<?php

namespace App\Http\Controllers\Admin;

use App\Http\Controllers\Controller;
use App\Models\User;
use App\Support\ActivityLogger;
use App\Support\Permissions;
use Illuminate\Http\RedirectResponse;
use Illuminate\Http\Request;
use Illuminate\Support\Facades\DB;
use Illuminate\Support\Str;
use Illuminate\Validation\Rule;
use Inertia\Inertia;
use Inertia\Response;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

class RoleController extends Controller
{
    /**
     * Daftar izin yang boleh diberikan oleh user yang sedang login.
     * Administrator boleh memberikan semua izin; non-admin dengan `roles.manage` hanya boleh memberikan izin yang dimilikinya sendiri.
     *
     * @return array<int, string>
     */
    protected function grantablePermissionsFor(?User $user): array
    {
        $all = Permissions::allNames();
        if (! $user || $user->hasRole(Permissions::SUPER_ADMIN_ROLE)) {
            return $all;
        }

        $owned = $user->getAllPermissions()->pluck('name')->all();

        return array_values(array_intersect($all, $owned));
    }

    /**
     * Apakah user saat ini berhak mengubah/menghapus role target (mencegah non-admin mengutak-atik role berizin lebih tinggi).
     */
    protected function canActorManageTargetRole(?User $actor, Role $targetRole): bool
    {
        if (! $actor || $actor->hasRole(Permissions::SUPER_ADMIN_ROLE)) {
            return true;
        }

        $grantable = $this->grantablePermissionsFor($actor);
        $targetPerms = $targetRole->permissions()->pluck('name')->all();

        return count(array_diff($targetPerms, $grantable)) === 0;
    }

    /**
     * Halaman Daftar Role & Hak Akses per Modul.
     */
    public function index(Request $request): Response
    {
        Permissions::syncPermissions();

        $allPermissionNames = Permissions::allNames();
        $actor = $request->user();
        $grantable = $this->grantablePermissionsFor($actor);
        $isActorSuperAdmin = (bool) $actor?->hasRole(Permissions::SUPER_ADMIN_ROLE);

        $roleModelTable = config('permission.table_names.model_has_roles', 'model_has_roles');
        $activeCounts = DB::table($roleModelTable)
            ->join('users', 'users.id', '=', "{$roleModelTable}.model_id")
            ->where("{$roleModelTable}.model_type", User::class)
            ->whereNull('users.deleted_at')
            ->select("{$roleModelTable}.role_id", DB::raw('COUNT(*) as total'))
            ->groupBy("{$roleModelTable}.role_id")
            ->pluck('total', 'role_id');

        $trashedCounts = DB::table($roleModelTable)
            ->join('users', 'users.id', '=', "{$roleModelTable}.model_id")
            ->where("{$roleModelTable}.model_type", User::class)
            ->whereNotNull('users.deleted_at')
            ->select("{$roleModelTable}.role_id", DB::raw('COUNT(*) as total'))
            ->groupBy("{$roleModelTable}.role_id")
            ->pluck('total', 'role_id');

        $roles = Role::with('permissions:id,name')
            ->where('guard_name', 'web')
            ->orderByRaw("CASE name WHEN 'administrator' THEN 0 WHEN 'kasir' THEN 1 WHEN 'teknisi' THEN 2 ELSE 3 END")
            ->orderBy('name')
            ->get()
            ->map(function (Role $role) use ($allPermissionNames, $activeCounts, $trashedCounts, $isActorSuperAdmin, $grantable) {
                $isSuperAdmin = $role->name === Permissions::SUPER_ADMIN_ROLE;
                $assignedPermissions = $isSuperAdmin
                    ? $allPermissionNames
                    : $role->permissions->pluck('name')->values()->all();
                $canManageTarget = ! $isSuperAdmin && ($isActorSuperAdmin || count(array_diff($assignedPermissions, $grantable)) === 0);
                $activeUsers = (int) ($activeCounts[$role->id] ?? 0);
                $trashedUsers = (int) ($trashedCounts[$role->id] ?? 0);

                return [
                    'id' => $role->id,
                    'name' => $role->name,
                    'description' => $role->description,
                    'is_core' => $isSuperAdmin,
                    'is_super_admin' => $isSuperAdmin,
                    'can_edit' => $canManageTarget,
                    'can_delete' => $canManageTarget && ($activeUsers + $trashedUsers) === 0,
                    'users_count' => $activeUsers,
                    'trashed_users_count' => $trashedUsers,
                    'permissions' => $assignedPermissions,
                    'permissions_count' => count($assignedPermissions),
                ];
            })
            ->values();

        return Inertia::render('roles/index', [
            'roles' => $roles,
            'permissionGroups' => Permissions::grouped(),
            'totalPermissions' => count($allPermissionNames),
            'summary' => [
                'total_roles' => $roles->count(),
                'protected_roles' => $roles->where('is_super_admin', true)->count(),
                'editable_roles' => $roles->where('is_super_admin', false)->count(),
                'total_permissions' => count($allPermissionNames),
            ],
        ]);
    }

    /**
     * Halaman Penuh: Tambah Role Baru (bisa duplikasi dari role lain via ?clone={id}).
     */
    public function create(Request $request): Response
    {
        Permissions::syncPermissions();

        $allPermissionNames = Permissions::allNames();
        $grantable = $this->grantablePermissionsFor($request->user());
        $clonedFrom = null;
        $initialPermissions = array_values(array_intersect(['dashboard.view', 'attendance.self'], $grantable));
        $initialDescription = '';

        if ($request->filled('clone')) {
            $sourceRole = Role::with('permissions:id,name')
                ->where('guard_name', 'web')
                ->find((int) $request->input('clone'));

            if ($sourceRole) {
                $clonedFrom = $sourceRole->name;
                $sourcePerms = $sourceRole->name === Permissions::SUPER_ADMIN_ROLE
                    ? $allPermissionNames
                    : $sourceRole->permissions->pluck('name')->values()->all();
                $initialPermissions = array_values(array_intersect($sourcePerms, $grantable));
                $initialDescription = (string) ($sourceRole->description ?? '');
            }
        }

        return Inertia::render('roles/form', [
            'mode' => 'create',
            'role' => null,
            'clonedFrom' => $clonedFrom,
            'initialPermissions' => $initialPermissions,
            'initialDescription' => $initialDescription,
            'permissionGroups' => Permissions::grouped(),
            'grantablePermissions' => $grantable,
            'totalPermissions' => count($allPermissionNames),
            'defaultPresets' => [
                'kasir' => array_values(array_intersect(Permissions::defaultRolePermissions()['kasir'], $grantable)),
                'teknisi' => array_values(array_intersect(Permissions::defaultRolePermissions()['teknisi'], $grantable)),
            ],
        ]);
    }

    /**
     * Halaman Penuh: Edit Nama, Deskripsi & Matriks Hak Akses Role.
     */
    public function edit(Request $request, Role $role): Response|RedirectResponse
    {
        abort_if($role->guard_name !== 'web', 404);
        Permissions::syncPermissions();

        if ($role->name === Permissions::SUPER_ADMIN_ROLE) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Role Administrator selalu memiliki akses penuh permanen agar sistem tidak pernah terkunci.',
            ]);

            return redirect()->route('roles.index');
        }

        if (! $this->canActorManageTargetRole($request->user(), $role)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Anda tidak dapat mengubah role yang memiliki hak akses lebih tinggi dari akun Anda.',
            ]);

            return redirect()->route('roles.index');
        }

        $role->load('permissions:id,name');
        $allPermissionNames = Permissions::allNames();
        $grantable = $this->grantablePermissionsFor($request->user());

        return Inertia::render('roles/form', [
            'mode' => 'edit',
            'role' => [
                'id' => $role->id,
                'name' => $role->name,
                'description' => $role->description ?? '',
                'users_count' => User::role($role->name)->count(),
                'trashed_users_count' => User::onlyTrashed()->role($role->name)->count(),
                'permissions' => $role->permissions->pluck('name')->values()->all(),
            ],
            'clonedFrom' => null,
            'initialPermissions' => $role->permissions->pluck('name')->values()->all(),
            'initialDescription' => (string) ($role->description ?? ''),
            'permissionGroups' => Permissions::grouped(),
            'grantablePermissions' => $grantable,
            'totalPermissions' => count($allPermissionNames),
            'defaultPresets' => [
                'kasir' => array_values(array_intersect(Permissions::defaultRolePermissions()['kasir'], $grantable)),
                'teknisi' => array_values(array_intersect(Permissions::defaultRolePermissions()['teknisi'], $grantable)),
            ],
        ]);
    }

    /**
     * Simpan Role baru beserta deskripsi dan daftar izin fiturnya.
     */
    public function store(Request $request): RedirectResponse
    {
        $normalizedName = $this->normalizeRoleName((string) $request->input('name', ''));
        $request->merge(['name' => $normalizedName]);

        $validPermissions = Permissions::allNames();
        $grantable = $this->grantablePermissionsFor($request->user());

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:2',
                'max:50',
                'regex:/^[a-z0-9_]+$/',
                Rule::notIn([Permissions::SUPER_ADMIN_ROLE]),
                Rule::unique('roles', 'name')->where('guard_name', 'web'),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['string', Rule::in($validPermissions)],
        ], [
            'name.required' => 'Nama role wajib diisi.',
            'name.regex' => 'Nama role hanya boleh berisi huruf, angka, spasi, atau garis bawah.',
            'name.not_in' => 'Nama role "administrator" dicadangkan khusus untuk Super Admin.',
            'name.unique' => 'Nama role ini sudah digunakan.',
        ]);

        $requestedPermissions = array_values(array_unique($validated['permissions'] ?? []));
        $disallowed = array_values(array_diff($requestedPermissions, $grantable));
        if (count($disallowed) > 0) {
            return back()->withErrors([
                'permissions' => 'Anda tidak dapat memberikan hak akses yang tidak dimiliki akun Anda: '.implode(', ', array_slice($disallowed, 0, 5)),
            ])->withInput();
        }

        Permissions::syncPermissions();

        $role = Role::create([
            'name' => $validated['name'],
            'guard_name' => 'web',
        ]);

        if (isset($validated['description']) && trim($validated['description']) !== '') {
            $role->description = trim($validated['description']);
            $role->save();
        }

        $role->syncPermissions($requestedPermissions);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        ActivityLogger::record(
            'role',
            'create',
            "Membuat role '{$role->name}' dengan ".count($requestedPermissions).' izin',
            $role,
            ['role' => $role->name, 'permissions_count' => count($requestedPermissions)],
            'info',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Role '{$role->name}' berhasil dibuat dengan ".count($requestedPermissions).' hak akses.',
        ]);

        return redirect()->route('roles.index');
    }

    /**
     * Perbarui nama, deskripsi, dan daftar hak akses fitur untuk Role (kecuali Administrator).
     */
    public function update(Request $request, Role $role): RedirectResponse
    {
        abort_if($role->guard_name !== 'web', 404);

        if ($role->name === Permissions::SUPER_ADMIN_ROLE) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Role Administrator selalu memiliki akses penuh permanen agar sistem tidak pernah terkunci.',
            ]);

            return redirect()->route('roles.index');
        }

        $actor = $request->user();
        if (! $this->canActorManageTargetRole($actor, $role)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Anda tidak dapat mengubah role yang memiliki hak akses lebih tinggi dari akun Anda.',
            ]);

            return redirect()->route('roles.index');
        }

        $normalizedName = $this->normalizeRoleName((string) $request->input('name', $role->name));
        $request->merge(['name' => $normalizedName]);

        $validPermissions = Permissions::allNames();
        $grantable = $this->grantablePermissionsFor($actor);

        $validated = $request->validate([
            'name' => [
                'required',
                'string',
                'min:2',
                'max:50',
                'regex:/^[a-z0-9_]+$/',
                Rule::notIn([Permissions::SUPER_ADMIN_ROLE]),
                Rule::unique('roles', 'name')->where('guard_name', 'web')->ignore($role->id),
            ],
            'description' => ['nullable', 'string', 'max:255'],
            'permissions' => ['nullable', 'array'],
            'permissions.*' => ['string', Rule::in($validPermissions)],
        ], [
            'name.required' => 'Nama role wajib diisi.',
            'name.regex' => 'Nama role hanya boleh berisi huruf, angka, spasi, atau garis bawah.',
            'name.not_in' => 'Nama role "administrator" dicadangkan khusus untuk Super Admin.',
            'name.unique' => 'Nama role ini sudah digunakan.',
        ]);

        $requestedPermissions = array_values(array_unique($validated['permissions'] ?? []));
        $disallowed = array_values(array_diff($requestedPermissions, $grantable));
        if (count($disallowed) > 0) {
            return back()->withErrors([
                'permissions' => 'Anda tidak dapat memberikan hak akses yang tidak dimiliki akun Anda: '.implode(', ', array_slice($disallowed, 0, 5)),
            ])->withInput();
        }

        // Cegah non-admin mencabut izin `roles.manage` dari role-nya sendiri (anti self-lockout)
        if (
            $actor
            && ! $actor->hasRole(Permissions::SUPER_ADMIN_ROLE)
            && $actor->hasRole($role->name)
            && ! in_array('roles.manage', $requestedPermissions, true)
        ) {
            return back()->withErrors([
                'permissions' => 'Anda tidak dapat mencabut izin Kelola Role (roles.manage) dari role yang sedang Anda gunakan sendiri.',
            ])->withInput();
        }

        Permissions::syncPermissions();

        $role->name = $validated['name'];
        if (array_key_exists('description', $validated)) {
            $desc = trim((string) $validated['description']);
            $role->description = $desc !== '' ? $desc : null;
        }
        $role->save();

        $role->syncPermissions($requestedPermissions);
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        ActivityLogger::record(
            'role',
            'update',
            "Memperbarui role '{$role->name}' dengan ".count($requestedPermissions).' izin',
            $role,
            ['role' => $role->name, 'permissions_count' => count($requestedPermissions)],
            'warning',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Role '{$role->name}' berhasil diperbarui (".count($requestedPermissions).' fitur aktif).',
        ]);

        return redirect()->route('roles.index');
    }

    /**
     * Hapus Role (hanya Administrator dan role yang masih dipakai pegawai yang tidak dapat dihapus).
     */
    public function destroy(Request $request, Role $role): RedirectResponse
    {
        abort_if($role->guard_name !== 'web', 404);

        if ($role->name === Permissions::SUPER_ADMIN_ROLE) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Role bawaan utama Administrator tidak dapat dihapus agar sistem selalu memiliki akses pemulihan.',
            ]);

            return back();
        }

        if (! $this->canActorManageTargetRole($request->user(), $role)) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => 'Anda tidak dapat menghapus role yang memiliki hak akses lebih tinggi dari akun Anda.',
            ]);

            return back();
        }

        $assignedUsers = User::withTrashed()->role($role->name)->count();
        if ($assignedUsers > 0) {
            Inertia::flash('toast', [
                'type' => 'error',
                'message' => "Role '{$role->name}' masih digunakan oleh {$assignedUsers} pegawai (termasuk arsip). Pindahkan pegawai ke role lain terlebih dahulu.",
            ]);

            return back();
        }

        $roleName = $role->name;
        $role->delete();
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        ActivityLogger::record(
            'role',
            'delete',
            "Menghapus role '{$roleName}'",
            null,
            ['role' => $roleName],
            'danger',
        );

        Inertia::flash('toast', [
            'type' => 'success',
            'message' => "Role '{$roleName}' berhasil dihapus.",
        ]);

        return back();
    }

    protected function normalizeRoleName(string $rawName): string
    {
        return Str::of(trim($rawName))
            ->lower()
            ->replaceMatches('/[^a-z0-9_\-\s]+/', '')
            ->replaceMatches('/[\s\-]+/', '_')
            ->trim('_')
            ->toString();
    }
}
