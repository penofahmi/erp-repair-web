<?php

namespace App\Support;

use App\Models\User;
use Illuminate\Support\Facades\Schema;
use Spatie\Permission\Models\Permission;
use Spatie\Permission\Models\Role;
use Spatie\Permission\PermissionRegistrar;

/**
 * Single Source of Truth untuk seluruh izin (permissions) per modul
 * serta pemetaan role bawaan utama (administrator) dan role starter seeder (kasir, teknisi).
 */
class Permissions
{
    public const SUPER_ADMIN_ROLE = 'administrator';

    /**
     * Hanya role Super Admin ('administrator') yang terkunci permanen agar sistem tidak pernah lockout.
     * Role starter lain seperti 'kasir' dan 'teknisi' bebas diubah nama, izin, maupun dihapus.
     */
    public const CORE_ROLES = [self::SUPER_ADMIN_ROLE];

    /**
     * Daftar izin terkelompok berdasarkan modul untuk tampilan UI & seeding.
     *
     * @return array<int, array{
     *     group: string,
     *     label: string,
     *     description: string,
     *     permissions: array<int, array{name: string, label: string, description: string}>
     * }>
     */
    public static function grouped(): array
    {
        return [
            [
                'group' => 'dashboard',
                'label' => 'Dashboard & AI Copilot',
                'description' => 'Ringkasan metrik harian, grafik arus kas, dan asisten AI internal.',
                'permissions' => [
                    [
                        'name' => 'dashboard.view',
                        'label' => 'Lihat Dashboard',
                        'description' => 'Mengakses halaman dashboard utama & radar perhatian operasional.',
                    ],
                    [
                        'name' => 'dashboard.view_finance',
                        'label' => 'Lihat Keuangan di Dashboard',
                        'description' => 'Melihat kartu KPI pemasukan/pengeluaran/laba dan grafik tren keuangan.',
                    ],
                    [
                        'name' => 'ai.business_insight',
                        'label' => 'AI Business Insight',
                        'description' => 'Membaca & memuat ulang ringkasan analisis bisnis harian berbasis AI.',
                    ],
                    [
                        'name' => 'ai.copilot',
                        'label' => 'AI Copilot Internal',
                        'description' => 'Menggunakan drawer chat AI Copilot di header untuk tanya data toko.',
                    ],
                ],
            ],
            [
                'group' => 'services',
                'label' => 'Layanan Servis & Kanban',
                'description' => 'Penerimaan unit, diagnosa, papan Kanban, sparepart servis, dan serah terima.',
                'permissions' => [
                    [
                        'name' => 'services.view',
                        'label' => 'Lihat Antrean & Kanban Servis',
                        'description' => 'Melihat daftar servis, detail nota, Kanban board, dan cetak nota PDF.',
                    ],
                    [
                        'name' => 'services.create',
                        'label' => 'Daftar Servis Baru',
                        'description' => 'Mendaftarkan tiket servis baru termasuk input Uang Muka (DP).',
                    ],
                    [
                        'name' => 'services.process',
                        'label' => 'Proses Servis & Sparepart',
                        'description' => 'Ubah progres status, pasang/copot sparepart servis, dan kirim penawaran WA.',
                    ],
                    [
                        'name' => 'services.edit_full',
                        'label' => 'Edit Penuh Data Nota',
                        'description' => 'Mengedit data pelanggan, perangkat, keluhan, dan tanggal masuk (backdate).',
                    ],
                    [
                        'name' => 'services.bypass_status',
                        'label' => 'Override Status & Rollback',
                        'description' => 'Meloncat bebas antar status servis serta rollback dari Sudah Diambil/Dikembalikan.',
                    ],
                    [
                        'name' => 'services.delete',
                        'label' => 'Hapus Nota Servis',
                        'description' => 'Menghapus nota servis (soft delete) sekaligus memulihkan stok sparepart.',
                    ],
                    [
                        'name' => 'services.export_import',
                        'label' => 'Export & Import Excel Servis',
                        'description' => 'Mengunduh data servis ke Excel dan mengimpor data servis massal.',
                    ],
                ],
            ],
            [
                'group' => 'warranties',
                'label' => 'Garansi & Refund',
                'description' => 'Pemantauan masa aktif garansi servis maupun penjualan laptop POS.',
                'permissions' => [
                    [
                        'name' => 'warranties.view',
                        'label' => 'Lihat Daftar Garansi',
                        'description' => 'Melihat daftar kartu garansi, masa berlaku, dan riwayat klaim.',
                    ],
                    [
                        'name' => 'warranties.claim',
                        'label' => 'Proses Klaim Garansi',
                        'description' => 'Menerbitkan tiket servis klaim garansi Rp 0 dari kartu garansi aktif.',
                    ],
                    [
                        'name' => 'warranties.manage',
                        'label' => 'Hanguskan (Void) / Aktifkan Garansi',
                        'description' => 'Mengubah status kartu garansi menjadi Void atau mengaktifkannya kembali.',
                    ],
                    [
                        'name' => 'warranties.refund',
                        'label' => 'Proses Refund Garansi',
                        'description' => 'Memproses pengembalian dana garansi penuh/parsial dan mencatat kas keluar.',
                    ],
                ],
            ],
            [
                'group' => 'sales',
                'label' => 'Penjualan & Kasir (POS)',
                'description' => 'Transaksi kasir retail, pembelian laptop bekas (trade-in), dan booking online.',
                'permissions' => [
                    [
                        'name' => 'sales.pos',
                        'label' => 'Kasir Retail (POS)',
                        'description' => 'Mengakses layar kasir POS, checkout transaksi, dan cetak struk belanja.',
                    ],
                    [
                        'name' => 'sales.trade_in',
                        'label' => 'Pembelian Bekas (Trade-In)',
                        'description' => 'Mencatat pembelian laptop bekas dan mempromosikannya ke katalog produk.',
                    ],
                    [
                        'name' => 'sales.online_booking',
                        'label' => 'Pesanan Daring (Online Booking)',
                        'description' => 'Mengonfirmasi, menyelesaikan pembayaran, atau membatalkan booking katalog.',
                    ],
                ],
            ],
            [
                'group' => 'inventory',
                'label' => 'Stok, Inventaris & Pengadaan',
                'description' => 'Katalog laptop/PC, stok sparepart, stock opname, HPP, dan restock supplier.',
                'permissions' => [
                    [
                        'name' => 'inventory.products.view',
                        'label' => 'Lihat Katalog Produk',
                        'description' => 'Melihat daftar produk laptop/PC beserta foto dan status ketersediaan.',
                    ],
                    [
                        'name' => 'inventory.products.manage',
                        'label' => 'Tambah & Edit Produk',
                        'description' => 'Menambahkan unit baru, mengedit spesifikasi, harga jual, dan galeri foto.',
                    ],
                    [
                        'name' => 'inventory.products.delete',
                        'label' => 'Hapus Produk',
                        'description' => 'Memindahkan produk laptop/PC ke Arsip Data (soft delete).',
                    ],
                    [
                        'name' => 'inventory.spareparts.view',
                        'label' => 'Lihat Data Sparepart',
                        'description' => 'Melihat katalog sparepart, harga jual, dan jumlah stok terkini.',
                    ],
                    [
                        'name' => 'inventory.spareparts.manage',
                        'label' => 'Tambah & Edit Sparepart',
                        'description' => 'Menambahkan atau memperbarui informasi katalog sparepart.',
                    ],
                    [
                        'name' => 'inventory.spareparts.delete',
                        'label' => 'Hapus Sparepart',
                        'description' => 'Memindahkan data sparepart ke Arsip Data (soft delete).',
                    ],
                    [
                        'name' => 'inventory.spareparts.adjust_stock',
                        'label' => 'Stock Opname Sparepart',
                        'description' => 'Menyesuaikan jumlah stok fisik (set/tambah/kurangi) beserta alasan audit.',
                    ],
                    [
                        'name' => 'inventory.view_cost_price',
                        'label' => 'Lihat & Edit Harga Modal (HPP)',
                        'description' => 'Melihat dan mengubah harga beli/modal (HPP) serta estimasi nilai aset.',
                    ],
                    [
                        'name' => 'inventory.procurement',
                        'label' => 'Pengadaan Barang (Restock)',
                        'description' => 'Mencatat belanja/restock sparepart dari supplier yang terhubung ke kas.',
                    ],
                ],
            ],
            [
                'group' => 'customers',
                'label' => 'Pelanggan (CRM)',
                'description' => 'Database pelanggan, riwayat 360° servis/POS, dan export kontak.',
                'permissions' => [
                    [
                        'name' => 'customers.view',
                        'label' => 'Lihat Data Pelanggan',
                        'description' => 'Melihat daftar pelanggan dan profil riwayat 360°.',
                    ],
                    [
                        'name' => 'customers.manage',
                        'label' => 'Tambah, Edit & Export Pelanggan',
                        'description' => 'Menambah, mengubah data kontak pelanggan, serta export CSV.',
                    ],
                    [
                        'name' => 'customers.delete',
                        'label' => 'Hapus Pelanggan',
                        'description' => 'Memindahkan data pelanggan ke Arsip Data (soft delete).',
                    ],
                ],
            ],
            [
                'group' => 'finance',
                'label' => 'Keuangan & Laporan',
                'description' => 'Buku kas harian, transaksi manual operasional, dan laporan laba rugi.',
                'permissions' => [
                    [
                        'name' => 'finance.cashflow.view',
                        'label' => 'Lihat Arus Kas & Export/PDF',
                        'description' => 'Melihat buku kas harian, cek laci tunai vs non-tunai, dan cetak laporan.',
                    ],
                    [
                        'name' => 'finance.cashflow.create',
                        'label' => 'Catat Transaksi Kas Manual',
                        'description' => 'Menambahkan pemasukan lain atau biaya operasional toko secara manual.',
                    ],
                    [
                        'name' => 'finance.cashflow.manage',
                        'label' => 'Edit & Hapus Transaksi Manual',
                        'description' => 'Mengubah atau menghapus catatan transaksi kas manual.',
                    ],
                    [
                        'name' => 'finance.profit_loss',
                        'label' => 'Laporan Laba Rugi Tahunan',
                        'description' => 'Melihat, mengekspor CSV, dan mencetak PDF Laporan Laba Rugi tahunan.',
                    ],
                ],
            ],
            [
                'group' => 'attendance',
                'label' => 'Absensi & Kehadiran SDM',
                'description' => 'Absensi harian pegawai (Fleksibel / Ketat), pengajuan izin/cuti, monitoring HR, dan kebijakan absensi.',
                'permissions' => [
                    [
                        'name' => 'attendance.self',
                        'label' => 'Absensi Mandiri & Ajukan Izin',
                        'description' => 'Melakukan clock-in/clock-out harian, melihat riwayat pribadi, dan mengajukan izin/sakit/cuti.',
                    ],
                    [
                        'name' => 'attendance.view_all',
                        'label' => 'Monitoring & Rekap Absensi Tim',
                        'description' => 'Melihat kehadiran seluruh pegawai, detail GPS/selfie, serta mengekspor rekap CSV.',
                    ],
                    [
                        'name' => 'attendance.manage',
                        'label' => 'Koreksi Absensi & Persetujuan Izin',
                        'description' => 'Menyetujui/menolak pengajuan izin/cuti serta menambahkan atau mengoreksi data kehadiran.',
                    ],
                    [
                        'name' => 'attendance.settings',
                        'label' => 'Pengaturan Kebijakan Absensi',
                        'description' => 'Mengatur mode Absensi Fleksibel vs Ketat, jam kerja, toleransi terlambat, GPS geofence, dan selfie.',
                    ],
                ],
            ],
            [
                'group' => 'communication',
                'label' => 'Komunikasi & WhatsApp',
                'description' => 'Live Chat WhatsApp Mini (human-in-the-loop) dan konfigurasi gateway Baileys.',
                'permissions' => [
                    [
                        'name' => 'chat.manage',
                        'label' => 'Live Chat WA & Bantu Balas AI',
                        'description' => 'Membaca pesan masuk WA, membalas manual, dan memakai draf balasan AI.',
                    ],
                    [
                        'name' => 'wa.config',
                        'label' => 'Integrasi WhatsApp Gateway',
                        'description' => 'Scan QR, lihat status koneksi Baileys, logout sesi, dan uji kirim pesan.',
                    ],
                ],
            ],
            [
                'group' => 'admin',
                'label' => 'Administrasi & Pengaturan Sistem',
                'description' => 'Manajemen pegawai, role & hak akses, arsip sampah, log AI, testimoni, toko, dan preferensi sistem.',
                'permissions' => [
                    [
                        'name' => 'staff.manage',
                        'label' => 'Kelola Pegawai',
                        'description' => 'Tambah, edit, nonaktifkan, hapus, dan reset password akun pegawai.',
                    ],
                    [
                        'name' => 'roles.manage',
                        'label' => 'Kelola Role & Hak Akses',
                        'description' => 'Tambah role, ubah nama & izin fitur setiap role, duplikat, dan hapus role tidak terpakai.',
                    ],
                    [
                        'name' => 'trash.manage',
                        'label' => 'Arsip Data (Recycle Bin)',
                        'description' => 'Melihat data terhapus, memulihkan (restore), atau menghapus permanen.',
                    ],
                    [
                        'name' => 'logs.view',
                        'label' => 'Log Sistem & Analitik AI',
                        'description' => 'Memantau log percakapan NLP/LLM dan mengekspor dataset analitik CSV.',
                    ],
                    [
                        'name' => 'testimonials.manage',
                        'label' => 'Moderasi Testimoni',
                        'description' => 'Menyetujui, menolak, atau menghapus ulasan pelanggan di landing page.',
                    ],
                    [
                        'name' => 'settings.store',
                        'label' => 'Pengaturan Toko & Landing Page',
                        'description' => 'Mengubah identitas toko, logo, slider hero, layanan, dan alamat maps.',
                    ],
                    [
                        'name' => 'settings.system',
                        'label' => 'Pengaturan Sistem & Regional',
                        'description' => 'Mengatur bahasa utama, tema warna, format mata uang, zona waktu, dan format tanggal/jam.',
                    ],
                ],
            ],
        ];
    }

    /**
     * Seluruh nama permission datar.
     *
     * @return array<int, string>
     */
    public static function allNames(): array
    {
        $names = [];
        foreach (self::grouped() as $group) {
            foreach ($group['permissions'] as $perm) {
                $names[] = $perm['name'];
            }
        }

        return $names;
    }

    /**
     * Deskripsi standar untuk role utama & starter seeder.
     *
     * @return array<string, string>
     */
    public static function defaultRoleDescriptions(): array
    {
        return [
            self::SUPER_ADMIN_ROLE => 'Akses penuh permanen ke seluruh modul ERP, keuangan, SDM, dan pengaturan sistem.',
            'kasir' => 'Operasional kasir POS, penerimaan servis, klaim garansi, pelanggan, arus kas harian, dan absensi mandiri.',
            'teknisi' => 'Penanganan diagnosa, papan Kanban servis, pemakaian sparepart, klaim garansi, dan absensi mandiri.',
        ];
    }

    /**
     * Pemetaan permission default untuk role utama (administrator) dan role starter seeder (kasir, teknisi).
     *
     * @return array<string, array<int, string>>
     */
    public static function defaultRolePermissions(): array
    {
        return [
            self::SUPER_ADMIN_ROLE => self::allNames(),
            'kasir' => [
                'dashboard.view',
                'dashboard.view_finance',
                'ai.business_insight',
                'ai.copilot',
                'services.view',
                'services.create',
                'services.process',
                'services.edit_full',
                'services.export_import',
                'warranties.view',
                'warranties.claim',
                'warranties.manage',
                'warranties.refund',
                'sales.pos',
                'sales.trade_in',
                'sales.online_booking',
                'inventory.products.view',
                'inventory.products.manage',
                'inventory.spareparts.view',
                'inventory.spareparts.manage',
                'inventory.procurement',
                'customers.view',
                'customers.manage',
                'finance.cashflow.view',
                'finance.cashflow.create',
                'attendance.self',
                'chat.manage',
            ],
            'teknisi' => [
                'dashboard.view',
                'ai.copilot',
                'services.view',
                'services.create',
                'services.process',
                'warranties.view',
                'warranties.claim',
                'inventory.products.view',
                'inventory.spareparts.view',
                'attendance.self',
                'chat.manage',
            ],
        ];
    }

    /**
     * Sinkronisasi idempoten katalog permission & pastikan role utama 'administrator' selalu ada.
     * Aman dipanggil dari halaman UI karena TIDAK pernah membuat ulang role starter yang sudah dihapus/diubah admin.
     */
    public static function syncPermissions(): void
    {
        app(PermissionRegistrar::class)->forgetCachedPermissions();

        foreach (self::allNames() as $permName) {
            Permission::firstOrCreate(['name' => $permName, 'guard_name' => 'web']);
        }

        $hasDescription = Schema::hasColumn('roles', 'description');
        $adminRole = Role::firstOrCreate(['name' => self::SUPER_ADMIN_ROLE, 'guard_name' => 'web']);

        if ($hasDescription && empty($adminRole->description)) {
            $adminRole->description = self::defaultRoleDescriptions()[self::SUPER_ADMIN_ROLE];
            $adminRole->save();
        }

        $adminRole->syncPermissions(self::allNames());

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /**
     * Seed role utama (administrator) dan 2 role starter tambahan (kasir & teknisi) beserta izin awalnya.
     * Dipanggil dari RoleSeeder dan migrasi inisialisasi. Role 'kasir' & 'teknisi' bebas diedit/dihapus oleh Admin.
     */
    public static function seedDefaultRoles(bool $resetDefaults = false): void
    {
        self::syncPermissions();

        $hasDescription = Schema::hasColumn('roles', 'description');
        $descriptions = self::defaultRoleDescriptions();

        foreach (self::defaultRolePermissions() as $roleName => $perms) {
            if ($roleName === self::SUPER_ADMIN_ROLE) {
                continue;
            }

            $role = Role::firstOrCreate(['name' => $roleName, 'guard_name' => 'web']);

            if ($hasDescription && empty($role->description) && isset($descriptions[$roleName])) {
                $role->description = $descriptions[$roleName];
                $role->save();
            }

            if ($resetDefaults || $role->permissions()->count() === 0) {
                $role->syncPermissions($perms);
            }
        }

        app(PermissionRegistrar::class)->forgetCachedPermissions();
    }

    /**
     * Alias kompatibilitas untuk migrasi lama.
     */
    public static function syncDefaultRolesAndPermissions(bool $resetDefaults = false): void
    {
        self::seedDefaultRoles($resetDefaults);
    }

    /**
     * Tentukan halaman tujuan default setelah login atau redirect guest-middleware
     * agar pengguna tanpa izin `dashboard.view` tidak mendarat di halaman 403.
     */
    public static function resolveHomeUrl(?User $user): string
    {
        if (! $user || ! $user->roles()->exists() || $user->can('dashboard.view')) {
            return (string) config('fortify.home', '/dashboard');
        }

        $fallbackMap = [
            'services.view' => '/services',
            'sales.pos' => '/sales/pos',
            'attendance.self' => '/attendance',
            'attendance.view_all' => '/attendance/monitor',
            'inventory.products.view' => '/inventory/products',
            'inventory.spareparts.view' => '/inventory/spareparts',
            'customers.view' => '/customers',
            'finance.cashflow.view' => '/finance/cashflow',
            'warranties.view' => '/garansi',
            'roles.manage' => '/roles',
            'staff.manage' => '/pegawai',
        ];

        foreach ($fallbackMap as $permission => $path) {
            if ($user->can($permission)) {
                return $path;
            }
        }

        return '/settings/profile';
    }
}
