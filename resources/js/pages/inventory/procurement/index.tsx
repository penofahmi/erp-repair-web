import { Head, router, usePage } from '@inertiajs/react';
import {
    Calendar,
    FilterX,
    Plus,
    Receipt,
    Search,
    TrendingDown,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

import { ProcurementForm } from '@/components/inventory/procurement/procurement-form';
import { ProcurementTable } from '@/components/inventory/procurement/procurement-table';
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
import AppLayout from '@/layouts/app-layout';
import type { ProcurementPageProps } from '@/types/procurement';

export default function ProcurementList({
    procurements,
    summary,
    filters,
}: ProcurementPageProps) {
    const [open, setOpen] = useState(false);
    const { flash } = usePage<any>().props;

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        payment_method: filters.payment_method ?? 'all',
        date_from: filters.date_from ?? '',
        date_to: filters.date_to ?? '',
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

    const applyFilters = (next: typeof filterState) => {
        const query: Record<string, string> = {};
        if (next.search) query.search = next.search;
        if (next.payment_method !== 'all') query.payment_method = next.payment_method;
        if (next.date_from) query.date_from = next.date_from;
        if (next.date_to) query.date_to = next.date_to;
        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }
        router.get('/inventory/procurement', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((val: string) => {
        applyFilters({ ...filterState, search: val });
    }, 350);

    const handleFilterChange = (key: keyof typeof filterState, val: string) => {
        const next = { ...filterState, [key]: val };
        setFilterState(next);
        applyFilters(next);
    };

    const resetFilters = () => {
        const clean = { search: '', payment_method: 'all', date_from: '', date_to: '' };
        setFilterState(clean);
        router.get('/inventory/procurement', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(
        filterState.search ||
            filterState.payment_method !== 'all' ||
            filterState.date_from ||
            filterState.date_to,
    );

    return (
        <>
            <Head title="Pengadaan Barang" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Pengadaan Barang"
                        description="Catat belanja stok sparepart ke supplier — otomatis menambah stok fisik dan memotong arus kas."
                    />
                    <Dialog open={open} onOpenChange={setOpen}>
                        <DialogTrigger asChild>
                            <Button size="sm">
                                <Plus className="mr-2 h-4 w-4" />
                                Catat Belanja Stok
                            </Button>
                        </DialogTrigger>
                        <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[480px]">
                            <DialogHeader>
                                <DialogTitle>Form Pengadaan Stok Sparepart</DialogTitle>
                            </DialogHeader>
                            <ProcurementForm onSuccess={() => setOpen(false)} />
                        </DialogContent>
                    </Dialog>
                </div>

                {/* 3 KPI Cards */}
                <div className="grid gap-4 md:grid-cols-3">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Transaksi Pengadaan
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <Receipt className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.total_count}x
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {isFiltered ? 'Sesuai filter aktif' : 'Total riwayat belanja stok'}
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Belanja Bulan Ini
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <Calendar className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                {formatCurrency(summary.month_expense)}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Total restock bulan berjalan
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Nominal {isFiltered ? '(Terfilter)' : ''}
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                                <TrendingDown className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-rose-600 dark:text-rose-400">
                                {formatCurrency(summary.filtered_expense)}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Akumulasi uang keluar belanja stok
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="relative w-full sm:w-72">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari barang, supplier, atau petugas..."
                            className="bg-background pl-9"
                            value={filterState.search}
                            onChange={(e) => {
                                setFilterState((prev) => ({ ...prev, search: e.target.value }));
                                handleSearchDebounce(e.target.value);
                            }}
                        />
                    </div>

                    <Select
                        value={filterState.payment_method}
                        onValueChange={(val) => handleFilterChange('payment_method', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[155px]">
                            <SelectValue placeholder="Metode Bayar" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Metode</SelectItem>
                            <SelectItem value="cash">Tunai</SelectItem>
                            <SelectItem value="transfer">Transfer</SelectItem>
                            <SelectItem value="qris">QRIS</SelectItem>
                        </SelectContent>
                    </Select>

                    <div className="flex items-center gap-2">
                        <Input
                            type="date"
                            value={filterState.date_from}
                            onChange={(e) => handleFilterChange('date_from', e.target.value)}
                            className="h-9 w-[145px] bg-background text-xs"
                        />
                        <span className="text-xs text-muted-foreground">s/d</span>
                        <Input
                            type="date"
                            value={filterState.date_to}
                            onChange={(e) => handleFilterChange('date_to', e.target.value)}
                            className="h-9 w-[145px] bg-background text-xs"
                        />
                    </div>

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
                    <ProcurementTable procurements={procurements} />
                </div>
            </div>
        </>
    );
}

ProcurementList.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Inventaris', href: '/inventory/spareparts' },
            { title: 'Pengadaan Barang', href: '/inventory/procurement' },
        ]}
    >
        {page}
    </AppLayout>
);
