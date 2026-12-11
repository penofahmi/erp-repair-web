import { Head, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    Boxes,
    CheckCircle2,
    FilterX,
    PackageX,
    Plus,
    Search,
    Wallet,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

import { SparepartForm } from '@/components/inventory/spareparts/sparepart-form';
import { SparepartTable } from '@/components/inventory/spareparts/sparepart-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogTrigger,
} from '@/components/ui/dialog';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import type { SparepartPageProps } from '@/types/sparepart';

export default function SparepartList({ spareparts, summary, filters }: SparepartPageProps) {
    const [open, setOpen] = useState(false);
    const { flash } = usePage<any>().props;
    const { can } = usePermission();
    const canViewCostPrice = can('inventory.view_cost_price');
    const canManage = can('inventory.spareparts.manage');

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        filter_stock: filters.filter_stock ?? 'all',
        filter_type: filters.filter_type ?? 'all',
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

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(amount);

    const applyFilters = (newFilters: typeof filterState) => {
        const query: Record<string, string> = {};

        if (newFilters.search) query.search = newFilters.search;
        if (newFilters.filter_stock !== 'all') query.filter_stock = newFilters.filter_stock;
        if (newFilters.filter_type !== 'all') query.filter_type = newFilters.filter_type;
        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }

        router.get('/inventory/spareparts', query, {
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
        const defaultFilters = { search: '', filter_stock: 'all', filter_type: 'all' };
        setFilterState(defaultFilters);
        router.get('/inventory/spareparts', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(
        filterState.search || filterState.filter_stock !== 'all' || filterState.filter_type !== 'all',
    );

    return (
        <>
            <Head title="Data Sparepart & Stok" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Data Sparepart & Stok"
                        description="Pantau stok fisik gudang, pemakaian di Servis/POS, dan lakukan Stock Opname."
                    />

                    {canManage && (
                        <Dialog open={open} onOpenChange={setOpen}>
                            <DialogTrigger asChild>
                                <Button size="sm">
                                    <Plus className="mr-2 h-4 w-4" />
                                    Tambah Sparepart
                                </Button>
                            </DialogTrigger>
                            <DialogContent>
                                <DialogHeader>
                                    <DialogTitle>Input Sparepart Baru</DialogTitle>
                                </DialogHeader>
                                <SparepartForm onSuccess={() => setOpen(false)} />
                            </DialogContent>
                        </Dialog>
                    )}
                </div>

                {/* 4 KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card
                        className="cursor-pointer transition-colors hover:border-primary/40"
                        onClick={() => handleFilterChange('filter_stock', 'all')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Jenis SKU
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <Boxes className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.total_sku}</div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {summary.available_count} SKU tersedia (&gt; 0)
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-amber-400"
                        onClick={() => handleFilterChange('filter_stock', 'low')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Stok Menipis (1–5)
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <AlertTriangle className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                {summary.low_stock_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Klik untuk melihat barang perlu restock
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-rose-400"
                        onClick={() =>
                            handleFilterChange(
                                'filter_stock',
                                summary.minus_count > 0 ? 'minus' : 'empty',
                            )
                        }
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Habis &amp; Minus
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                                <PackageX className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                                {summary.empty_count + summary.minus_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {summary.minus_count > 0
                                    ? `${summary.minus_count} SKU MINUS perlu opname!`
                                    : `${summary.empty_count} SKU stok habis`}
                            </p>
                        </CardContent>
                    </Card>

                    {canViewCostPrice && summary.total_asset_value !== null ? (
                        <Card>
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Nilai Aset Stok
                                </CardTitle>
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                    <Wallet className="h-4 w-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                    {formatCurrency(summary.total_asset_value)}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Estimasi modal seluruh stok ready
                                </p>
                            </CardContent>
                        </Card>
                    ) : (
                        <Card
                            className="cursor-pointer transition-colors hover:border-emerald-400"
                            onClick={() => handleFilterChange('filter_stock', 'available')}
                        >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Siap Pasang
                                </CardTitle>
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                    <CheckCircle2 className="h-4 w-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                    {summary.available_count}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Sparepart tersedia di rak gudang
                                </p>
                            </CardContent>
                        </Card>
                    )}
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="relative w-full sm:w-80">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari nama barang atau SKU..."
                            className="bg-background pl-9"
                            value={filterState.search}
                            onChange={(e) => {
                                setFilterState((prev) => ({ ...prev, search: e.target.value }));
                                handleSearchDebounce(e.target.value);
                            }}
                        />
                    </div>

                    <Select
                        value={filterState.filter_stock}
                        onValueChange={(val) => handleFilterChange('filter_stock', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[175px]">
                            <SelectValue placeholder="Status Stok" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Stok</SelectItem>
                            <SelectItem value="available">Tersedia</SelectItem>
                            <SelectItem value="critical">Stok Menipis</SelectItem>
                            <SelectItem value="low">Sisa 1–5</SelectItem>
                            <SelectItem value="empty">Stok Habis</SelectItem>
                            <SelectItem value="minus">Stok Minus</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={filterState.filter_type}
                        onValueChange={(val) => handleFilterChange('filter_type', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[175px]">
                            <SelectValue placeholder="Sifat Barang" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Sifat</SelectItem>
                            <SelectItem value="ready">Stok Siap</SelectItem>
                            <SelectItem value="indent">Inden</SelectItem>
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

                {/* Table */}
                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <SparepartTable spareparts={spareparts} />
                </div>
            </div>
        </>
    );
}

SparepartList.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Inventaris', href: '/inventory/spareparts' },
            { title: 'Data Sparepart', href: '/inventory/spareparts' },
        ]}
    >
        {page}
    </AppLayout>
);
