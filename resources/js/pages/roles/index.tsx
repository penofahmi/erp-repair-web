import { Head, Link, router } from '@inertiajs/react';
import {
    Copy,
    KeyRound,
    Lock,
    Pencil,
    Plus,
    Search,
    Shield,
    ShieldCheck,
    Sparkles,
    Trash2,
    Users,
} from 'lucide-react';
import { useMemo, useState } from 'react';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import { formatRoleLabel } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';

interface PermissionItem {
    name: string;
    label: string;
    description: string;
}

interface PermissionGroup {
    group: string;
    label: string;
    description: string;
    permissions: PermissionItem[];
}

interface RoleItem {
    id: number;
    name: string;
    description?: string | null;
    is_core: boolean;
    is_super_admin: boolean;
    can_edit: boolean;
    can_delete: boolean;
    users_count: number;
    trashed_users_count?: number;
    permissions: string[];
    permissions_count: number;
}

interface RolesPageProps {
    roles: RoleItem[];
    permissionGroups: PermissionGroup[];
    totalPermissions: number;
    summary: {
        total_roles: number;
        protected_roles: number;
        editable_roles: number;
        total_permissions: number;
    };
}

export default function RolesIndex({
    roles,
    permissionGroups,
    totalPermissions,
    summary,
}: RolesPageProps) {
    const [roleToDelete, setRoleToDelete] = useState<RoleItem | null>(null);
    const [deleting, setDeleting] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');

    const filteredRoles = useMemo(() => {
        const q = searchQuery.trim().toLowerCase();
        if (!q) {
            return roles;
        }

        return roles.filter(
            (role) =>
                role.name.toLowerCase().includes(q) ||
                formatRoleLabel(role.name).toLowerCase().includes(q) ||
                (role.description ?? '').toLowerCase().includes(q),
        );
    }, [roles, searchQuery]);

    const confirmDelete = () => {
        if (!roleToDelete || deleting) {
            return;
        }

        setDeleting(true);
        router.delete(`/roles/${roleToDelete.id}`, {
            preserveScroll: true,
            onFinish: () => {
                setDeleting(false);
                setRoleToDelete(null);
            },
        });
    };

    return (
        <>
            <Head title="Role & Hak Akses" />

            <div className="flex flex-1 flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Role & Hak Akses"
                        description="Kelola peran pengguna secara fleksibel. Hanya Administrator yang terkunci permanen; role lain termasuk Kasir & Teknisi bebas diubah nama, izin, atau dihapus."
                    />
                    <Button asChild className="w-full shrink-0 sm:w-auto">
                        <Link href="/roles/create">
                            <Plus className="mr-2 h-4 w-4" />
                            Tambah Role Baru
                        </Link>
                    </Button>
                </div>

                {/* KPI Summary */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                Total Role
                            </CardTitle>
                            <Shield className="h-4 w-4 text-primary" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.total_roles}</div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Peran aktif tersedia di sistem
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                Super Admin Terkunci
                            </CardTitle>
                            <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.protected_roles}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Administrator (anti-lockout)
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                Role Fleksibel
                            </CardTitle>
                            <Sparkles className="h-4 w-4 text-amber-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.editable_roles}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Bebas ubah nama, izin &amp; hapus
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                Total Hak Akses
                            </CardTitle>
                            <KeyRound className="h-4 w-4 text-indigo-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.total_permissions}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Izin granular di {permissionGroups.length} modul ERP
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Pencarian Role */}
                <div className="flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
                    <div className="relative w-full sm:max-w-sm">
                        <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                        <Input
                            value={searchQuery}
                            onChange={(e) => setSearchQuery(e.target.value)}
                            placeholder="Cari nama role atau deskripsi..."
                            className="pl-9"
                        />
                    </div>
                    <p className="text-xs text-muted-foreground">
                        Menampilkan <strong className="text-foreground">{filteredRoles.length}</strong>{' '}
                        dari {roles.length} role
                    </p>
                </div>

                {/* Daftar Role Cards */}
                <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">
                    {filteredRoles.map((role) => {
                        const pct =
                            totalPermissions > 0
                                ? Math.round((role.permissions_count / totalPermissions) * 100)
                                : 0;

                        const activeModuleLabels = permissionGroups
                            .filter((g) =>
                                g.permissions.some((p) => role.permissions.includes(p.name)),
                            )
                            .map((g) => g.label);

                        return (
                            <Card
                                key={role.id}
                                className="flex flex-col justify-between transition-colors hover:border-primary/40"
                            >
                                <CardHeader className="pb-3">
                                    <div className="flex items-start justify-between gap-2">
                                        <div className="min-w-0">
                                            <div className="flex flex-wrap items-center gap-2">
                                                <CardTitle className="truncate text-base font-bold">
                                                    {formatRoleLabel(role.name)}
                                                </CardTitle>
                                                {role.is_super_admin ? (
                                                    <Badge className="bg-indigo-600 text-white hover:bg-indigo-600">
                                                        Super Admin
                                                    </Badge>
                                                ) : (
                                                    <Badge
                                                        variant="outline"
                                                        className="border-emerald-300 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                    >
                                                        Fleksibel
                                                    </Badge>
                                                )}
                                            </div>
                                            <CardDescription className="mt-1 font-mono text-xs">
                                                slug: {role.name}
                                            </CardDescription>
                                        </div>

                                        <div
                                            className="flex shrink-0 items-center gap-1 rounded-full bg-muted px-2.5 py-1 text-xs font-medium text-muted-foreground"
                                            title={
                                                (role.trashed_users_count ?? 0) > 0
                                                    ? `${role.users_count} pegawai aktif, ${role.trashed_users_count} di Arsip Data`
                                                    : `${role.users_count} pegawai aktif`
                                            }
                                        >
                                            <Users className="h-3.5 w-3.5" />
                                            <span>
                                                {role.users_count}
                                                {(role.trashed_users_count ?? 0) > 0
                                                    ? ` (+${role.trashed_users_count} arsip)`
                                                    : ''}
                                            </span>
                                        </div>
                                    </div>

                                    {role.description && (
                                        <p className="mt-2 line-clamp-2 text-xs leading-relaxed text-muted-foreground">
                                            {role.description}
                                        </p>
                                    )}
                                </CardHeader>

                                <CardContent className="flex flex-1 flex-col justify-between gap-4">
                                    <div className="space-y-3">
                                        {/* Progress bar hak akses */}
                                        <div>
                                            <div className="mb-1.5 flex items-center justify-between text-xs">
                                                <span className="text-muted-foreground">
                                                    Cakupan Hak Akses
                                                </span>
                                                <span className="font-mono font-semibold text-foreground">
                                                    {role.permissions_count} / {totalPermissions} ({pct}%)
                                                </span>
                                            </div>
                                            <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                                <div
                                                    className={cn(
                                                        'h-full rounded-full transition-all',
                                                        role.is_super_admin
                                                            ? 'bg-indigo-600 dark:bg-indigo-400'
                                                            : 'bg-primary',
                                                    )}
                                                    style={{ width: `${pct}%` }}
                                                />
                                            </div>
                                        </div>

                                        {/* Modul aktif */}
                                        <div>
                                            <p className="mb-1.5 text-xs font-medium text-muted-foreground">
                                                Modul yang Dapat Diakses:
                                            </p>
                                            {activeModuleLabels.length > 0 ? (
                                                <div className="flex flex-wrap gap-1.5">
                                                    {activeModuleLabels.slice(0, 5).map((label) => (
                                                        <Badge
                                                            key={label}
                                                            variant="outline"
                                                            className="text-[11px] font-normal"
                                                        >
                                                            {label}
                                                        </Badge>
                                                    ))}
                                                    {activeModuleLabels.length > 5 && (
                                                        <Badge
                                                            variant="secondary"
                                                            className="text-[11px] font-normal"
                                                        >
                                                            +{activeModuleLabels.length - 5} modul lain
                                                        </Badge>
                                                    )}
                                                </div>
                                            ) : (
                                                <p className="text-xs italic text-muted-foreground">
                                                    Belum ada fitur yang diizinkan.
                                                </p>
                                            )}
                                        </div>
                                    </div>

                                    {/* Aksi */}
                                    <div className="flex flex-wrap items-center gap-2 border-t pt-3">
                                        {role.is_super_admin ? (
                                            <>
                                                <div className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                                                    <Lock className="h-3.5 w-3.5" />
                                                    <span>Akses Penuh Permanen</span>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    asChild
                                                    title="Duplikat hak akses ke role baru"
                                                >
                                                    <Link href={`/roles/create?clone=${role.id}`}>
                                                        <Copy className="h-3.5 w-3.5" />
                                                    </Link>
                                                </Button>
                                            </>
                                        ) : !role.can_edit ? (
                                            <>
                                                <div className="flex flex-1 items-center justify-center gap-1.5 rounded-md bg-muted/60 px-3 py-2 text-xs text-muted-foreground">
                                                    <Lock className="h-3.5 w-3.5" />
                                                    <span>Hak Akses Lebih Tinggi</span>
                                                </div>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    asChild
                                                    title="Duplikat izin yang Anda miliki ke role baru"
                                                >
                                                    <Link href={`/roles/create?clone=${role.id}`}>
                                                        <Copy className="h-3.5 w-3.5" />
                                                    </Link>
                                                </Button>
                                            </>
                                        ) : (
                                            <>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    className="flex-1"
                                                    asChild
                                                >
                                                    <Link href={`/roles/${role.id}/edit`}>
                                                        <Pencil className="mr-1.5 h-3.5 w-3.5" />
                                                        Edit &amp; Hak Akses
                                                    </Link>
                                                </Button>
                                                <Button
                                                    variant="outline"
                                                    size="sm"
                                                    asChild
                                                    title="Duplikat ke role baru"
                                                >
                                                    <Link href={`/roles/create?clone=${role.id}`}>
                                                        <Copy className="h-3.5 w-3.5" />
                                                    </Link>
                                                </Button>
                                                <Button
                                                    type="button"
                                                    variant="outline"
                                                    size="sm"
                                                    disabled={!role.can_delete}
                                                    className="text-destructive hover:bg-destructive/10 hover:text-destructive disabled:opacity-40"
                                                    onClick={() => setRoleToDelete(role)}
                                                    title={
                                                        role.can_delete
                                                            ? 'Hapus role'
                                                            : `Role masih digunakan oleh ${role.users_count + (role.trashed_users_count ?? 0)} pegawai${(role.trashed_users_count ?? 0) > 0 ? ' (termasuk arsip)' : ''}`
                                                    }
                                                >
                                                    <Trash2 className="h-3.5 w-3.5" />
                                                </Button>
                                            </>
                                        )}
                                    </div>
                                </CardContent>
                            </Card>
                        );
                    })}
                </div>

                {filteredRoles.length === 0 && (
                    <Card className="border-dashed">
                        <CardContent className="py-12 text-center text-sm text-muted-foreground">
                            Tidak ada role yang cocok dengan pencarian &ldquo;{searchQuery}&rdquo;.
                        </CardContent>
                    </Card>
                )}
            </div>

            {/* Konfirmasi Hapus Role */}
            <AlertDialog
                open={Boolean(roleToDelete)}
                onOpenChange={(open) => !open && setRoleToDelete(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Role?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Anda yakin ingin menghapus role{' '}
                            <strong className="text-foreground">
                                {formatRoleLabel(roleToDelete?.name)}
                            </strong>
                            ? Aksi ini hanya dapat dilakukan jika belum ada pegawai yang memakai
                            role ini.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel disabled={deleting}>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            disabled={deleting}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            {deleting ? 'Menghapus...' : 'Hapus Role'}
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

RolesIndex.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Role & Hak Akses', href: '/roles' }]}>{page}</AppLayout>
);
