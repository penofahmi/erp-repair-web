import { Head, Link, router, usePage } from '@inertiajs/react';
import {
    FilterX,
    Plus,
    Search,
    ShieldCheck,
    UserCheck,
    Users,
    Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

import { PegawaiForm } from '@/components/staff/staff-form';
import { PegawaiTable } from '@/components/staff/staff-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatRoleLabel, usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import type { PegawaiPageProps } from '@/types/staff';

export default function PegawaiList({ pegawais, roles, summary, filters }: PegawaiPageProps) {
    const [open, setOpen] = useState(false);
    const { flash } = usePage<any>().props;
    const { can } = usePermission();
    const canManageRoles = can('roles.manage');

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        status: filters.status ?? 'all',
        role: filters.role ?? 'all',
    });

    useEffect(() => {
        if (flash?.toast) {
            const { type, message } = flash.toast;
            if (type && type in toast && typeof (toast as any)[type] === 'function') {
                (toast as any)[type](message);
            } else {
                toast(message);
            }
        }
    }, [flash]);

    const applyFilters = (newFilters: typeof filterState) => {
        const query: Record<string, string> = {};

        if (newFilters.search) query.search = newFilters.search;
        if (newFilters.status !== 'all') query.status = newFilters.status;
        if (newFilters.role !== 'all') query.role = newFilters.role;
        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }

        router.get('/pegawai', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((value: string) => {
        applyFilters({ ...filterState, search: value });
    }, 350);

    const handleFilterChange = (key: keyof typeof filterState, value: string) => {
        const newFilters = { ...filterState, [key]: value };
        setFilterState(newFilters);
        applyFilters(newFilters);
    };

    const resetFilters = () => {
        const defaultFilters = { search: '', status: 'all', role: 'all' };
        setFilterState(defaultFilters);
        router.get('/pegawai', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(
        filterState.search || filterState.status !== 'all' || filterState.role !== 'all',
    );

    return (
        <>
            <Head title="Manajemen Pegawai" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header & CTA */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Pegawai"
                        description="Kelola akun staf, peran akses, dan status keaktifan tim."
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        {canManageRoles && (
                            <Button asChild size="sm" variant="outline">
                                <Link href="/roles">
                                    <ShieldCheck className="mr-2 h-4 w-4 text-primary" />
                                    Kelola Role &amp; Akses
                                </Link>
                            </Button>
                        )}
                        <Dialog open={open} onOpenChange={setOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus className="mr-2 h-4 w-4" />
                                    Tambah Pegawai
                                </Button>
                            </DialogTrigger>
                            <DialogContent className="sm:max-w-[480px]">
                                <DialogHeader>
                                    <DialogTitle>Registrasi Pegawai Baru</DialogTitle>
                                    <DialogDescription>
                                        Buat akun staf baru untuk akses web operasional dan aplikasi mobile.
                                    </DialogDescription>
                                </DialogHeader>
                                <PegawaiForm onSuccess={() => setOpen(false)} roles={roles} />
                            </DialogContent>
                        </Dialog>
                    </div>
                </div>

                {/* 4 KPI Summary Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Staf
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <Users className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.total_staff}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Seluruh akun staf terdaftar
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Akun Aktif
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <UserCheck className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {summary.active_staff}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {summary.inactive_staff > 0
                                    ? `${summary.inactive_staff} akun sedang nonaktif`
                                    : 'Semua akun aktif & dapat login'}
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Tim Teknisi
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400">
                                <Wrench className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.teknisi_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Penanganan servis &amp; Kanban
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Kasir &amp; Admin
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
                                <ShieldCheck className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.pegawai_count + summary.admin_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {summary.admin_count} Admin • {summary.pegawai_count} Pegawai Kasir
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="relative w-full sm:w-80">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari nama, email, atau no. HP..."
                            className="bg-background pl-9"
                            value={filterState.search}
                            onChange={(e) => {
                                setFilterState((prev) => ({ ...prev, search: e.target.value }));
                                handleSearchDebounce(e.target.value);
                            }}
                        />
                    </div>

                    <Select
                        value={filterState.status}
                        onValueChange={(val) => handleFilterChange('status', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[150px]">
                            <SelectValue placeholder="Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Status</SelectItem>
                            <SelectItem value="active">Aktif</SelectItem>
                            <SelectItem value="inactive">Nonaktif</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={filterState.role}
                        onValueChange={(val) => handleFilterChange('role', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[170px]">
                            <SelectValue placeholder="Role" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Role</SelectItem>
                            {roles.map((r) => (
                                <SelectItem key={r.id} value={r.name}>
                                    {formatRoleLabel(r.name)}
                                </SelectItem>
                            ))}
                        </SelectContent>
                    </Select>

                    {isFiltered && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={resetFilters}
                            className="text-muted-foreground hover:text-foreground"
                        >
                            <FilterX className="mr-1.5 h-4 w-4" />
                            Reset
                        </Button>
                    )}
                </div>

                {/* Staff Table */}
                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <PegawaiTable pegawais={pegawais} roles={roles} />
                </div>
            </div>
        </>
    );
}

PegawaiList.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Pegawai', href: '/pegawai' }]}>
        {page}
    </AppLayout>
);
