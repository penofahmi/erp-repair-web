import { Head, router, usePage } from '@inertiajs/react';
import {
    ArrowDownRight,
    ArrowUpRight,
    Banknote,
    Coins,
    Download,
    FilterX,
    Plus,
    Printer,
    Search,
    ShoppingBag,
    Wallet,
    Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

import { CashflowFormModal } from '@/components/finance/cashflow-form-modal';
import { CashflowTable } from '@/components/finance/cashflow-table';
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
import { useAppSettings } from '@/hooks/use-app-settings';
import { usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import {
    exportMethod as exportCashflow,
    index as cashflowIndex,
    pdf as exportCashflowPdf,
} from '@/routes/finance/cashflow';
import type {
    CashflowPageProps,
    CashflowTransaction,
    IncomeSourceFilter,
} from '@/types/finance';

const PERIOD_PRESETS = [
    { value: 'all', label: 'Semua' },
    { value: 'today', label: 'Hari Ini' },
    { value: 'week', label: '7 Hari' },
    { value: 'month', label: 'Bulan Ini' },
];

export default function CashflowList({
    transactions,
    summary,
    income_breakdown,
    filters,
}: CashflowPageProps) {
    const { flash } = usePage<any>().props;
    const { can } = usePermission();
    const { formatCurrency } = useAppSettings();
    const canCreateCashflow = can('finance.cashflow.create');

    const [isModalOpen, setIsModalOpen] = useState(false);
    const [editTransaction, setEditTransaction] = useState<CashflowTransaction | null>(null);

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        type: filters.type ?? 'all',
        income_source: (filters.income_source ?? 'all') as IncomeSourceFilter,
        category: filters.category ?? 'all',
        payment_method: filters.payment_method ?? 'all',
        period: filters.period ?? 'all',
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

    const buildQueryParams = (state: typeof filterState, includePerPage = true) => {
        const query: Record<string, string> = {};
        if (state.search) query.search = state.search;
        if (state.type !== 'all') query.type = state.type;
        if (state.income_source !== 'all') query.income_source = state.income_source;
        if (state.category !== 'all') query.category = state.category;
        if (state.payment_method !== 'all') query.payment_method = state.payment_method;
        if (state.period !== 'all') query.period = state.period;
        if (state.date_from) query.date_from = state.date_from;
        if (state.date_to) query.date_to = state.date_to;
        if (includePerPage && typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }
        return query;
    };

    const applyFilters = (nextState: typeof filterState) => {
        router.get(cashflowIndex.url(), buildQueryParams(nextState), {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((val: string) => {
        applyFilters({ ...filterState, search: val });
    }, 400);

    const updateFilter = (patch: Partial<typeof filterState>) => {
        const next = { ...filterState, ...patch };
        setFilterState(next);
        applyFilters(next);
    };

    const toggleIncomeSource = (source: 'service' | 'sales' | 'other') => {
        const nextSource: IncomeSourceFilter =
            filterState.income_source === source ? 'all' : source;
        updateFilter({
            income_source: nextSource,
            type: nextSource === 'all' ? 'all' : 'income',
            category: 'all',
        });
    };

    const resetFilters = () => {
        const clean = {
            search: '',
            type: 'all',
            income_source: 'all' as IncomeSourceFilter,
            category: 'all',
            payment_method: 'all',
            period: 'all',
            date_from: '',
            date_to: '',
        };
        setFilterState(clean);
        router.get(cashflowIndex.url(), {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(
        filterState.search ||
            filterState.type !== 'all' ||
            filterState.income_source !== 'all' ||
            filterState.category !== 'all' ||
            filterState.payment_method !== 'all' ||
            filterState.period !== 'all' ||
            filterState.date_from ||
            filterState.date_to,
    );

    const openCreateModal = () => {
        setEditTransaction(null);
        setIsModalOpen(true);
    };

    const openEditModal = (tx: CashflowTransaction) => {
        setEditTransaction(tx);
        setIsModalOpen(true);
    };

    const incomeSourceCards = [
        {
            key: 'service' as const,
            label: 'Pemasukan Servis',
            sub: 'DP, pelunasan & biaya cek',
            metric: income_breakdown.service,
            icon: Wrench,
            barColor: 'bg-sky-500',
            iconBg: 'bg-sky-100 text-sky-600 dark:bg-sky-950/50 dark:text-sky-400',
            activeRing: 'border-sky-500 bg-sky-50/50 ring-1 ring-sky-500/40 dark:bg-sky-950/20',
            hoverBorder: 'hover:border-sky-400',
            amountColor: 'text-sky-700 dark:text-sky-400',
        },
        {
            key: 'sales' as const,
            label: 'Pemasukan Penjualan',
            sub: 'Transaksi penjualan kasir',
            metric: income_breakdown.sales,
            icon: ShoppingBag,
            barColor: 'bg-violet-500',
            iconBg: 'bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400',
            activeRing:
                'border-violet-500 bg-violet-50/50 ring-1 ring-violet-500/40 dark:bg-violet-950/20',
            hoverBorder: 'hover:border-violet-400',
            amountColor: 'text-violet-700 dark:text-violet-400',
        },
        {
            key: 'other' as const,
            label: 'Pemasukan Lainnya',
            sub: 'Pemasukan manual & lain-lain',
            metric: income_breakdown.other,
            icon: Coins,
            barColor: 'bg-emerald-500',
            iconBg: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400',
            activeRing:
                'border-emerald-500 bg-emerald-50/50 ring-1 ring-emerald-500/40 dark:bg-emerald-950/20',
            hoverBorder: 'hover:border-emerald-400',
            amountColor: 'text-emerald-700 dark:text-emerald-400',
        },
    ];

    return (
        <>
            <Head title="Arus Kas Harian" />
            <div className="flex flex-col space-y-6 p-4 md:p-6">
                {/* Header & Aksi Utama */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Arus Kas Harian"
                        description="Pantau pemasukan, pengeluaran, laci tunai, dan transaksi operasional."
                    />

                    <div className="flex flex-wrap items-center gap-2">
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                (window.location.href = exportCashflow.url({
                                    query: buildQueryParams(filterState, false),
                                }))
                            }
                        >
                            <Download className="mr-2 h-4 w-4 text-emerald-600" /> Export CSV
                        </Button>
                        <Button
                            size="sm"
                            variant="outline"
                            onClick={() =>
                                window.open(
                                    exportCashflowPdf.url({
                                        query: buildQueryParams(filterState, false),
                                    }),
                                    '_blank',
                                )
                            }
                        >
                            <Printer className="mr-2 h-4 w-4 text-blue-600" /> Cetak PDF
                        </Button>
                        {canCreateCashflow && (
                            <Button size="sm" onClick={openCreateModal}>
                                <Plus className="mr-2 h-4 w-4" /> Catat Transaksi
                            </Button>
                        )}
                    </div>
                </div>

                {/* 4 Kartu Ringkasan Utama */}
                <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-4">
                    <Card className="border-emerald-200/70 bg-emerald-50/40 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-emerald-800 dark:text-emerald-400">
                                Total Pemasukan
                            </CardTitle>
                            <ArrowUpRight className="h-4 w-4 text-emerald-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-700 dark:text-emerald-400">
                                {formatCurrency(summary.total_income)}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Sesuai filter aktif
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-rose-200/70 bg-rose-50/40 dark:border-rose-900/60 dark:bg-rose-950/20">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-rose-800 dark:text-rose-400">
                                Total Pengeluaran
                            </CardTitle>
                            <ArrowDownRight className="h-4 w-4 text-rose-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-rose-700 dark:text-rose-400">
                                {formatCurrency(summary.total_expense)}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Belanja, refund &amp; operasional
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-indigo-200/70 bg-indigo-50/40 dark:border-indigo-900/60 dark:bg-indigo-950/20">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-indigo-800 dark:text-indigo-400">
                                Arus Kas Bersih
                            </CardTitle>
                            <Wallet className="h-4 w-4 text-indigo-600" />
                        </CardHeader>
                        <CardContent>
                            <div
                                className={cn(
                                    'font-mono text-2xl font-black',
                                    summary.net_cashflow >= 0
                                        ? 'text-indigo-700 dark:text-indigo-300'
                                        : 'text-rose-600 dark:text-rose-400',
                                )}
                            >
                                {summary.net_cashflow > 0 ? '+' : ''}
                                {formatCurrency(summary.net_cashflow)}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Pemasukan dikurangi pengeluaran
                            </p>
                        </CardContent>
                    </Card>

                    <Card className="border-amber-200/80 bg-amber-50/40 dark:border-amber-900/60 dark:bg-amber-950/20">
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-sm font-medium text-amber-900 dark:text-amber-300">
                                Laci Tunai vs Rekening
                            </CardTitle>
                            <Banknote className="h-4 w-4 text-amber-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-xl font-bold text-foreground">
                                {formatCurrency(summary.cash_net)}{' '}
                                <span className="font-sans text-xs font-semibold text-amber-700 dark:text-amber-400">
                                    Tunai
                                </span>
                            </div>
                            <p className="mt-1 truncate text-xs text-muted-foreground">
                                Transfer{' '}
                                <strong className="text-foreground">
                                    {formatCurrency(summary.transfer_net)}
                                </strong>{' '}
                                &bull; QRIS{' '}
                                <strong className="text-foreground">
                                    {formatCurrency(summary.qris_net)}
                                </strong>
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Induk Pemasukan: Servis vs Penjualan vs Lainnya (1-Klik Filter) */}
                <Card>
                    <CardHeader className="flex flex-col gap-2 pb-3 sm:flex-row sm:items-center sm:justify-between">
                        <div>
                            <CardTitle className="text-sm font-semibold">
                                Induk Pemasukan
                            </CardTitle>
                            <p className="text-xs text-muted-foreground">
                                Klik salah satu sumber untuk memfilter tabel pemasukan secara instan.
                            </p>
                        </div>
                        {filterState.income_source !== 'all' && (
                            <Button
                                type="button"
                                variant="ghost"
                                size="sm"
                                className="h-7 w-fit text-xs text-muted-foreground hover:text-foreground"
                                onClick={() =>
                                    updateFilter({ income_source: 'all', type: 'all' })
                                }
                            >
                                Tampilkan Semua Sumber
                            </Button>
                        )}
                    </CardHeader>
                    <CardContent className="space-y-3.5">
                        {/* Stacked Proportion Bar */}
                        {income_breakdown.total > 0 && (
                            <div className="flex h-2 w-full overflow-hidden rounded-full bg-muted">
                                {incomeSourceCards.map((item) =>
                                    item.metric.percentage > 0 ? (
                                        <div
                                            key={item.key}
                                            className={cn('h-full transition-all', item.barColor)}
                                            style={{ width: `${item.metric.percentage}%` }}
                                            title={`${item.label}: ${item.metric.percentage}%`}
                                        />
                                    ) : null,
                                )}
                            </div>
                        )}

                        <div className="grid gap-3 md:grid-cols-3">
                            {incomeSourceCards.map((item) => {
                                const Icon = item.icon;
                                const active = filterState.income_source === item.key;

                                return (
                                    <button
                                        key={item.key}
                                        type="button"
                                        onClick={() => toggleIncomeSource(item.key)}
                                        className={cn(
                                            'flex items-start justify-between gap-3 rounded-xl border p-3.5 text-left transition-all',
                                            active
                                                ? item.activeRing
                                                : cn('bg-background', item.hoverBorder),
                                        )}
                                    >
                                        <div className="min-w-0 space-y-1">
                                            <div className="flex items-center gap-2">
                                                <span className="text-xs font-semibold text-foreground">
                                                    {item.label}
                                                </span>
                                                <Badge
                                                    variant="secondary"
                                                    className="h-5 px-1.5 font-mono text-[11px] font-normal"
                                                >
                                                    {item.metric.percentage}%
                                                </Badge>
                                            </div>
                                            <div
                                                className={cn(
                                                    'font-mono text-lg font-bold',
                                                    item.amountColor,
                                                )}
                                            >
                                                {formatCurrency(item.metric.amount)}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {item.metric.count} transaksi &bull; {item.sub}
                                            </div>
                                        </div>
                                        <div
                                            className={cn(
                                                'flex h-9 w-9 shrink-0 items-center justify-center rounded-lg',
                                                item.iconBg,
                                            )}
                                        >
                                            <Icon className="h-4 w-4" />
                                        </div>
                                    </button>
                                );
                            })}
                        </div>
                    </CardContent>
                </Card>

                {/* Toolbar Filter */}
                <div className="flex flex-col gap-3">
                    {/* Baris 1 Filter: Preset Periode + Rentang Tanggal */}
                    <div className="flex flex-wrap items-center gap-2">
                        <div className="flex items-center gap-1 rounded-xl border bg-muted/60 p-1">
                            {PERIOD_PRESETS.map((p) => {
                                const active =
                                    filterState.period === p.value &&
                                    !filterState.date_from &&
                                    !filterState.date_to;
                                return (
                                    <button
                                        key={p.value}
                                        type="button"
                                        onClick={() =>
                                            updateFilter({
                                                period: p.value,
                                                date_from: '',
                                                date_to: '',
                                            })
                                        }
                                        className={cn(
                                            'cursor-pointer rounded-lg px-3 py-1 text-xs font-medium transition-all',
                                            active
                                                ? 'bg-background font-semibold text-foreground shadow-2xs'
                                                : 'text-muted-foreground hover:text-foreground',
                                        )}
                                    >
                                        {p.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex flex-wrap items-center gap-2">
                            <Input
                                type="date"
                                className="h-9 w-[148px] bg-background text-xs"
                                value={filterState.date_from}
                                onChange={(e) =>
                                    updateFilter({
                                        period: 'all',
                                        date_from: e.target.value,
                                    })
                                }
                                title="Dari Tanggal"
                            />
                            <span className="text-xs text-muted-foreground">s/d</span>
                            <Input
                                type="date"
                                className="h-9 w-[148px] bg-background text-xs"
                                value={filterState.date_to}
                                onChange={(e) =>
                                    updateFilter({
                                        period: 'all',
                                        date_to: e.target.value,
                                    })
                                }
                                title="Sampai Tanggal"
                            />
                        </div>
                    </div>

                    {/* Baris 2 Filter: Search + Tipe + Induk Pemasukan + Kategori + Metode Bayar */}
                    <div className="flex flex-col items-center gap-3 sm:flex-row sm:flex-wrap">
                        <div className="relative w-full sm:w-72">
                            <Search className="absolute top-2.5 left-2.5 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Cari keterangan atau petugas..."
                                className="bg-background pl-8"
                                value={filterState.search}
                                onChange={(e) => {
                                    setFilterState((prev) => ({ ...prev, search: e.target.value }));
                                    handleSearchDebounce(e.target.value);
                                }}
                            />
                        </div>

                        <Select
                            value={filterState.type}
                            onValueChange={(val) =>
                                updateFilter({
                                    type: val,
                                    income_source: val === 'expense' ? 'all' : filterState.income_source,
                                })
                            }
                        >
                            <SelectTrigger className="w-full bg-background sm:w-[140px]">
                                <SelectValue placeholder="Semua Tipe" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Tipe</SelectItem>
                                <SelectItem value="income">Pemasukan</SelectItem>
                                <SelectItem value="expense">Pengeluaran</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={filterState.income_source}
                            onValueChange={(val) =>
                                updateFilter({
                                    income_source: val as IncomeSourceFilter,
                                    type: val === 'all' ? filterState.type : 'income',
                                    category: 'all',
                                })
                            }
                        >
                            <SelectTrigger className="w-full bg-background sm:w-[165px]">
                                <SelectValue placeholder="Induk Pemasukan" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Sumber</SelectItem>
                                <SelectItem value="service">Pemasukan Servis</SelectItem>
                                <SelectItem value="sales">Pemasukan Penjualan</SelectItem>
                                <SelectItem value="other">Pemasukan Lainnya</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={filterState.category}
                            onValueChange={(val) =>
                                updateFilter({
                                    category: val,
                                    income_source: val === 'all' ? filterState.income_source : 'all',
                                })
                            }
                        >
                            <SelectTrigger className="w-full bg-background sm:w-[180px]">
                                <SelectValue placeholder="Semua Kategori" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Kategori</SelectItem>
                                <SelectItem value="dp_servis">DP Servis</SelectItem>
                                <SelectItem value="pelunasan_servis">Pelunasan Servis</SelectItem>
                                <SelectItem value="biaya_pengecekan">Biaya Pengecekan</SelectItem>
                                <SelectItem value="penjualan_kasir">Penjualan</SelectItem>
                                <SelectItem value="pendapatan_lain">Pendapatan Lain</SelectItem>
                                <SelectItem value="operasional_toko">Operasional Toko</SelectItem>
                                <SelectItem value="pembelian_stok_sparepart">Belanja Sparepart</SelectItem>
                                <SelectItem value="pembelian_bekas">Pembelian Bekas</SelectItem>
                                <SelectItem value="pengembalian_dana">Refund Pelanggan</SelectItem>
                            </SelectContent>
                        </Select>

                        <Select
                            value={filterState.payment_method}
                            onValueChange={(val) => updateFilter({ payment_method: val })}
                        >
                            <SelectTrigger className="w-full bg-background sm:w-[145px]">
                                <SelectValue placeholder="Metode Bayar" />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="all">Semua Metode</SelectItem>
                                <SelectItem value="cash">Tunai</SelectItem>
                                <SelectItem value="transfer">Transfer</SelectItem>
                                <SelectItem value="qris">QRIS</SelectItem>
                            </SelectContent>
                        </Select>

                        {isFiltered && (
                            <Button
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
                </div>

                {/* Tabel Buku Kas */}
                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <CashflowTable transactions={transactions} onEditManual={openEditModal} />
                </div>
            </div>

            <CashflowFormModal
                open={isModalOpen}
                onOpenChange={setIsModalOpen}
                transaction={editTransaction}
            />
        </>
    );
}

CashflowList.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Keuangan', href: '/finance/cashflow' },
            { title: 'Arus Kas Harian', href: '/finance/cashflow' },
        ]}
    >
        {page}
    </AppLayout>
);
