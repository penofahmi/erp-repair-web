import { Head, Link, useForm } from '@inertiajs/react';
import {
    Check,
    CheckSquare,
    FilterX,
    Save,
    Search,
    Shield,
    Sparkles,
    Users,
    X,
} from 'lucide-react';
import { useEffect, useMemo, useState } from 'react';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatRoleLabel } from '@/hooks/use-permission';
import { cn } from '@/lib/utils';
import { index as rolesIndex, store as storeRole, update as updateRole } from '@/routes/roles';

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

interface RoleFormData {
    id: number;
    name: string;
    description: string;
    users_count: number;
    trashed_users_count?: number;
    permissions: string[];
}

interface RoleFormPageProps {
    mode: 'create' | 'edit';
    role: RoleFormData | null;
    clonedFrom: string | null;
    initialPermissions: string[];
    initialDescription: string;
    permissionGroups: PermissionGroup[];
    grantablePermissions?: string[];
    totalPermissions: number;
    defaultPresets: {
        kasir: string[];
        teknisi: string[];
    };
}

type StatusFilter = 'all' | 'active' | 'inactive';

/**
 * Dependensi izin anak -> izin induk (view).
 * Mengaktifkan aksi otomatis mengaktifkan izin lihat modulnya;
 * menonaktifkan izin lihat otomatis menonaktifkan aksi turunannya.
 */
const PERMISSION_PARENT_MAP: Record<string, string> = {
    'dashboard.view_finance': 'dashboard.view',
    'services.create': 'services.view',
    'services.process': 'services.view',
    'services.edit_full': 'services.view',
    'services.bypass_status': 'services.view',
    'services.delete': 'services.view',
    'services.export_import': 'services.view',
    'warranties.claim': 'warranties.view',
    'warranties.manage': 'warranties.view',
    'warranties.refund': 'warranties.view',
    'inventory.products.manage': 'inventory.products.view',
    'inventory.products.delete': 'inventory.products.view',
    'inventory.spareparts.manage': 'inventory.spareparts.view',
    'inventory.spareparts.delete': 'inventory.spareparts.view',
    'inventory.spareparts.adjust_stock': 'inventory.spareparts.view',
    'customers.manage': 'customers.view',
    'customers.delete': 'customers.view',
    'finance.cashflow.create': 'finance.cashflow.view',
    'finance.cashflow.manage': 'finance.cashflow.view',
    'attendance.manage': 'attendance.view_all',
};

export default function RoleFormPage({
    mode,
    role,
    clonedFrom,
    initialPermissions,
    initialDescription,
    permissionGroups,
    grantablePermissions,
    totalPermissions,
    defaultPresets,
}: RoleFormPageProps) {
    const isEdit = mode === 'edit' && role !== null;
    const [permSearch, setPermSearch] = useState('');
    const [activeGroup, setActiveGroup] = useState<string>('all');
    const [statusFilter, setStatusFilter] = useState<StatusFilter>('all');

    const allPermissionNames = useMemo(
        () => permissionGroups.flatMap((g) => g.permissions.map((p) => p.name)),
        [permissionGroups],
    );

    const grantableSet = useMemo(
        () => new Set(grantablePermissions ?? allPermissionNames),
        [grantablePermissions, allPermissionNames],
    );

    const grantableList = useMemo(
        () => allPermissionNames.filter((name) => grantableSet.has(name)),
        [allPermissionNames, grantableSet],
    );

    const buildDefaultName = () => {
        if (isEdit && role) {
            return role.name;
        }
        if (clonedFrom) {
            return `${clonedFrom.slice(0, 45)}_copy`;
        }

        return '';
    };

    const { data, setData, post, put, processing, errors, clearErrors } = useForm<{
        name: string;
        description: string;
        permissions: string[];
    }>({
        name: buildDefaultName(),
        description: isEdit ? role.description : initialDescription,
        permissions: [...initialPermissions],
    });

    useEffect(() => {
        setData({
            name: buildDefaultName(),
            description: isEdit && role ? role.description : initialDescription,
            permissions: [...initialPermissions],
        });
        clearErrors();
        setPermSearch('');
        setActiveGroup('all');
        setStatusFilter('all');
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [mode, role?.id, clonedFrom]);

    const selectedSet = useMemo(() => new Set(data.permissions), [data.permissions]);

    const togglePermission = (permName: string) => {
        if (!grantableSet.has(permName)) {
            return;
        }

        if (selectedSet.has(permName)) {
            const dependents = Object.entries(PERMISSION_PARENT_MAP)
                .filter(([, parent]) => parent === permName)
                .map(([child]) => child);
            const toRemove = new Set([permName, ...dependents]);

            setData(
                'permissions',
                data.permissions.filter((p) => !toRemove.has(p)),
            );
        } else {
            const next = new Set([...data.permissions, permName]);
            const requiredParent = PERMISSION_PARENT_MAP[permName];
            if (requiredParent && grantableSet.has(requiredParent)) {
                next.add(requiredParent);
            }
            setData('permissions', Array.from(next));
        }
    };

    const toggleGroup = (group: PermissionGroup) => {
        const groupPerms = group.permissions
            .map((p) => p.name)
            .filter((name) => grantableSet.has(name));
        if (groupPerms.length === 0) {
            return;
        }

        const allSelected = groupPerms.every((p) => selectedSet.has(p));

        if (allSelected) {
            setData(
                'permissions',
                data.permissions.filter((p) => !groupPerms.includes(p)),
            );
        } else {
            setData('permissions', Array.from(new Set([...data.permissions, ...groupPerms])));
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        if (isEdit && role) {
            put(updateRole.url(role.id as never), { preserveScroll: true });
        } else {
            post(storeRole.url(), { preserveScroll: true });
        }
    };

    const filteredGroups = useMemo(() => {
        const q = permSearch.trim().toLowerCase();

        return permissionGroups
            .filter((group) => activeGroup === 'all' || group.group === activeGroup)
            .map((group) => {
                let perms = group.permissions;

                if (q) {
                    const groupMatches =
                        group.label.toLowerCase().includes(q) ||
                        group.description.toLowerCase().includes(q);
                    if (!groupMatches) {
                        perms = perms.filter(
                            (p) =>
                                p.label.toLowerCase().includes(q) ||
                                p.description.toLowerCase().includes(q) ||
                                p.name.toLowerCase().includes(q),
                        );
                    }
                }

                if (statusFilter === 'active') {
                    perms = perms.filter((p) => selectedSet.has(p.name));
                } else if (statusFilter === 'inactive') {
                    perms = perms.filter((p) => !selectedSet.has(p.name));
                }

                return { ...group, permissions: perms };
            })
            .filter((g) => g.permissions.length > 0);
    }, [permissionGroups, permSearch, activeGroup, statusFilter, selectedSet]);

    const visiblePermissionsCount = useMemo(
        () => filteredGroups.reduce((sum, group) => sum + group.permissions.length, 0),
        [filteredGroups],
    );

    const inactiveCount = Math.max(0, totalPermissions - data.permissions.length);
    const hasActiveFilter = Boolean(
        permSearch.trim() || activeGroup !== 'all' || statusFilter !== 'all',
    );

    const resetFilters = () => {
        setPermSearch('');
        setActiveGroup('all');
        setStatusFilter('all');
    };

    const slugPreview = data.name
        .trim()
        .toLowerCase()
        .replace(/[^a-z0-9_\-\s]+/g, '')
        .replace(/[\s-]+/g, '_')
        .replace(/^_+|_+$/g, '');

    const coveragePercent =
        totalPermissions > 0 ? Math.round((data.permissions.length / totalPermissions) * 100) : 0;

    const permissionError =
        errors.permissions ||
        Object.entries(errors).find(([key]) => key.startsWith('permissions.'))?.[1];

    const pageTitle = isEdit ? `Edit Role — ${formatRoleLabel(role?.name)}` : 'Tambah Role Baru';

    return (
        <>
            <Head title={pageTitle} />

            <form
                onSubmit={handleSubmit}
                className="flex flex-1 flex-col gap-6 p-4 pb-24 md:p-6 md:pb-10"
            >
                {/* Top Header */}
                <div className="flex flex-col justify-between gap-4 border-b pb-4 sm:flex-row sm:items-center">
                    <div className="space-y-1.5">
                        <div className="flex flex-wrap items-center gap-2">
                            {isEdit && role && (
                                <Badge variant="secondary" className="gap-1 font-normal">
                                    <Users className="h-3 w-3" />
                                    {role.users_count} pegawai
                                </Badge>
                            )}
                            {clonedFrom && (
                                <Badge variant="outline" className="gap-1">
                                    <Sparkles className="h-3 w-3 text-amber-500" />
                                    Duplikasi dari {formatRoleLabel(clonedFrom)}
                                </Badge>
                            )}
                        </div>
                        <Heading
                            title={pageTitle}
                            description="Atur nama role dan pilih hak akses fitur pada setiap modul."
                        />
                    </div>

                    <div className="hidden shrink-0 items-center gap-2 sm:flex">
                        <Button type="button" variant="outline" asChild disabled={processing}>
                            <Link href={rolesIndex.url()}>Batal</Link>
                        </Button>
                        <Button type="submit" disabled={processing}>
                            <Save className="mr-2 h-4 w-4" />
                            {processing
                                ? 'Menyimpan...'
                                : isEdit
                                  ? 'Simpan Perubahan'
                                  : 'Buat Role'}
                        </Button>
                    </div>
                </div>

                {/* Card Identitas & Ringkasan Akses (Kompak 2 Kolom di Atas) */}
                <Card>
                    <CardHeader className="pb-4">
                        <CardTitle className="flex items-center gap-2 text-base">
                            <Shield className="h-4 w-4 text-primary" />
                            Identitas Role
                        </CardTitle>
                        <CardDescription className="text-xs">
                            Nama role dapat diubah kapan saja kecuali Administrator.
                        </CardDescription>
                    </CardHeader>
                    <CardContent className="grid gap-6 lg:grid-cols-12">
                        {/* Kiri: Nama & Deskripsi */}
                        <div className="grid gap-4 sm:grid-cols-2 lg:col-span-7">
                            <div className="space-y-1.5">
                                <Label htmlFor="role-name">
                                    Nama Role <span className="text-destructive">*</span>
                                </Label>
                                <Input
                                    id="role-name"
                                    value={data.name}
                                    onChange={(e) => setData('name', e.target.value)}
                                    placeholder="Contoh: Kasir, Teknisi Senior, Kepala Gudang"
                                    required
                                />
                                {slugPreview ? (
                                    <p className="font-mono text-xs text-muted-foreground">
                                        Slug: <span className="text-foreground">{slugPreview}</span>
                                    </p>
                                ) : data.name.trim() !== '' ? (
                                    <p className="text-xs text-destructive">
                                        Nama role harus mengandung huruf atau angka.
                                    </p>
                                ) : null}
                                <InputError message={errors.name} />
                            </div>

                            <div className="space-y-1.5">
                                <Label htmlFor="role-description">Deskripsi</Label>
                                <Textarea
                                    id="role-description"
                                    rows={2}
                                    value={data.description}
                                    onChange={(e) => setData('description', e.target.value)}
                                    placeholder="Ringkasan tanggung jawab role ini..."
                                    className="min-h-[68px] resize-none"
                                />
                                <InputError message={errors.description} />
                            </div>
                        </div>

                        {/* Kanan: Cakupan Izin & Template Cepat */}
                        <div className="flex flex-col justify-between gap-3 rounded-xl border bg-muted/30 p-3.5 lg:col-span-5">
                            <div>
                                <div className="mb-1.5 flex items-center justify-between text-xs">
                                    <span className="font-medium text-muted-foreground">
                                        Hak Akses Aktif
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {data.permissions.length} / {totalPermissions} ({coveragePercent}%)
                                    </span>
                                </div>
                                <div className="h-2 w-full overflow-hidden rounded-full bg-muted">
                                    <div
                                        className="h-full rounded-full bg-primary transition-all"
                                        style={{ width: `${coveragePercent}%` }}
                                    />
                                </div>
                                <InputError message={permissionError} className="mt-2" />
                            </div>

                            <div className="flex flex-wrap items-center gap-1.5">
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    className="h-7 px-2.5 text-xs"
                                    onClick={() => setData('permissions', [...defaultPresets.kasir])}
                                >
                                    Template Kasir
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="secondary"
                                    className="h-7 px-2.5 text-xs"
                                    onClick={() => setData('permissions', [...defaultPresets.teknisi])}
                                >
                                    Template Teknisi
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="h-7 px-2.5 text-xs"
                                    onClick={() => setData('permissions', [...grantableList])}
                                >
                                    <Check className="mr-1 h-3 w-3" />
                                    Pilih Semua
                                </Button>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="ghost"
                                    className="h-7 px-2.5 text-xs text-muted-foreground hover:text-foreground"
                                    onClick={() => setData('permissions', [])}
                                >
                                    <X className="mr-1 h-3 w-3" />
                                    Kosongkan
                                </Button>
                            </div>
                        </div>
                    </CardContent>
                </Card>

                {/* Toolbar Filter Terpadu & Sticky di Atas Matriks Izin */}
                <div className="sticky top-2 z-20 space-y-3 rounded-xl border bg-card/95 p-3.5 shadow-sm backdrop-blur supports-[backdrop-filter]:bg-card/85">
                    <div className="flex flex-col gap-2.5 md:flex-row md:items-center">
                        {/* Search Input dengan Clear */}
                        <div className="relative flex-1">
                            <Search className="pointer-events-none absolute top-1/2 left-3 h-4 w-4 -translate-y-1/2 text-muted-foreground" />
                            <Input
                                value={permSearch}
                                onChange={(e) => setPermSearch(e.target.value)}
                                placeholder="Cari fitur atau modul..."
                                className="bg-background pr-9 pl-9"
                            />
                            {permSearch && (
                                <button
                                    type="button"
                                    onClick={() => setPermSearch('')}
                                    aria-label="Hapus pencarian"
                                    className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-sm p-0.5 text-muted-foreground hover:text-foreground"
                                >
                                    <X className="h-3.5 w-3.5" />
                                </button>
                            )}
                        </div>

                        {/* Dropdown Modul (Khusus Mobile agar Hemat Ruang) */}
                        <div className="md:hidden">
                            <Select value={activeGroup} onValueChange={setActiveGroup}>
                                <SelectTrigger className="w-full bg-background">
                                    <SelectValue placeholder="Semua Modul" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="all">
                                        Semua Modul ({data.permissions.length}/{totalPermissions})
                                    </SelectItem>
                                    {permissionGroups.map((group) => {
                                        const count = group.permissions.filter((p) =>
                                            selectedSet.has(p.name),
                                        ).length;

                                        return (
                                            <SelectItem key={group.group} value={group.group}>
                                                {group.label} ({count}/{group.permissions.length})
                                            </SelectItem>
                                        );
                                    })}
                                </SelectContent>
                            </Select>
                        </div>

                        {/* Segmented Status Filter */}
                        <div className="inline-flex w-full shrink-0 items-center rounded-lg border bg-muted/40 p-1 md:w-auto">
                            {(
                                [
                                    { id: 'all', label: 'Semua', count: totalPermissions },
                                    { id: 'active', label: 'Aktif', count: data.permissions.length },
                                    { id: 'inactive', label: 'Belum Aktif', count: inactiveCount },
                                ] as const
                            ).map((tab) => {
                                const isCurrent = statusFilter === tab.id;

                                return (
                                    <button
                                        key={tab.id}
                                        type="button"
                                        onClick={() => setStatusFilter(tab.id)}
                                        className={cn(
                                            'flex-1 rounded-md px-2.5 py-1 text-xs font-medium whitespace-nowrap transition-all md:flex-initial',
                                            isCurrent
                                                ? 'bg-background text-foreground shadow-2xs ring-1 ring-border/70'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {tab.label}
                                        <span className="ml-1 font-mono text-[11px] opacity-75">
                                            {tab.count}
                                        </span>
                                    </button>
                                );
                            })}
                        </div>

                        {hasActiveFilter && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                onClick={resetFilters}
                                className="h-9 shrink-0 text-xs text-muted-foreground hover:text-foreground"
                            >
                                <FilterX className="mr-1.5 h-3.5 w-3.5" />
                                Reset
                            </Button>
                        )}
                    </div>

                    {/* Baris Chip Modul Cepat (Desktop: Wrap Rapi 1 Klik Langsung Fokus) */}
                    <div className="hidden flex-wrap items-center gap-1.5 border-t pt-2.5 md:flex">
                        <button
                            type="button"
                            onClick={() => setActiveGroup('all')}
                            className={cn(
                                'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                                activeGroup === 'all'
                                    ? 'border-primary bg-primary text-primary-foreground'
                                    : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                            )}
                        >
                            <span>Semua Modul</span>
                            <span className="font-mono text-[11px] opacity-80">
                                {data.permissions.length}/{totalPermissions}
                            </span>
                        </button>

                        {permissionGroups.map((group) => {
                            const count = group.permissions.filter((p) =>
                                selectedSet.has(p.name),
                            ).length;
                            const isSelected = activeGroup === group.group;

                            return (
                                <button
                                    key={group.group}
                                    type="button"
                                    onClick={() =>
                                        setActiveGroup(isSelected ? 'all' : group.group)
                                    }
                                    className={cn(
                                        'inline-flex items-center gap-1.5 rounded-full border px-3 py-1 text-xs font-medium transition-colors',
                                        isSelected
                                            ? 'border-primary bg-primary text-primary-foreground'
                                            : count > 0
                                              ? 'border-primary/30 bg-primary/5 text-foreground hover:bg-primary/10'
                                              : 'border-border bg-background text-muted-foreground hover:bg-muted hover:text-foreground',
                                    )}
                                >
                                    <span>{group.label}</span>
                                    <span className="font-mono text-[11px] opacity-80">
                                        {count}/{group.permissions.length}
                                    </span>
                                </button>
                            );
                        })}
                    </div>
                </div>

                {/* Info Ringkas Saat Filter Aktif */}
                {hasActiveFilter && filteredGroups.length > 0 && (
                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                        <span>
                            Menampilkan <strong className="text-foreground">{visiblePermissionsCount}</strong>{' '}
                            izin pada <strong className="text-foreground">{filteredGroups.length}</strong>{' '}
                            modul.
                        </span>
                    </div>
                )}

                {/* Daftar Grup Izin (Penuh & Lega) */}
                <div className="space-y-4">
                    {filteredGroups.map((group) => {
                        const fullGroup =
                            permissionGroups.find((g) => g.group === group.group) ?? group;
                        const groupPerms = fullGroup.permissions.map((p) => p.name);
                        const selectedCount = groupPerms.filter((p) => selectedSet.has(p)).length;
                        const allSelected =
                            groupPerms.length > 0 && selectedCount === groupPerms.length;

                        return (
                            <Card key={group.group} className="overflow-hidden">
                                <CardHeader className="flex flex-col gap-3 border-b bg-muted/30 py-3.5 sm:flex-row sm:items-center sm:justify-between">
                                    <div>
                                        <div className="flex flex-wrap items-center gap-2">
                                            <CardTitle className="text-sm font-semibold">
                                                {group.label}
                                            </CardTitle>
                                            <Badge
                                                variant={selectedCount > 0 ? 'secondary' : 'outline'}
                                                className="font-mono text-[11px]"
                                            >
                                                {selectedCount}/{groupPerms.length}
                                            </Badge>
                                        </div>
                                        <CardDescription className="mt-0.5 text-xs">
                                            {group.description}
                                        </CardDescription>
                                    </div>

                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        className="h-8 w-fit shrink-0 text-xs"
                                        onClick={() => toggleGroup(fullGroup)}
                                    >
                                        <CheckSquare className="mr-1.5 h-3.5 w-3.5" />
                                        {allSelected ? 'Batal Semua' : 'Pilih Semua'}
                                    </Button>
                                </CardHeader>

                                <CardContent className="grid gap-2.5 p-4 sm:grid-cols-2 xl:grid-cols-3">
                                    {group.permissions.map((perm) => {
                                        const checked = selectedSet.has(perm.name);
                                        const isGrantable = grantableSet.has(perm.name);
                                        const checkId = `perm-${perm.name}`;

                                        return (
                                            <label
                                                key={perm.name}
                                                htmlFor={checkId}
                                                title={perm.name}
                                                className={cn(
                                                    'flex items-start gap-3 rounded-lg border p-3.5 transition-colors',
                                                    !isGrantable
                                                        ? 'cursor-not-allowed border-border/50 bg-muted/30 opacity-55'
                                                        : checked
                                                          ? 'cursor-pointer border-primary/60 bg-primary/5 shadow-2xs'
                                                          : 'cursor-pointer border-border/70 hover:bg-muted/40',
                                                )}
                                            >
                                                <Checkbox
                                                    id={checkId}
                                                    checked={checked}
                                                    disabled={!isGrantable}
                                                    onCheckedChange={() =>
                                                        togglePermission(perm.name)
                                                    }
                                                    className="mt-0.5"
                                                />
                                                <div className="min-w-0 flex-1">
                                                    <div className="text-sm font-medium text-foreground">
                                                        {perm.label}
                                                    </div>
                                                    <p className="mt-0.5 text-xs leading-relaxed text-muted-foreground">
                                                        {perm.description}
                                                    </p>
                                                </div>
                                            </label>
                                        );
                                    })}
                                </CardContent>
                            </Card>
                        );
                    })}

                    {filteredGroups.length === 0 && (
                        <Card className="border-dashed">
                            <CardContent className="flex flex-col items-center justify-center gap-3 py-12 text-center">
                                <p className="text-sm text-muted-foreground">
                                    Tidak ada izin yang cocok dengan filter saat ini.
                                </p>
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={resetFilters}
                                >
                                    <FilterX className="mr-1.5 h-3.5 w-3.5" />
                                    Tampilkan Semua Izin
                                </Button>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Sticky Mobile Action Bar */}
                <div className="fixed inset-x-0 bottom-0 z-30 flex items-center justify-between gap-3 border-t bg-background/95 p-3 backdrop-blur sm:hidden">
                    <div className="text-xs text-muted-foreground">
                        <strong className="font-mono text-foreground">
                            {data.permissions.length}/{totalPermissions}
                        </strong>{' '}
                        izin aktif
                    </div>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            size="sm"
                            asChild
                            disabled={processing}
                        >
                            <Link href={rolesIndex.url()}>Batal</Link>
                        </Button>
                        <Button type="submit" size="sm" disabled={processing}>
                            <Save className="mr-1.5 h-4 w-4" />
                            {processing ? 'Menyimpan...' : 'Simpan'}
                        </Button>
                    </div>
                </div>
            </form>
        </>
    );
}

RoleFormPage.layout = (props: RoleFormPageProps) => {
    const isEdit = props?.mode === 'edit';

    return {
        breadcrumbs: [
            { title: 'Role & Hak Akses', href: '/roles' },
            {
                title: isEdit ? 'Edit Role' : 'Tambah Role Baru',
                href: isEdit && props?.role ? `/roles/${props.role.id}/edit` : '/roles/create',
            },
        ],
    };
};
