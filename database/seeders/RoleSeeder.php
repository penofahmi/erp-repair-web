<?php

namespace Database\Seeders;

use App\Support\Permissions;
use Illuminate\Database\Seeder;

class RoleSeeder extends Seeder
{
    /**
     * Seed role bawaan utama (administrator) serta 2 role starter (kasir & teknisi)
     * yang dapat diubah nama, hak akses, maupun dihapus oleh Administrator.
     */
    public function run(): void
    {
        Permissions::seedDefaultRoles();
    }
}
