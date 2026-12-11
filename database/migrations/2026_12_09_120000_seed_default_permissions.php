<?php

use App\Support\Permissions;
use Illuminate\Database\Migrations\Migration;

return new class extends Migration
{
    public function up(): void
    {
        Permissions::syncDefaultRolesAndPermissions();
    }

    public function down(): void
    {
        // Tidak menghapus permissions pada rollback agar kustomisasi role admin tidak hilang
    }
};
