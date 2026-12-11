import { Head, router, usePage } from '@inertiajs/react';
import {
    AlertTriangle,
    ArrowUpDown,
    Ban,
    Clock,
    Download,
    FilterX,
    Layers,
    Search,
    ShieldCheck,
    ShoppingBag,
    Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

import { WarrantyActionModal } from '@/components/warranties/warranty-action-modal';
import { WarrantyDetailModal } from '@/components/warranties/warranty-detail-modal';
import { WarrantyTable } from '@/components/warranties/warranty-table';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import { exportMethod as exportWarranties, index as warrantiesIndex } from '@/routes/garansi';
import type {
    WarrantyActionType,
    WarrantyIndexProps,
    WarrantyListItem,
} from '@/types/warranty';

export default function WarrantiesIndex({ warranties, summary, filters }: WarrantyIndexProps) {
    const { flash } = usePage<any>().props;

    const [detailWarranty, setDetailWarranty] = useState<WarrantyListItem | null>(null);
    const [selectedWarranty, setSelectedWarranty] = useState<WarrantyListItem | null>(null);
    const [actionType, setActionType] = useState<WarrantyActionType | null>(null);

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        source: filters.source ?? 'all',
        status: filters.status ?? 'all',
        sort: filters.sort ?? 'latest',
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

    const buildQuery = (state: typeof filterState, includePerPage = true) => {
        const query: Record<string, string> = {};
        if (state.search) query.search = state.search;
        if (state.source !== 'all') query.source = state.source;
        if (state.status !== 'all') query.status = state.status;
        if (state.sort !== 'latest') query.sort = state.sort;
        if (includePerPage && typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }

        return query;
    };

    const applyFilters = (newFilters: typeof filterState) => {
        router.get(warrantiesIndex.url(), buildQuery(newFilters), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((value: string) => {
        applyFilters({ ...filterState, search: value });
    }, 350);

    const handleFilterChange = <K extends keyof typeof filterState>(
        key: K,
        value: (typeof filterState)[K],
    ) => {
        const newFilters = { ...filterState, [key]: value };
        setFilterState(newFilters);
        applyFilters(newFilters);
    };

    const toggleStatusCard = (statusValue: string) => {
        const nextStatus = filterState.status === statusValue ? 'all' : statusValue;
        handleFilterChange('status', nextStatus);
    };

    const resetFilters = () => {
        const cleared = {
            search: '',
            source: 'all' as const,
            status: 'all',
            sort: 'latest' as const,
        };
        setFilterState(cleared);
        router.get(warrantiesIndex.url(), {}, { preserveState: true, replace: true });
    };

    const openModal = (warranty: WarrantyListItem, type: WarrantyActionType) => {
        setSelectedWarranty(warranty);
        setActionType(type);
    };

    const isFiltered = Boolean(
        filterState.search ||
            filterState.source !== 'all' ||
            filterState.status !== 'all' ||
            filterState.sort !== 'latest',
    );

    const exportUrl = exportWarranties.url({
        query: buildQuery(filterState, false),
    });

    const sourceTabs = [
        {
            id: 'all' as const,
            label: 'Semua Garansi',
            count: summary.all_count,
            icon: Layers,
        },
        {
            id: 'service' as const,
            label: 'Garansi Servis',
            count: summary.service_count,
            icon: Wrench,
        },
        {
            id: 'pos' as const,
            label: 'Garansi Penjualan',
            count: summary.pos_count,
            icon: ShoppingBag,
        },
    ];

    return (
        <>
            <Head title="Garansi" />

            <div className="flex flex-col gap-6 p-4 md:p-6">
                <div className="flex flex-col justify-between gap-3 sm:flex-row sm:items-center">
                    <Heading
                        title="Garansi"
                        description="Pantau masa berlaku, klaim, perpanjangan, dan refund garansi."
                    />
                    <Button asChild variant="outline" size="sm" className="w-fit shrink-0">
                        <a href={exportUrl}>
                            <Download className="mr-1.5 h-4 w-4" />
                            Export CSV
                        </a>
                    </Button>
                </div>

                {/* Tab Filter Sumber Garansi (Semua / Servis / Penjualan Barang) */}
                <div className="flex flex-wrap items-center gap-2 rounded-xl border bg-muted/30 p-1.5">
                    {sourceTabs.map((tab) => {
                        const Icon = tab.icon;
                        const active = filterState.source === tab.id;

                        return (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => handleFilterChange('source', tab.id)}
                                className={cn(
                                    'inline-flex items-center gap-2 rounded-lg px-3.5 py-2 text-sm font-medium transition-all',
                                    active
                                        ? 'bg-background text-foreground shadow-xs ring-1 ring-border'
                                        : 'text-muted-foreground hover:bg-background/60 hover:text-foreground',
                                )}
                            >
                                <Icon className="h-4 w-4" />
                                <span>{tab.label}</span>
                                <Badge
                                    variant={active ? 'default' : 'secondary'}
                                    className="h-5 min-w-6 justify-center px-1.5 font-mono text-[11px]"
                                >
                                    {tab.count}
                                </Badge>
                            </button>
                        );
                    })}
                </div>

                {/* 4 Clickable KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card
                        className={cn(
                            'cursor-pointer transition-all hover:border-emerald-400',
                            filterState.status === 'active' &&
                                'border-emerald-500 ring-1 ring-emerald-500/40',
                        )}
                        onClick={() => toggleStatusCard('active')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Garansi Aktif
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <ShieldCheck className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {summary.active_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Masih dalam masa perlindungan
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={cn(
                            'cursor-pointer transition-all hover:border-amber-400',
                            filterState.status === 'expiring_soon' &&
                                'border-amber-500 ring-1 ring-amber-500/40',
                        )}
                        onClick={() => toggleStatusCard('expiring_soon')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Segera Habis
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <Clock className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                {summary.expiring_soon_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Berakhir dalam 7 hari
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={cn(
                            'cursor-pointer transition-all hover:border-blue-400',
                            filterState.status === 'claimed' &&
                                'border-blue-500 ring-1 ring-blue-500/40',
                        )}
                        onClick={() => toggleStatusCard('claimed')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Pernah Diklaim
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <AlertTriangle className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-blue-600 dark:text-blue-400">
                                {summary.claimed_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Kartu dengan riwayat klaim / refund
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className={cn(
                            'cursor-pointer transition-all hover:border-slate-400',
                            filterState.status === 'expired_or_void' &&
                                'border-slate-500 ring-1 ring-slate-500/40',
                        )}
                        onClick={() => toggleStatusCard('expired_or_void')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Kedaluwarsa / Hangus
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-slate-100 text-slate-600 dark:bg-slate-800 dark:text-slate-300">
                                <Ban className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.expired_or_void_count}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Sudah lewat tanggal atau di-void
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="relative w-full sm:w-96">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari kode garansi, nota/struk, nama, WA, perangkat/S/N..."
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
                            <SelectItem value="active">Aktif</SelectItem>
                            <SelectItem value="expiring_soon">Segera Habis</SelectItem>
                            <SelectItem value="claimed">Pernah Diklaim</SelectItem>
                            <SelectItem value="expired_or_void">Kedaluwarsa / Hangus</SelectItem>
                            <SelectItem value="expired">Kedaluwarsa</SelectItem>
                            <SelectItem value="void">Hangus</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={filterState.sort}
                        onValueChange={(val) =>
                            handleFilterChange(
                                'sort',
                                val as 'latest' | 'expiring_soon' | 'most_claimed',
                            )
                        }
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[185px]">
                            <div className="flex items-center gap-1.5">
                                <ArrowUpDown className="h-3.5 w-3.5 text-muted-foreground" />
                                <SelectValue placeholder="Urutkan" />
                            </div>
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="latest">Terbaru Diterbitkan</SelectItem>
                            <SelectItem value="expiring_soon">Segera Habis Dulu</SelectItem>
                            <SelectItem value="most_claimed">Klaim Terbanyak</SelectItem>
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

                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <WarrantyTable
                        warranties={warranties}
                        onViewDetail={setDetailWarranty}
                        onActionClick={openModal}
                    />
                </div>
            </div>

            <WarrantyDetailModal
                isOpen={Boolean(detailWarranty)}
                onClose={() => setDetailWarranty(null)}
                warranty={detailWarranty}
                onActionClick={openModal}
            />

            <WarrantyActionModal
                isOpen={Boolean(selectedWarranty)}
                onClose={() => setSelectedWarranty(null)}
                warranty={selectedWarranty}
                type={actionType}
            />
        </>
    );
}

WarrantiesIndex.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Garansi', href: '/garansi' },
        ]}
    >
        {page}
    </AppLayout>
);
