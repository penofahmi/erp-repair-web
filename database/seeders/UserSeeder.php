<?php

namespace Database\Seeders;

use App\Models\User;
use Illuminate\Database\Seeder;
use Illuminate\Support\Facades\Hash;
use Spatie\Permission\Models\Role;

class UserSeeder extends Seeder
{
    public function run(): void
    {
        $administratorRole = Role::where('name', 'administrator')->first();
        $kasirRole = Role::where('name', 'kasir')->first();
        $teknisiRole = Role::where('name', 'teknisi')->first();

        $users = [
            [
                'email' => 'penofahmi@gmail.com',
                'name' => 'Peno',
                'phone_number' => '6281234567890',
                'is_active' => true,
                'role' => $administratorRole,
            ],
            [
                'email' => 'teknisi@anugerah.com',
                'name' => 'Putra Hermanto',
                'phone_number' => '6281234567891',
                'is_active' => true,
                'role' => $teknisiRole,
            ],
            [
                'email' => 'kasir@anugerah.com',
                'name' => 'Gita',
                'phone_number' => '6281234567892',
                'is_active' => true,
                'role' => $kasirRole,
            ],
            [
                'email' => 'kasir2@anugerah.com',
                'name' => 'Dewi',
                'phone_number' => '6281234567893',
                'is_active' => true,
                'role' => $kasirRole,
            ],
            [
                'email' => 'nonaktif@anugerah.com',
                'name' => 'Rizky',
                'phone_number' => '6281234567894',
                'is_active' => false,
                'role' => $kasirRole,
            ],
        ];

        foreach ($users as $item) {
            $user = User::firstOrCreate(
                ['email' => $item['email']],
                [
                    'name' => $item['name'],
                    'phone_number' => $item['phone_number'],
                    'password' => Hash::make('password'),
                    'is_active' => $item['is_active'],
                    'email_verified_at' => now(),
                ]
            );

            if ($item['role'] && ! $user->hasRole($item['role']->name)) {
                $user->assignRole($item['role']);
            }
        }
    }
}
