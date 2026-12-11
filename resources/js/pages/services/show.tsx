import { Head, Link, router, usePage } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowLeft,
    CheckCircle2,
    Clock,
    ExternalLink,
    FileText,
    Home,
    MapPin,
    MessageCircle,
    Plus,
    Printer,
    Receipt,
    Search,
    Settings,
    ShieldCheck,
    Trash2,
    UserCheck,
    Wallet,
    Wrench,
    XCircle,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { ServiceDetailForm } from '@/components/services/service-detail-form';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import { usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import { cn, formatIndonesianPhone } from '@/lib/utils';
import type { GlobalPageProps } from '@/types/global';
import type { ServiceListItem, TechnicianOption } from '@/types/service';

interface ServiceTransactionItem {
    id: number;
    type: 'income' | 'expense' | string;
    category: string;
    category_label: string;
    amount: number;
    payment_method: string;
    notes?: string | null;
    transaction_date: string;
}

interface ServiceWarrantyInfo {
    id: number;
    warranty_code: string;
    status: string;
    start_date: string | null;
    end_date: string | null;
    is_expired: boolean;
    claim_count: number;
    void_reason?: string | null;
}

interface ServiceSparepartItem {
    id: number;
    pivot_id: number;
    name: string;
    sku?: string | null;
    quantity: number;
    price: number;
}

interface ServiceDetailProps extends GlobalPageProps {
    serviceOrder: ServiceListItem & {
        customer: any;
        device: any;
        created_at_formatted?: string;
        created_by_name?: string;
        technician_name?: string | null;
        handed_over_by_name?: string | null;
        spare_parts?: ServiceSparepartItem[];
        transactions?: ServiceTransactionItem[];
        warranty?: ServiceWarrantyInfo | null;
    };
    technicians?: TechnicianOption[];
}

const STATUS_BADGE_MAP: Record<string, { label: string; className: string }> = {
    waiting_checking: {
        label: 'Menunggu Dicek',
        className:
            'border-pink-200 bg-pink-50 text-pink-700 dark:border-pink-800 dark:bg-pink-950/40 dark:text-pink-300',
    },
    waiting_approval: {
        label: 'Menunggu Konfirmasi',
        className:
            'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300',
    },
    approved: {
        label: 'Disetujui',
        className:
            'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300',
    },
    in_progress: {
        label: 'Sedang Diperbaiki',
        className:
            'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300',
    },
    completed: {
        label: 'Siap Diambil',
        className:
            'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
    },
    taken: {
        label: 'Sudah Diambil',
        className:
            'border-emerald-300 bg-emerald-100 text-emerald-800 dark:border-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300',
    },
    cancelled: {
        label: 'Dibatalkan',
        className:
            'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300',
    },
    returned: {
        label: 'Dikembalikan',
        className:
            'border-slate-300 bg-slate-100 text-slate-700 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-300',
    },
};

function normalizeWaPhone(raw?: string | null): string {
    if (!raw) return '';
    const digits = raw.replace(/\D/g, '');
    if (!digits) return '';
    if (digits.startsWith('0')) return '62' + digits.substring(1);
    if (digits.startsWith('8')) return '62' + digits;
    return digits;
}

export default function ServicesDetail({ serviceOrder, technicians = [] }: ServiceDetailProps) {
    const { flash } = usePage<ServiceDetailProps>().props;
    const { can } = usePermission();
    const canEditFull = can('services.edit_full');
    const canManageSpareparts = can('services.process');
    const canManageChat = can('chat.manage');

    // State Sparepart Quick-Add di Halaman Detail
    const [selectedSparepart, setSelectedSparepart] = useState('');
    const [sparepartSearchQuery, setSparepartSearchQuery] = useState('');
    const [isDropdownOpen, setIsDropdownOpen] = useState(false);
    const [sparepartQty, setSparepartQty] = useState(1);
    const [fetchedSpareparts, setFetchedSpareparts] = useState<any[]>([]);
    const [attachingSparepart, setAttachingSparepart] = useState(false);
    const [detachingPivotId, setDetachingPivotId] = useState<number | null>(null);
    const dropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        if (flash?.toast) {
            toast[flash.toast.type](flash.toast.message);
        }
    }, [flash]);

    useEffect(() => {
        const timer = setTimeout(() => {
            if (sparepartSearchQuery && !selectedSparepart) {
                axios
                    .get(`/api/spare-parts/search?q=${encodeURIComponent(sparepartSearchQuery)}`)
                    .then((res) => setFetchedSpareparts(res.data))
                    .catch(() => setFetchedSpareparts([]));
            } else if (!sparepartSearchQuery) {
                setFetchedSpareparts([]);
            }
        }, 300);
        return () => clearTimeout(timer);
    }, [sparepartSearchQuery, selectedSparepart]);

    useEffect(() => {
        const onClickOutside = (e: MouseEvent) => {
            if (dropdownRef.current && !dropdownRef.current.contains(e.target as Node)) {
                setIsDropdownOpen(false);
            }
        };
        document.addEventListener('mousedown', onClickOutside);
        return () => document.removeEventListener('mousedown', onClickOutside);
    }, []);

    const formatRupiah = (angka: number | string | null | undefined) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(Number(angka || 0));

    // Endpoint dinamis DomPDF 80mm — selalu tersedia di semua status (tidak 404)
    const pdfUrl = `/services/${serviceOrder.id}/print-receipt`;
    const waPhone = normalizeWaPhone(serviceOrder.customer?.phone);

    const statusMeta = STATUS_BADGE_MAP[serviceOrder.status] ?? {
        label: serviceOrder.status_label || serviceOrder.status,
        className: '',
    };

    const isAtStore =
        serviceOrder.is_unit_left_at_store === undefined
            ? true
            : Boolean(Number(serviceOrder.is_unit_left_at_store));
    const isTerminal = ['taken', 'returned'].includes(serviceOrder.status);
    const isCancelledFlow = ['cancelled', 'returned'].includes(serviceOrder.status);

    // Kalkulasi Keuangan Akurat Berdasarkan Status
    const hasExplicitFinal =
        serviceOrder.final_cost !== null && serviceOrder.final_cost !== undefined;
    const totalTagihan = isCancelledFlow
        ? hasExplicitFinal
            ? Number(serviceOrder.final_cost)
            : 0
        : hasExplicitFinal
          ? Number(serviceOrder.final_cost)
          : Number(serviceOrder.estimated_cost || 0);
    const uangMuka = Number(serviceOrder.down_payment || 0);
    const refundAmount = Number(serviceOrder.refund_amount || 0);
    const sisaTagihan = Math.max(0, totalTagihan - uangMuka);

    const customerName = serviceOrder.customer?.name || 'Tanpa Nama';
    const deviceLabel = [
        serviceOrder.device?.device_type,
        serviceOrder.device?.brand,
        serviceOrder.device?.model,
    ]
        .filter(Boolean)
        .join(' ');

    const spareParts = serviceOrder.spare_parts ?? [];
    const transactions = serviceOrder.transactions ?? [];
    const warranty = serviceOrder.warranty ?? null;

    const handleOpenLiveChat = () => {
        if (!waPhone) {
            toast.error('Nomor WhatsApp pelanggan tidak tersedia.');
            return;
        }
        window.dispatchEvent(new CustomEvent('open-global-chat', { detail: { phone: waPhone } }));
    };

    const handleAttachSparepart = () => {
        if (!selectedSparepart || attachingSparepart) return;
        setAttachingSparepart(true);
        router.post(
            `/services/${serviceOrder.id}/spareparts`,
            {
                spare_part_id: selectedSparepart,
                quantity: sparepartQty,
            },
            {
                preserveScroll: true,
                onSuccess: () => {
                    setSelectedSparepart('');
                    setSparepartSearchQuery('');
                    setSparepartQty(1);
                },
                onFinish: () => setAttachingSparepart(false),
            },
        );
    };

    const handleDetachSparepart = (pivotId: number) => {
        if (detachingPivotId === pivotId) return;
        setDetachingPivotId(pivotId);
        router.delete(`/services/${serviceOrder.id}/spareparts/${pivotId}`, {
            preserveScroll: true,
            onFinish: () => setDetachingPivotId(null),
        });
    };

    return (
        <>
            <Head title={`Detail ${serviceOrder.order_number}`} />

            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Page Header Standar */}
                <div className="flex flex-col justify-between gap-4 lg:flex-row lg:items-center">
                    <div className="flex items-start gap-3">
                        <Button
                            asChild
                            variant="outline"
                            size="icon"
                            className="mt-0.5 h-9 w-9 shrink-0"
                            title="Kembali ke Daftar Servis"
                        >
                            <Link href="/services">
                                <ArrowLeft className="h-4 w-4" />
                            </Link>
                        </Button>
                        <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-2">
                                <Heading
                                    title={serviceOrder.order_number}
                                    description={`${customerName} • ${deviceLabel || 'Perangkat'} • Masuk ${serviceOrder.created_at_formatted || '-'}`}
                                />
                            </div>
                            <div className="flex flex-wrap items-center gap-2">
                                <Badge
                                    variant="outline"
                                    className={cn('text-xs font-medium', statusMeta.className)}
                                >
                                    {statusMeta.label}
                                </Badge>
                                {!isTerminal &&
                                    (isAtStore ? (
                                        <Badge
                                            variant="outline"
                                            className="gap-1 border-blue-200 bg-blue-50 text-xs font-normal text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                                        >
                                            <MapPin className="h-3 w-3" /> Unit di Toko
                                        </Badge>
                                    ) : (
                                        <Badge
                                            variant="outline"
                                            className="gap-1 border-amber-200 bg-amber-50 text-xs font-normal text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                        >
                                            <Home className="h-3 w-3" /> Dibawa Pulang
                                        </Badge>
                                    ))}
                            </div>
                        </div>
                    </div>

                    <div className="flex flex-wrap items-center gap-2">
                        {waPhone && canManageChat && (
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleOpenLiveChat}
                                className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            >
                                <MessageCircle className="mr-2 h-4 w-4" />
                                Live Chat WA
                            </Button>
                        )}
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => window.open(pdfUrl, '_blank')}
                        >
                            <Printer className="mr-2 h-4 w-4" />
                            Cetak Nota PDF
                        </Button>
                    </div>
                </div>

                {/* Main Grid */}
                <div className="grid grid-cols-1 items-start gap-6 xl:grid-cols-3">
                    {/* KOLOM KIRI: Form Lengkap + Sparepart Terpasang */}
                    <div className="flex flex-col gap-6 xl:col-span-2">
                        {/* Kartu Form Edit Lengkap */}
                        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            <div className="flex items-center gap-3 border-b bg-muted/40 px-5 py-3.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                    <Settings className="h-4 w-4" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Data Lengkap &amp; Operasional Servis
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Perbarui informasi pelanggan, perangkat, tanggal masuk, teknisi, status, dan biaya.
                                    </p>
                                </div>
                            </div>
                            {canEditFull ? (
                                <ServiceDetailForm service={serviceOrder} technicians={technicians} />
                            ) : (
                                <div className="p-5 text-sm text-muted-foreground">
                                    Mode baca saja — Anda memerlukan izin <span className="font-mono text-xs">services.edit_full</span> untuk mengubah data lengkap nota servis.
                                </div>
                            )}
                        </div>

                        {/* Kartu Sparepart Terpasang */}
                        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            <div className="flex items-center justify-between gap-3 border-b bg-muted/40 px-5 py-3.5">
                                <div className="flex items-center gap-3">
                                    <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                        <Wrench className="h-4 w-4" />
                                    </div>
                                    <div>
                                        <h2 className="text-sm font-semibold text-foreground">
                                            Sparepart Terpasang ({spareParts.length})
                                        </h2>
                                        <p className="text-xs text-muted-foreground">
                                            Suku cadang terpakai yang terhubung ke stok gudang.
                                        </p>
                                    </div>
                                </div>
                            </div>

                            <div className="space-y-4 p-5">
                                {!isTerminal && !isCancelledFlow && canManageSpareparts && (
                                    <div className="relative z-30 flex flex-col gap-2 sm:flex-row">
                                        <div className="relative flex-1" ref={dropdownRef}>
                                            <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                className="h-9 bg-background pr-8 pl-9 text-sm"
                                                placeholder="Cari nama atau SKU sparepart untuk dipasang..."
                                                value={sparepartSearchQuery}
                                                onChange={(e) => {
                                                    setSparepartSearchQuery(e.target.value);
                                                    setIsDropdownOpen(true);
                                                    setSelectedSparepart('');
                                                }}
                                                onFocus={() => setIsDropdownOpen(true)}
                                            />
                                            {sparepartSearchQuery && (
                                                <button
                                                    type="button"
                                                    onClick={() => {
                                                        setSelectedSparepart('');
                                                        setSparepartSearchQuery('');
                                                    }}
                                                    className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-destructive"
                                                >
                                                    <XCircle className="h-4 w-4" />
                                                </button>
                                            )}

                                            {isDropdownOpen && (
                                                <div className="custom-scrollbar absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border bg-popover shadow-md">
                                                    {fetchedSpareparts.length > 0 ? (
                                                        fetchedSpareparts.map((sp) => {
                                                            const outOfStock =
                                                                !sp.is_always_indent && sp.stock <= 0;
                                                            return (
                                                                <button
                                                                    key={sp.id}
                                                                    type="button"
                                                                    disabled={outOfStock}
                                                                    onClick={() => {
                                                                        setSelectedSparepart(
                                                                            String(sp.id),
                                                                        );
                                                                        setSparepartSearchQuery(
                                                                            sp.name,
                                                                        );
                                                                        setIsDropdownOpen(false);
                                                                    }}
                                                                    className={cn(
                                                                        'flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm last:border-0 hover:bg-muted',
                                                                        outOfStock
                                                                            ? 'cursor-not-allowed opacity-50'
                                                                            : 'cursor-pointer',
                                                                    )}
                                                                >
                                                                    <span className="font-medium text-foreground">
                                                                        {sp.name}
                                                                    </span>
                                                                    <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                                                                        {sp.is_always_indent
                                                                            ? '(Inden)'
                                                                            : outOfStock
                                                                              ? '(Stok Habis)'
                                                                              : `(Stok: ${sp.stock})`}
                                                                    </span>
                                                                </button>
                                                            );
                                                        })
                                                    ) : (
                                                        <div className="p-3 text-center text-xs text-muted-foreground">
                                                            Ketik kata kunci sparepart...
                                                        </div>
                                                    )}
                                                </div>
                                            )}
                                        </div>

                                        <div className="flex gap-2">
                                            <Input
                                                type="number"
                                                min="1"
                                                className="h-9 w-16 bg-background text-center font-mono text-sm font-semibold"
                                                value={sparepartQty}
                                                onChange={(e) =>
                                                    setSparepartQty(Math.max(1, Number(e.target.value)))
                                                }
                                            />
                                            <Button
                                                type="button"
                                                size="sm"
                                                onClick={handleAttachSparepart}
                                                disabled={!selectedSparepart || attachingSparepart}
                                                className="h-9"
                                            >
                                                <Plus className="mr-1.5 h-4 w-4" />
                                                Pasang
                                            </Button>
                                        </div>
                                    </div>
                                )}

                                {spareParts.length === 0 ? (
                                    <p className="rounded-lg border border-dashed py-6 text-center text-xs text-muted-foreground">
                                        Belum ada sparepart yang dipasang pada nota servis ini.
                                    </p>
                                ) : (
                                    <div className="space-y-2">
                                        {spareParts.map((sp) => (
                                            <div
                                                key={sp.pivot_id}
                                                className="flex items-center justify-between gap-3 rounded-lg border bg-muted/20 px-3.5 py-2.5"
                                            >
                                                <div className="min-w-0">
                                                    <div className="flex items-center gap-2">
                                                        <Badge
                                                            variant="secondary"
                                                            className="font-mono text-xs"
                                                        >
                                                            {sp.quantity}x
                                                        </Badge>
                                                        <span className="truncate text-sm font-medium text-foreground">
                                                            {sp.name}
                                                        </span>
                                                    </div>
                                                    <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                                                        {sp.sku ? `SKU: ${sp.sku} • ` : ''}
                                                        Harga ref: {formatRupiah(sp.price)} / pcs
                                                    </div>
                                                </div>
                                                {!isTerminal && canManageSpareparts && (
                                                    <Button
                                                        type="button"
                                                        variant="ghost"
                                                        size="icon"
                                                        disabled={detachingPivotId === sp.pivot_id}
                                                        onClick={() =>
                                                            handleDetachSparepart(sp.pivot_id)
                                                        }
                                                        className="h-8 w-8 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                                        title="Copot sparepart & kembalikan stok"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                )}
                                            </div>
                                        ))}
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>

                    {/* KOLOM KANAN: Ringkasan Keuangan, Garansi, Jejak & Aksi */}
                    <div className="sticky top-20 flex flex-col gap-4 pb-8 xl:col-span-1">
                        {/* KARTU 1: RINGKASAN KEUANGAN */}
                        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                    <Wallet className="h-4 w-4" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Ringkasan Keuangan
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Kalkulasi tagihan &amp; riwayat kas nota
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-3 p-4">
                                <div className="flex items-center justify-between border-b pb-2.5 text-sm">
                                    <span className="text-xs text-muted-foreground">
                                        {isCancelledFlow ? 'Biaya Pengecekan' : 'Total Biaya Servis'}
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {formatRupiah(totalTagihan)}
                                    </span>
                                </div>

                                <div className="flex items-center justify-between border-b pb-2.5 text-sm">
                                    <span className="text-xs text-muted-foreground">
                                        Uang Muka
                                    </span>
                                    <span className="font-mono font-semibold text-blue-600 dark:text-blue-400">
                                        {formatRupiah(uangMuka)}
                                    </span>
                                </div>

                                {isCancelledFlow ? (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between text-sm">
                                            <span className="text-xs text-muted-foreground">
                                                Refund DP Dikembalikan
                                            </span>
                                            <span className="font-mono font-semibold text-rose-600 dark:text-rose-400">
                                                {formatRupiah(refundAmount)}
                                            </span>
                                        </div>
                                        <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3">
                                            <span className="text-xs font-semibold text-foreground">
                                                {sisaTagihan > 0
                                                    ? 'Sisa Biaya Cek'
                                                    : refundAmount > 0
                                                      ? 'Status Refund'
                                                      : 'Status Biaya Batal'}
                                            </span>
                                            <span className="font-mono text-sm font-bold text-foreground">
                                                {sisaTagihan > 0
                                                    ? formatRupiah(sisaTagihan)
                                                    : refundAmount > 0
                                                      ? `-${formatRupiah(refundAmount)}`
                                                      : 'Rp 0'}
                                            </span>
                                        </div>
                                    </div>
                                ) : serviceOrder.status === 'taken' ? (
                                    <div className="space-y-2">
                                        <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                                            <div className="flex items-center gap-2">
                                                <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                <div>
                                                    <span className="block text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                                                        Sudah Lunas
                                                    </span>
                                                    <span className="text-xs text-emerald-700/80 dark:text-emerald-400/80">
                                                        {uangMuka > totalTagihan
                                                            ? 'Kelebihan DP dikembalikan'
                                                            : 'Pelunasan terbayar'}
                                                    </span>
                                                </div>
                                            </div>
                                            <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-300">
                                                {uangMuka > totalTagihan
                                                    ? `-${formatRupiah(uangMuka - totalTagihan)}`
                                                    : formatRupiah(sisaTagihan)}
                                            </span>
                                        </div>
                                    </div>
                                ) : (
                                    <div className="flex items-center justify-between rounded-lg border bg-muted/40 p-3">
                                        <span className="text-xs font-semibold text-muted-foreground">
                                            Sisa Tagihan
                                        </span>
                                        <span
                                            className={cn(
                                                'font-mono text-lg font-bold',
                                                sisaTagihan > 0
                                                    ? 'text-rose-600 dark:text-rose-400'
                                                    : 'text-emerald-600 dark:text-emerald-400',
                                            )}
                                        >
                                            {formatRupiah(sisaTagihan)}
                                        </span>
                                    </div>
                                )}

                                {/* Riwayat Transaksi Kas Terkait */}
                                {transactions.length > 0 && (
                                    <div className="space-y-2 border-t pt-3">
                                        <p className="flex items-center gap-1.5 text-xs font-semibold text-muted-foreground">
                                            <Receipt className="h-3.5 w-3.5" />
                                            Tercatat di Buku Kas ({transactions.length})
                                        </p>
                                        <div className="space-y-1.5">
                                            {transactions.map((tx) => (
                                                <div
                                                    key={tx.id}
                                                    className="flex items-center justify-between gap-2 rounded-lg border bg-background px-2.5 py-2 text-xs"
                                                >
                                                    <div className="min-w-0">
                                                        <p className="truncate font-medium text-foreground">
                                                            {tx.category_label}
                                                        </p>
                                                        <p className="text-xs text-muted-foreground uppercase">
                                                            {tx.payment_method} • {tx.transaction_date}
                                                        </p>
                                                    </div>
                                                    <span
                                                        className={cn(
                                                            'shrink-0 font-mono font-semibold',
                                                            tx.type === 'income'
                                                                ? 'text-emerald-600 dark:text-emerald-400'
                                                                : 'text-rose-600 dark:text-rose-400',
                                                        )}
                                                    >
                                                        {tx.type === 'income' ? '+' : '-'}
                                                        {formatRupiah(tx.amount)}
                                                    </span>
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* KARTU 2: GARANSI (JIKA ADA) */}
                        {warranty && (
                            <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                                <div className="flex items-center justify-between border-b bg-muted/40 px-4 py-3">
                                    <div className="flex items-center gap-2">
                                        <ShieldCheck className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                        <h2 className="text-sm font-semibold text-foreground">
                                            Kartu Garansi
                                        </h2>
                                    </div>
                                    <Badge
                                        variant="outline"
                                        className={cn(
                                            'text-xs',
                                            warranty.status === 'void'
                                                ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                                                : warranty.is_expired || warranty.status === 'expired'
                                                  ? 'border-slate-300 bg-slate-100 text-slate-600 dark:border-slate-700 dark:bg-slate-800 dark:text-slate-400'
                                                  : 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
                                        )}
                                    >
                                        {warranty.status === 'void'
                                            ? 'Hangus'
                                            : warranty.is_expired || warranty.status === 'expired'
                                              ? 'Kedaluwarsa'
                                              : 'Aktif'}
                                    </Badge>
                                </div>
                                <div className="space-y-2 p-4 text-xs">
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Kode Garansi</span>
                                        <span className="font-mono font-semibold text-foreground">
                                            {warranty.warranty_code}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Berlaku</span>
                                        <span className="font-medium text-foreground">
                                            {warranty.start_date} – {warranty.end_date}
                                        </span>
                                    </div>
                                    {warranty.claim_count > 0 && (
                                        <div className="flex justify-between">
                                            <span className="text-muted-foreground">Riwayat Klaim</span>
                                            <span className="font-semibold text-amber-600 dark:text-amber-400">
                                                {warranty.claim_count}x Klaim
                                            </span>
                                        </div>
                                    )}
                                    {warranty.void_reason && (
                                        <p className="rounded-md bg-rose-50/70 p-2 text-xs text-rose-700 dark:bg-rose-950/30 dark:text-rose-300">
                                            Alasan Void: {warranty.void_reason}
                                        </p>
                                    )}
                                    <Button
                                        asChild
                                        variant="outline"
                                        size="sm"
                                        className="mt-1 w-full text-xs"
                                    >
                                        <Link href="/garansi">Kelola di Modul Garansi</Link>
                                    </Button>
                                </div>
                            </div>
                        )}

                        {/* KARTU 3: JEJAK PETUGAS & AKSI DOKUMEN */}
                        <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                            <div className="flex items-center gap-3 border-b bg-muted/40 px-4 py-3.5">
                                <div className="flex h-8 w-8 shrink-0 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                    <UserCheck className="h-4 w-4" />
                                </div>
                                <div>
                                    <h2 className="text-sm font-semibold text-foreground">
                                        Jejak Petugas &amp; Dokumen
                                    </h2>
                                    <p className="text-xs text-muted-foreground">
                                        Audit petugas &amp; cetak nota termal 80mm
                                    </p>
                                </div>
                            </div>

                            <div className="space-y-4 p-4">
                                <div className="space-y-2 rounded-lg border bg-muted/20 p-3 text-xs">
                                    <div className="flex items-center justify-between">
                                        <span className="flex items-center gap-1.5 text-muted-foreground">
                                            <Clock className="h-3.5 w-3.5" />
                                            Masuk
                                        </span>
                                        <span className="font-mono font-medium text-foreground">
                                            {serviceOrder.created_at_formatted || '-'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Diterima Oleh</span>
                                        <span className="font-medium text-foreground">
                                            {serviceOrder.created_by_name || '-'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Teknisi Pengerja</span>
                                        <span className="font-medium text-foreground">
                                            {serviceOrder.technician_name || 'Belum ditugaskan'}
                                        </span>
                                    </div>
                                    <div className="flex justify-between">
                                        <span className="text-muted-foreground">Diserahkan Oleh</span>
                                        <span className="font-medium text-foreground">
                                            {serviceOrder.handed_over_by_name || '-'}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2">
                                    <Button
                                        type="button"
                                        size="sm"
                                        className="h-9 w-full justify-start gap-2"
                                        onClick={() => window.open(pdfUrl, '_blank')}
                                    >
                                        <FileText className="h-4 w-4" />
                                        Cetak Nota PDF
                                    </Button>

                                    {waPhone && (
                                        <Button
                                            asChild
                                            variant="outline"
                                            size="sm"
                                            className="h-9 w-full justify-start gap-2 border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                        >
                                            <a
                                                href={`https://wa.me/${waPhone}`}
                                                target="_blank"
                                                rel="noopener noreferrer"
                                            >
                                                <ExternalLink className="h-4 w-4" />
                                                Buka WhatsApp ({formatIndonesianPhone(waPhone)})
                                            </a>
                                        </Button>
                                    )}
                                </div>

                                <p className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 text-xs leading-relaxed text-amber-800 dark:border-amber-900/60 dark:bg-amber-950/20 dark:text-amber-300">
                                    <strong>Catatan:</strong> Simpan perubahan pada formulir terlebih dahulu sebelum mencetak Nota PDF agar angka &amp; status terbaru langsung tercetak.
                                </p>
                            </div>
                        </div>
                    </div>
                </div>
            </div>
        </>
    );
}

ServicesDetail.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Layanan Servis', href: '/services' },
            { title: 'Detail Servis', href: '#' },
        ]}
    >
        {page}
    </AppLayout>
);
