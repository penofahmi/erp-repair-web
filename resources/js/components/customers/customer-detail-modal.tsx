import { Link } from '@inertiajs/react';
import axios from 'axios';
import {
    ExternalLink,
    Laptop,
    Loader2,
    MapPin,
    MessageCircle,
    Pencil,
    Phone,
    RefreshCw,
    ShoppingBag,
    Wallet,
    Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { usePermission } from '@/hooks/use-permission';
import { cn, formatIndonesianPhone } from '@/lib/utils';
import type { Customer, CustomerDetailResponse } from '@/types/customer';

interface CustomerDetailModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    customer: Customer | null;
    onEdit: (customer: Customer) => void;
}

type TabKey = 'services' | 'devices' | 'pos' | 'trade_in';

const formatCurrency = (amount: number) =>
    new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(amount);

const getServiceStatusBadgeClass = (status: string) => {
    switch (status) {
        case 'taken':
            return 'bg-emerald-100 text-emerald-700 border-emerald-200 dark:bg-emerald-950/50 dark:text-emerald-400';
        case 'completed':
            return 'bg-blue-100 text-blue-700 border-blue-200 dark:bg-blue-950/50 dark:text-blue-400';
        case 'in_progress':
        case 'approved':
            return 'bg-amber-100 text-amber-700 border-amber-200 dark:bg-amber-950/50 dark:text-amber-400';
        case 'cancelled':
        case 'returned':
            return 'bg-rose-100 text-rose-700 border-rose-200 dark:bg-rose-950/50 dark:text-rose-400';
        default:
            return 'bg-muted text-muted-foreground border-border';
    }
};

export function CustomerDetailModal({
    open,
    onOpenChange,
    customer,
    onEdit,
}: CustomerDetailModalProps) {
    const { can } = usePermission();
    const canManageCustomers = can('customers.manage');
    const canEditServiceFull = can('services.edit_full');
    const [loading, setLoading] = useState(false);
    const [detail, setDetail] = useState<CustomerDetailResponse | null>(null);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState<TabKey>('services');

    useEffect(() => {
        if (!open || !customer) {
            setDetail(null);

            return;
        }

        let cancelled = false;
        setDetail(null);
        setLoading(true);
        setError(null);
        setActiveTab('services');

        axios
            .get<CustomerDetailResponse>(`/customers/${customer.id}`)
            .then((res) => {
                if (!cancelled) {
                    setDetail(res.data);
                }
            })
            .catch(() => {
                if (!cancelled) {
                    setError('Gagal memuat profil lengkap pelanggan.');
                }
            })
            .finally(() => {
                if (!cancelled) {
                    setLoading(false);
                }
            });

        return () => {
            cancelled = true;
        };
    }, [open, customer?.id]);

    const waPhone = (detail?.customer.phone ?? customer?.phone ?? '').replace(/\D/g, '');
    const waUrl = waPhone ? `https://wa.me/${waPhone}` : null;

    const tabs: Array<{ key: TabKey; label: string; count: number }> = [
        { key: 'services', label: 'Riwayat Servis', count: detail?.stats.service_count ?? customer?.service_orders_count ?? 0 },
        { key: 'devices', label: 'Perangkat', count: detail?.stats.device_count ?? customer?.devices_count ?? 0 },
        { key: 'pos', label: 'Belanja POS', count: detail?.stats.pos_count ?? customer?.pos_transactions_count ?? 0 },
        { key: 'trade_in', label: 'Trade-In', count: detail?.stats.trade_in_count ?? customer?.purchase_orders_count ?? 0 },
    ];

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="flex max-h-[90vh] flex-col overflow-hidden p-0 sm:max-w-[740px]">
                {/* Header Profil */}
                <div className="shrink-0 border-b bg-muted/30 p-5">
                    <div className="flex flex-col gap-3 sm:flex-row sm:items-start sm:justify-between">
                        <DialogHeader className="text-left">
                            <DialogTitle className="text-lg font-bold">
                                {detail?.customer.name ?? customer?.name ?? 'Detail Pelanggan'}
                            </DialogTitle>
                            <DialogDescription className="mt-1 flex flex-wrap items-center gap-x-4 gap-y-1 text-xs">
                                <span className="inline-flex items-center gap-1.5 font-mono text-foreground">
                                    <Phone className="h-3.5 w-3.5 text-muted-foreground" />
                                    {waPhone ? formatIndonesianPhone(waPhone) : '-'}
                                </span>
                                {(detail?.customer.address || customer?.address) && (
                                    <span className="inline-flex items-center gap-1 text-muted-foreground">
                                        <MapPin className="h-3.5 w-3.5 shrink-0" />
                                        {detail?.customer.address || customer?.address}
                                    </span>
                                )}
                            </DialogDescription>
                        </DialogHeader>

                        <div className="flex shrink-0 items-center gap-2 pr-6">
                            {waUrl && (
                                <Button asChild variant="outline" size="sm">
                                    <a href={waUrl} target="_blank" rel="noopener noreferrer">
                                        <MessageCircle className="mr-1.5 h-3.5 w-3.5 text-emerald-600" />
                                        WhatsApp
                                    </a>
                                </Button>
                            )}
                            {customer && canManageCustomers && (
                                <Button
                                    type="button"
                                    variant="outline"
                                    size="sm"
                                    onClick={() => {
                                        onOpenChange(false);
                                        onEdit(customer);
                                    }}
                                >
                                    <Pencil className="mr-1.5 h-3.5 w-3.5" />
                                    Edit
                                </Button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Body */}
                <div className="flex-1 overflow-y-auto p-5">
                    {loading ? (
                        <div className="flex flex-col items-center justify-center py-12 text-muted-foreground">
                            <Loader2 className="mb-2 h-6 w-6 animate-spin" />
                            <p className="text-sm">Memuat riwayat lengkap pelanggan...</p>
                        </div>
                    ) : error ? (
                        <div className="rounded-lg border border-destructive/30 bg-destructive/5 p-6 text-center text-sm text-destructive">
                            {error}
                        </div>
                    ) : detail ? (
                        <div className="space-y-5">
                            {/* 4 Mini KPI */}
                            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
                                <div className="rounded-lg border bg-card p-3">
                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                        <span>Total Transaksi</span>
                                        <Wallet className="h-3.5 w-3.5 text-emerald-600" />
                                    </div>
                                    <div className="mt-1 font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                        {formatCurrency(detail.stats.total_spent)}
                                    </div>
                                </div>
                                <div className="rounded-lg border bg-card p-3">
                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                        <span>Total Servis</span>
                                        <Wrench className="h-3.5 w-3.5 text-blue-600" />
                                    </div>
                                    <div className="mt-1 font-mono text-sm font-bold">
                                        {detail.stats.service_count}x
                                    </div>
                                </div>
                                <div className="rounded-lg border bg-card p-3">
                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                        <span>Belanja POS</span>
                                        <ShoppingBag className="h-3.5 w-3.5 text-purple-600" />
                                    </div>
                                    <div className="mt-1 font-mono text-sm font-bold">
                                        {detail.stats.pos_count}x
                                    </div>
                                </div>
                                <div className="rounded-lg border bg-card p-3">
                                    <div className="flex items-center justify-between text-xs text-muted-foreground">
                                        <span>Perangkat</span>
                                        <Laptop className="h-3.5 w-3.5 text-amber-600" />
                                    </div>
                                    <div className="mt-1 font-mono text-sm font-bold">
                                        {detail.stats.device_count} Unit
                                    </div>
                                </div>
                            </div>

                            {/* Tabs Bar */}
                            <div className="flex flex-wrap gap-1.5 border-b pb-2.5">
                                {tabs.map((tab) => (
                                    <button
                                        key={tab.key}
                                        type="button"
                                        onClick={() => setActiveTab(tab.key)}
                                        className={cn(
                                            'inline-flex items-center gap-1.5 rounded-md px-3 py-1.5 text-xs font-medium transition-colors',
                                            activeTab === tab.key
                                                ? 'bg-primary text-primary-foreground shadow-xs'
                                                : 'bg-muted/60 text-muted-foreground hover:bg-muted hover:text-foreground',
                                        )}
                                    >
                                        <span>{tab.label}</span>
                                        <span
                                            className={cn(
                                                'rounded-full px-1.5 py-0.5 font-mono text-xs leading-none',
                                                activeTab === tab.key
                                                    ? 'bg-primary-foreground/20 text-primary-foreground'
                                                    : 'bg-background text-foreground',
                                            )}
                                        >
                                            {tab.count}
                                        </span>
                                    </button>
                                ))}
                            </div>

                            {/* Tab 1: Riwayat Servis */}
                            {activeTab === 'services' && (
                                <div className="space-y-2.5">
                                    {detail.service_orders.length === 0 ? (
                                        <p className="py-8 text-center text-sm text-muted-foreground">
                                            Pelanggan ini belum memiliki riwayat servis.
                                        </p>
                                    ) : (
                                        detail.service_orders.map((srv) => (
                                            <div
                                                key={srv.id}
                                                className="flex flex-col justify-between gap-2 rounded-lg border p-3 transition-colors hover:bg-muted/30 sm:flex-row sm:items-center"
                                            >
                                                <div className="min-w-0 space-y-1">
                                                    <div className="flex flex-wrap items-center gap-2">
                                                        <Link
                                                            href={
                                                                canEditServiceFull
                                                                    ? `/services/${srv.id}`
                                                                    : `/services?search=${srv.order_number}`
                                                            }
                                                            className="inline-flex items-center gap-1 font-mono text-sm font-semibold text-primary hover:underline"
                                                        >
                                                            {srv.order_number}
                                                            <ExternalLink className="h-3 w-3" />
                                                        </Link>
                                                        <Badge
                                                            variant="outline"
                                                            className={cn(
                                                                'text-xs font-normal',
                                                                getServiceStatusBadgeClass(srv.status),
                                                            )}
                                                        >
                                                            {srv.status_label}
                                                        </Badge>
                                                        <span className="text-xs text-muted-foreground">
                                                            {srv.date}
                                                        </span>
                                                    </div>
                                                    <div className="text-xs font-medium text-foreground">
                                                        {srv.device_name}
                                                    </div>
                                                    <p className="line-clamp-1 text-xs text-muted-foreground">
                                                        {srv.complaint}
                                                    </p>
                                                </div>
                                                <div className="shrink-0 text-left sm:text-right">
                                                    <div className="font-mono text-sm font-semibold">
                                                        {srv.cost > 0 ? formatCurrency(srv.cost) : 'Rp 0'}
                                                    </div>
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {/* Tab 2: Perangkat */}
                            {activeTab === 'devices' && (
                                <div className="space-y-2.5">
                                    {detail.devices.length === 0 ? (
                                        <p className="py-8 text-center text-sm text-muted-foreground">
                                            Belum ada perangkat yang terdaftar.
                                        </p>
                                    ) : (
                                        detail.devices.map((dev) => (
                                            <div
                                                key={dev.id}
                                                className="flex items-center justify-between gap-3 rounded-lg border p-3"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <span className="text-sm font-semibold">
                                                            {dev.brand} {dev.model}
                                                        </span>
                                                        <Badge variant="secondary" className="text-xs font-normal">
                                                            {dev.device_type}
                                                        </Badge>
                                                    </div>
                                                    {dev.serial_number && (
                                                        <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                                                            SN: {dev.serial_number}
                                                        </div>
                                                    )}
                                                </div>
                                                <Badge variant="outline" className="shrink-0 text-xs font-normal">
                                                    {dev.service_orders_count}x Servis
                                                </Badge>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {/* Tab 3: Belanja POS */}
                            {activeTab === 'pos' && (
                                <div className="space-y-2.5">
                                    {detail.pos_transactions.length === 0 ? (
                                        <p className="py-8 text-center text-sm text-muted-foreground">
                                            Belum ada riwayat belanja di kasir (POS).
                                        </p>
                                    ) : (
                                        detail.pos_transactions.map((pos) => (
                                            <div
                                                key={pos.id}
                                                className="flex items-center justify-between gap-3 rounded-lg border p-3"
                                            >
                                                <div>
                                                    <div className="font-mono text-sm font-semibold">
                                                        {pos.invoice_number}
                                                    </div>
                                                    <div className="text-xs text-muted-foreground">
                                                        {pos.date} • {pos.items_count} item •{' '}
                                                        <span className="uppercase">{pos.payment_method}</span>
                                                    </div>
                                                </div>
                                                <div className="font-mono text-sm font-semibold text-emerald-600 dark:text-emerald-400">
                                                    {formatCurrency(pos.final_amount)}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}

                            {/* Tab 4: Trade-In */}
                            {activeTab === 'trade_in' && (
                                <div className="space-y-2.5">
                                    {detail.purchase_orders.length === 0 ? (
                                        <p className="py-8 text-center text-sm text-muted-foreground">
                                            Belum ada riwayat jual unit bekas (Trade-In).
                                        </p>
                                    ) : (
                                        detail.purchase_orders.map((po) => (
                                            <div
                                                key={po.id}
                                                className="flex items-center justify-between gap-3 rounded-lg border p-3"
                                            >
                                                <div>
                                                    <div className="flex items-center gap-2">
                                                        <RefreshCw className="h-3.5 w-3.5 text-indigo-500" />
                                                        <span className="font-mono text-sm font-semibold">
                                                            {po.purchase_number}
                                                        </span>
                                                        <span className="text-xs text-muted-foreground">
                                                            {po.date}
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 text-xs text-foreground">
                                                        {po.item_name}
                                                    </div>
                                                </div>
                                                <div className="font-mono text-sm font-semibold text-indigo-600 dark:text-indigo-400">
                                                    {formatCurrency(po.purchase_price)}
                                                </div>
                                            </div>
                                        ))
                                    )}
                                </div>
                            )}
                        </div>
                    ) : null}
                </div>
            </DialogContent>
        </Dialog>
    );
}

