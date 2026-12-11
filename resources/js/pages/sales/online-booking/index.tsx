import { Head, router, usePage } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import {
    CheckCircle2,
    Clock,
    FilterX,
    Search,
    ShoppingBag,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

import { OnlineBookingTable } from '@/components/sales/online-booking-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import AppLayout from '@/layouts/app-layout';
import type { OnlineBookingPageProps } from '@/types/sales';

export default function OnlineBookingList({
    bookings,
    summary,
    filters,
}: OnlineBookingPageProps) {
    const { flash } = usePage<any>().props;

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        status: filters.status ?? 'all',
    });

    // Auto-refresh tabel & KPI Pesanan Daring secara real-time saat ada booking baru / perubahan status
    useEcho('admin.notifications', '.booking.crud', () => {
        router.reload();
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

    const applyFilters = (next: typeof filterState) => {
        const query: Record<string, string> = {};
        if (next.search) query.search = next.search;
        if (next.status !== 'all') query.status = next.status;
        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }
        router.get('/sales/online', query, {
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
        const clean = { search: '', status: 'all' };
        setFilterState(clean);
        router.get('/sales/online', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(filterState.search || filterState.status !== 'all');

    return (
        <>
            <Head title="Pesanan Daring" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                <Heading
                    title="Pesanan Daring"
                    description="Kelola reservasi produk dari katalog online."
                />

                {/* 4 Clickable KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card
                        className="cursor-pointer transition-colors hover:border-amber-400"
                        onClick={() => handleFilterChange('status', 'pending')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Menunggu Konfirmasi
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <Clock className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                {summary.pending_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Booking baru perlu ditindaklanjuti
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-blue-400"
                        onClick={() => handleFilterChange('status', 'confirmed')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Terkonfirmasi
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-blue-600 dark:text-blue-400">
                                {summary.confirmed_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Menunggu pelanggan datang bayar
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-emerald-400"
                        onClick={() => handleFilterChange('status', 'success')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Selesai Terjual
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <ShoppingBag className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {summary.success_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Berhasil terjual &amp; masuk Arus Kas
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-rose-400"
                        onClick={() => handleFilterChange('status', 'cancelled')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Dibatalkan
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-rose-100 text-rose-600 dark:bg-rose-950/50 dark:text-rose-400">
                                <XCircle className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.cancelled_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Unit otomatis kembali ke katalog
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="relative w-full sm:w-80">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari nomor booking, nama, WA, laptop..."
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
                        <SelectTrigger className="w-full bg-background sm:w-[190px]">
                            <SelectValue placeholder="Semua Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Status</SelectItem>
                            <SelectItem value="pending">Menunggu Konfirmasi</SelectItem>
                            <SelectItem value="confirmed">Terkonfirmasi</SelectItem>
                            <SelectItem value="success">Selesai</SelectItem>
                            <SelectItem value="cancelled">Dibatalkan</SelectItem>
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
                    <OnlineBookingTable bookings={bookings} />
                </div>
            </div>
        </>
    );
}

OnlineBookingList.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Transaksi', href: '/sales/pos' },
            { title: 'Pesanan Daring', href: '/sales/online' },
        ]}
    >
        {page}
    </AppLayout>
);
