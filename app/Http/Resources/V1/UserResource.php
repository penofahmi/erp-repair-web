<?php

namespace App\Http\Resources\V1;

use App\Support\Permissions;
use Illuminate\Http\Request;
use Illuminate\Http\Resources\Json\JsonResource;

class UserResource extends JsonResource
{
    public function toArray(Request $request): array
    {
        $roles = $this->getRoleNames()->values()->all();
        $isSuperAdmin = $this->hasRole('administrator');
        $permissions = $isSuperAdmin
            ? Permissions::allNames()
            : $this->getAllPermissions()->pluck('name')->values()->all();

        return [
            'id' => $this->id,
            'name' => $this->name,
            'email' => $this->email,
            'phone_number' => $this->phone_number,
            'is_active' => (bool) $this->is_active,
            'roles' => $roles,
            'primary_role' => $roles[0] ?? null,
            'is_super_admin' => $isSuperAdmin,
            'permissions' => $permissions,
            'created_at' => $this->created_at?->toIso8601String(),
        ];
    }
}
