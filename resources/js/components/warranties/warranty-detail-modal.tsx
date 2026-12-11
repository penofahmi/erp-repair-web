import { router } from '@inertiajs/react';
import {
    Calendar,
    ExternalLink,
    FileText,
    MessageCircle,
    Package,
    Phone,
    ShieldCheck,
    ShoppingBag,
    User,
    Wrench,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Separator } from '@/components/ui/separator';
import { useAppSettings } from '@/hooks/use-app-settings';
import { usePermission } from '@/hooks/use-permission';
import { formatIndonesianPhone } from '@/lib/utils';
import type { WarrantyActionType, WarrantyListItem } from '@/types/warranty';

interface WarrantyDetailModalProps {
    isOpen: boolean;
    onClose: () => void;
    warranty: WarrantyListItem | null;
    onActionClick: (warranty: WarrantyListItem, type: WarrantyActionType) => void;
}

export function WarrantyDetailModal({
    isOpen,
    onClose,
    warranty,
    onActionClick,
}: WarrantyDetailModalProps) {
    const { can } = usePermission();
    const { formatCurrency } = useAppSettings();

    if (!warranty) {
        return null;
    }

    const isPos = warranty.source_type === 'pos';
    const isActive = warranty.status === 'active';
    const canClaim = can('warranties.claim');
    const canManage = can('warranties.manage');
    const canViewService = can('services.view');

    const cleanPhone = (warranty.customer_phone || '').replace(/\D/g, '');
    const waPhone = cleanPhone.startsWith('0')
        ? `62${cleanPhone.slice(1)}`
        : cleanPhone.startsWith('8')
          ? `62${cleanPhone}`
          : cleanPhone;

    const handleOpenServiceOrder = (serviceOrderId: number) => {
        onClose();
        router.get(`/services/${serviceOrderId}`);
    };

    const statusBadge = () => {
        if (warranty.status === 'active') {
            return (
                <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                    Aktif
                </Badge>
            );
        }
        if (warranty.status === 'void') {
            return (
                <Badge
                    variant="outline"
                    className="border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                >
                    Hangus
                </Badge>
            );
        }
        return <Badge variant="secondary">Kedaluwarsa</Badge>;
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="max-h-[90vh] overflow-y-auto rounded-xl border-border p-0 sm:max-w-[560px]">
                <div className="border-b bg-muted/40 px-5 py-4">
                    <DialogHeader className="space-y-1.5 text-left">
                        <div className="flex flex-wrap items-center gap-2">
                            <Badge
                                variant="outline"
                                className={
                                    isPos
                                        ? 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300'
                                        : 'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300'
                                }
                            >
                                {isPos ? (
                                    <>
                                        <ShoppingBag className="mr-1 h-3 w-3" />
                                        Garansi Penjualan
                                    </>
                                ) : (
                                    <>
                                        <Wrench className="mr-1 h-3 w-3" />
                                        Garansi Servis
                                    </>
                                )}
                            </Badge>
                            {statusBadge()}
                            {warranty.claim_count > 0 && (
                                <Badge variant="secondary" className="font-mono text-xs">
                                    {warranty.claim_count}x Klaim
                                </Badge>
                            )}
                        </div>
                        <DialogTitle className="flex items-center gap-2 font-mono text-lg font-bold text-foreground">
                            <ShieldCheck className="h-5 w-5 text-emerald-600 dark:text-emerald-400" />
                            {warranty.warranty_code}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {isPos ? 'Struk Penjualan POS' : 'Nota Servis Asal'}:{' '}
                            <span className="font-mono font-semibold text-foreground">
                                {warranty.order_number}
                            </span>
                        </DialogDescription>
                    </DialogHeader>
                </div>

                <div className="space-y-4 p-5 text-sm">
                    {/* Info Pelanggan & Perangkat */}
                    <div className="grid gap-3 sm:grid-cols-2">
                        <div className="rounded-lg border bg-muted/20 p-3">
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                <User className="h-3.5 w-3.5" />
                                Pelanggan
                            </div>
                            <div className="font-semibold text-foreground">
                                {warranty.customer_name}
                            </div>
                            <div className="mt-0.5 flex items-center gap-1.5 font-mono text-xs text-muted-foreground">
                                <Phone className="h-3 w-3" />
                                {warranty.customer_phone && warranty.customer_phone !== '-'
                                    ? formatIndonesianPhone(warranty.customer_phone)
                                    : '-'}
                            </div>
                            {waPhone.length >= 10 && (
                                <Button
                                    asChild
                                    size="sm"
                                    variant="outline"
                                    className="mt-2.5 h-7 gap-1.5 text-xs text-emerald-700 hover:bg-emerald-50 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                                >
                                    <a
                                        href={`https://wa.me/${waPhone}`}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <MessageCircle className="h-3.5 w-3.5" />
                                        Hubungi via WA
                                    </a>
                                </Button>
                            )}
                        </div>

                        <div className="rounded-lg border bg-muted/20 p-3">
                            <div className="mb-1.5 flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                                <Calendar className="h-3.5 w-3.5" />
                                Masa Perlindungan
                            </div>
                            <div className="font-semibold text-foreground">
                                {warranty.start_date} – {warranty.end_date}
                            </div>
                            <div className="mt-0.5 text-xs text-muted-foreground">
                                Durasi {warranty.duration_days ?? 0} hari •{' '}
                                {warranty.status === 'void'
                                    ? 'Dihanguskan'
                                    : warranty.days_remaining < 0
                                      ? `Lewat ${Math.abs(warranty.days_remaining)} hari`
                                      : warranty.days_remaining === 0
                                        ? 'Berakhir hari ini'
                                        : `Sisa ${warranty.days_remaining} hari`}
                            </div>
                            {(warranty.refundable_amount ?? 0) > 0 && (
                                <div className="mt-1.5 text-xs text-muted-foreground">
                                    Nilai Terbayar:{' '}
                                    <span className="font-mono font-semibold text-foreground">
                                        {formatCurrency(warranty.refundable_amount ?? 0)}
                                    </span>
                                </div>
                            )}
                        </div>
                    </div>

                    {/* Unit / Barang Terlindungi */}
                    <div className="rounded-lg border p-3.5">
                        <div className="mb-2 flex items-center gap-1.5 text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                            <Package className="h-3.5 w-3.5" />
                            {isPos ? 'Barang Penjualan' : 'Perangkat & Keluhan Asal'}
                        </div>
                        <div className="font-semibold text-foreground">{warranty.device_name}</div>
                        {warranty.device_serial && (
                            <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                                S/N: {warranty.device_serial}
                            </div>
                        )}
                        {!isPos && warranty.service_complaint && (
                            <p className="mt-2 rounded-md bg-muted/40 p-2.5 text-xs leading-relaxed text-muted-foreground">
                                {warranty.service_complaint}
                            </p>
                        )}
                        {isPos && warranty.pos_items && warranty.pos_items.length > 0 && (
                            <div className="mt-2 space-y-1.5 border-t pt-2">
                                {warranty.pos_items.map((item, idx) => (
                                    <div
                                        key={`${item.name}-${idx}`}
                                        className="flex items-center justify-between text-xs"
                                    >
                                        <span className="text-foreground">
                                            {item.name}{' '}
                                            <span className="text-muted-foreground">
                                                ×{item.quantity}
                                            </span>
                                        </span>
                                        <span className="font-mono text-muted-foreground">
                                            {formatCurrency(item.subtotal)}
                                        </span>
                                    </div>
                                ))}
                            </div>
                        )}
                    </div>

                    {/* Catatan Garansi */}
                    {warranty.notes && (
                        <div className="rounded-lg border border-amber-200/80 bg-amber-50/50 p-3 dark:border-amber-900/60 dark:bg-amber-950/20">
                            <div className="text-xs font-semibold text-amber-800 dark:text-amber-300">
                                Catatan Kartu Garansi
                            </div>
                            <p className="mt-1 text-xs leading-relaxed text-amber-900/90 dark:text-amber-200/90">
                                {warranty.notes}
                            </p>
                        </div>
                    )}

                    {/* Riwayat Tiket Klaim */}
                    {warranty.claimed_orders && warranty.claimed_orders.length > 0 && (
                        <div className="space-y-2">
                            <div className="text-xs font-semibold uppercase tracking-wide text-muted-foreground">
                                Riwayat Tiket Klaim Garansi ({warranty.claimed_orders.length})
                            </div>
                            <div className="divide-y rounded-lg border">
                                {warranty.claimed_orders.map((order) => (
                                    <div
                                        key={order.id}
                                        className="flex items-center justify-between gap-2 px-3 py-2 text-xs"
                                    >
                                        <div>
                                            <div className="font-mono font-semibold text-foreground">
                                                {order.order_number}
                                            </div>
                                            <div className="text-muted-foreground">
                                                {order.created_at} • {order.status_label}
                                            </div>
                                        </div>
                                        {canViewService && (
                                            <Button
                                                type="button"
                                                size="sm"
                                                variant="ghost"
                                                className="h-7 gap-1 text-xs"
                                                onClick={() => handleOpenServiceOrder(order.id)}
                                            >
                                                Buka Nota
                                                <ExternalLink className="h-3 w-3" />
                                            </Button>
                                        )}
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <Separator />

                    {/* Footer Quick Actions */}
                    <div className="flex flex-wrap items-center justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-2">
                            {!isPos && warranty.service_order_id && canViewService && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() =>
                                        handleOpenServiceOrder(warranty.service_order_id!)
                                    }
                                >
                                    <FileText className="mr-1.5 h-3.5 w-3.5" />
                                    Lacak Nota Servis
                                </Button>
                            )}
                            {canManage && (
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    onClick={() => {
                                        onClose();
                                        onActionClick(warranty, 'extend');
                                    }}
                                >
                                    Perpanjang Garansi
                                </Button>
                            )}
                        </div>

                        <div className="flex items-center gap-2">
                            {isActive && canClaim && (
                                <Button
                                    type="button"
                                    size="sm"
                                    onClick={() => {
                                        onClose();
                                        onActionClick(warranty, 'claim');
                                    }}
                                >
                                    Klaim Garansi
                                </Button>
                            )}
                            <Button type="button" size="sm" variant="ghost" onClick={onClose}>
                                Tutup
                            </Button>
                        </div>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
