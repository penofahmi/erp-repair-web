import { router, useForm } from '@inertiajs/react';
import {
    AlertTriangle,
    Banknote,
    CheckCircle2,
    CreditCard,
    Globe,
    Loader2,
    MessageCircle,
    MoreHorizontal,
    QrCode,
    XCircle,
} from 'lucide-react';
import { useState } from 'react';

import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import Pagination from '@/components/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatIndonesianPhone } from '@/lib/utils';
import type { PaginatedData } from '@/types/global';
import type { OnlineBooking } from '@/types/sales';

interface OnlineBookingTableProps {
    bookings: PaginatedData<OnlineBooking>;
}

const formatCurrency = (amount: number | string) =>
    new Intl.NumberFormat('id-ID', {
        style: 'currency',
        currency: 'IDR',
        maximumFractionDigits: 0,
    }).format(Number(amount || 0));

const formatNumberWithDots = (val: string) => {
    const clean = val.replace(/\D/g, '');
    return clean ? new Intl.NumberFormat('id-ID').format(Number(clean)) : '';
};

export function OnlineBookingTable({ bookings }: OnlineBookingTableProps) {
    const [cancelTarget, setCancelTarget] = useState<OnlineBooking | null>(null);
    const [completeTarget, setCompleteTarget] = useState<OnlineBooking | null>(null);

    const { data, setData, patch, processing, errors, clearErrors } = useForm({
        status: 'success',
        payment_method: 'cash' as 'cash' | 'transfer' | 'qris',
        discount: '0',
    });

    const getStatusBadge = (item: OnlineBooking) => {
        switch (item.status) {
            case 'pending':
                return (
                    <Badge
                        variant="outline"
                        className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                        Menunggu Konfirmasi
                    </Badge>
                );
            case 'confirmed':
                return (
                    <Badge
                        variant="outline"
                        className="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                    >
                        Terkonfirmasi
                    </Badge>
                );
            case 'success':
                return (
                    <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                        Selesai (Terjual)
                    </Badge>
                );
            case 'cancelled':
                return (
                    <Badge
                        variant="outline"
                        className="border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                        Dibatalkan
                    </Badge>
                );
            default:
                return <Badge variant="outline">{item.status}</Badge>;
        }
    };

    const handleConfirmBooking = (item: OnlineBooking) => {
        router.patch(
            `/sales/online/${item.id}/status`,
            { status: 'confirmed' },
            { preserveScroll: true },
        );
    };

    const handleCancelBooking = () => {
        if (!cancelTarget) return;
        router.patch(
            `/sales/online/${cancelTarget.id}/status`,
            { status: 'cancelled' },
            {
                preserveScroll: true,
                onFinish: () => setCancelTarget(null),
            },
        );
    };

    const openCompleteModal = (item: OnlineBooking) => {
        clearErrors();
        setData({
            status: 'success',
            payment_method: 'cash',
            discount: '0',
        });
        setCompleteTarget(item);
    };

    const submitComplete = (e: React.FormEvent) => {
        e.preventDefault();
        if (!completeTarget) return;
        patch(`/sales/online/${completeTarget.id}/status`, {
            preserveScroll: true,
            onSuccess: () => setCompleteTarget(null),
        });
    };

    const basePrice = Number(completeTarget?.product?.selling_price ?? 0);
    const discountNum = Math.min(basePrice, Number(data.discount || 0));
    const finalTotal = Math.max(0, basePrice - discountNum);

    return (
        <TooltipProvider>
            <div>
                <Table>
                    <TableHeader>
                        <TableRow className="bg-muted/50">
                            <TableHead className="w-[56px] text-center">No</TableHead>
                            <TableHead>No. Booking</TableHead>
                            <TableHead>Pelanggan</TableHead>
                            <TableHead>Unit Laptop</TableHead>
                            <TableHead>Status</TableHead>
                            <TableHead>Batas Waktu</TableHead>
                            <TableHead className="w-[130px] text-right">Aksi</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {bookings.data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={7} className="py-10 text-center text-muted-foreground">
                                    <div className="flex flex-col items-center justify-center">
                                        <Globe className="mb-2 h-10 w-10 opacity-20" />
                                        <span className="text-sm">
                                            Tidak ada pesanan daring yang sesuai filter.
                                        </span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            bookings.data.map((item, index) => {
                                const rawDigits = (item.customer_phone || '').replace(/\D/g, '');
                                const cleanPhone = rawDigits.startsWith('0')
                                    ? `62${rawDigits.slice(1)}`
                                    : rawDigits.startsWith('8')
                                      ? `62${rawDigits}`
                                      : rawDigits;
                                const rowNumber =
                                    (bookings.current_page - 1) * bookings.per_page + index + 1;
                                const waText = encodeURIComponent(
                                    `Halo Kak ${item.customer_name}, kami dari Anugerah Computer mengonfirmasi booking unit ${item.product?.name ?? ''} (Kode: ${item.booking_number}).`,
                                );
                                const waUrl = cleanPhone
                                    ? `https://wa.me/${cleanPhone}?text=${waText}`
                                    : null;
                                const isActive =
                                    item.status === 'pending' || item.status === 'confirmed';

                                return (
                                    <TableRow key={item.id}>
                                        <TableCell className="text-center font-mono text-xs text-muted-foreground">
                                            {rowNumber}
                                        </TableCell>
                                        <TableCell>
                                            <div className="font-mono text-sm font-semibold text-foreground">
                                                {item.booking_number}
                                            </div>
                                            <div className="text-xs text-muted-foreground">
                                                {item.created_at_formatted}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm font-semibold text-foreground">
                                                {item.customer_name}
                                            </div>
                                            <div className="font-mono text-xs text-muted-foreground">
                                                {cleanPhone
                                                    ? formatIndonesianPhone(cleanPhone)
                                                    : item.customer_phone}
                                            </div>
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm font-medium text-foreground">
                                                {item.product?.name || '-'}
                                            </div>
                                            {item.product?.selling_price && (
                                                <div className="font-mono text-xs font-semibold text-blue-600 dark:text-blue-400">
                                                    {formatCurrency(item.product.selling_price)}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex flex-col items-start gap-1">
                                                {getStatusBadge(item)}
                                                {item.is_expired && (
                                                    <span className="inline-flex items-center gap-1 text-xs font-medium text-rose-600 dark:text-rose-400">
                                                        <AlertTriangle className="h-3 w-3" />
                                                        Lewat batas waktu
                                                    </span>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell className="font-mono text-xs text-muted-foreground">
                                            {item.expires_at_formatted || '-'}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                {item.status === 'pending' && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                                                onClick={() => handleConfirmBooking(item)}
                                                            >
                                                                <CheckCircle2 className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Konfirmasi Booking
                                                        </TooltipContent>
                                                    </Tooltip>
                                                )}

                                                {isActive && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                                                onClick={() => openCompleteModal(item)}
                                                            >
                                                                <CreditCard className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Selesaikan &amp; Bayar (Terjual)
                                                        </TooltipContent>
                                                    </Tooltip>
                                                )}

                                                {!isActive && waUrl && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                asChild
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                                            >
                                                                <a
                                                                    href={waUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                >
                                                                    <MessageCircle className="h-4 w-4" />
                                                                </a>
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Hubungi via WhatsApp
                                                        </TooltipContent>
                                                    </Tooltip>
                                                )}

                                                {isActive && (
                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-muted-foreground"
                                                            >
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent align="end" className="w-48">
                                                            {waUrl && (
                                                                <DropdownMenuItem asChild>
                                                                    <a
                                                                        href={waUrl}
                                                                        target="_blank"
                                                                        rel="noopener noreferrer"
                                                                        className="cursor-pointer"
                                                                    >
                                                                        <MessageCircle className="mr-2 h-4 w-4 text-emerald-600" />
                                                                        <span>Chat WhatsApp</span>
                                                                    </a>
                                                                </DropdownMenuItem>
                                                            )}
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                onClick={() => setCancelTarget(item)}
                                                            >
                                                                <XCircle className="mr-2 h-4 w-4" />
                                                                <span>Batalkan Booking</span>
                                                            </DropdownMenuItem>
                                                        </DropdownMenuContent>
                                                    </DropdownMenu>
                                                )}
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>

                <Pagination
                    links={bookings.links}
                    from={bookings.from}
                    to={bookings.to}
                    total={bookings.total}
                />
            </div>

            {/* Modal Selesaikan & Bayar Booking Online */}
            <Dialog
                open={Boolean(completeTarget)}
                onOpenChange={(o) => !o && setCompleteTarget(null)}
            >
                <DialogContent className="sm:max-w-[460px]">
                    <form onSubmit={submitComplete}>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-base">
                                <CreditCard className="h-4 w-4 text-emerald-600" />
                                Selesaikan Penjualan Booking
                            </DialogTitle>
                            <DialogDescription className="text-xs">
                                {completeTarget?.booking_number} •{' '}
                                <strong>{completeTarget?.customer_name}</strong>
                            </DialogDescription>
                        </DialogHeader>

                        <div className="my-4 space-y-4">
                            <div className="rounded-lg border bg-muted/40 p-3 text-xs">
                                <div className="font-semibold text-foreground">
                                    {completeTarget?.product?.name}
                                </div>
                                <div className="mt-1 flex justify-between text-muted-foreground">
                                    <span>Harga Katalog</span>
                                    <span className="font-mono font-semibold text-foreground">
                                        {formatCurrency(basePrice)}
                                    </span>
                                </div>
                            </div>

                            <div className="space-y-2">
                                <Label>Diskon / Potongan Harga (Opsional)</Label>
                                <div className="relative">
                                    <span className="absolute top-2 left-3 text-xs text-muted-foreground">
                                        Rp
                                    </span>
                                    <Input
                                        className="pl-8 font-mono"
                                        placeholder="0"
                                        value={formatNumberWithDots(data.discount)}
                                        onChange={(e) =>
                                            setData('discount', e.target.value.replace(/\D/g, '') || '0')
                                        }
                                    />
                                </div>
                                {Number(data.discount || 0) > basePrice && (
                                    <p className="text-xs text-destructive">
                                        Diskon melebihi harga katalog ({formatCurrency(basePrice)}).
                                    </p>
                                )}
                                <InputError message={errors.discount || errors.payment_method || errors.status} />
                            </div>

                            <div className="space-y-2">
                                <Label>Metode Pembayaran</Label>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { value: 'cash' as const, label: 'Tunai', icon: Banknote },
                                        { value: 'transfer' as const, label: 'Transfer', icon: CreditCard },
                                        { value: 'qris' as const, label: 'QRIS', icon: QrCode },
                                    ].map((opt) => {
                                        const Icon = opt.icon;
                                        const active = data.payment_method === opt.value;
                                        return (
                                            <button
                                                key={opt.value}
                                                type="button"
                                                onClick={() => setData('payment_method', opt.value)}
                                                className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                                                    active
                                                        ? 'border-primary bg-primary/10 text-primary'
                                                        : 'border-input bg-background text-muted-foreground hover:bg-muted'
                                                }`}
                                            >
                                                <Icon className="h-3.5 w-3.5" />
                                                {opt.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>

                            <div className="rounded-lg border border-emerald-200 bg-emerald-50/60 p-3 text-center dark:border-emerald-900 dark:bg-emerald-950/20">
                                <div className="text-xs text-muted-foreground">
                                    Total Uang Masuk (Kas POS)
                                </div>
                                <div className="mt-0.5 font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                    {formatCurrency(finalTotal)}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Otomatis mengubah status laptop menjadi <strong>Terjual</strong> &amp;
                                    mencatat Arus Kas.
                                </p>
                            </div>
                        </div>

                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setCompleteTarget(null)}
                                disabled={processing}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                Tandai Lunas &amp; Terjual
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>

            {/* AlertDialog Batalkan Booking */}
            <AlertDialog
                open={Boolean(cancelTarget)}
                onOpenChange={(o) => !o && setCancelTarget(null)}
            >
                <AlertDialogContent>
                    <AlertDialogHeader>
                        <AlertDialogTitle>Batalkan Pesanan Booking?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Booking <strong>{cancelTarget?.booking_number}</strong> atas nama{' '}
                            <strong>{cancelTarget?.customer_name}</strong> akan dibatalkan, dan status
                            laptop <strong>{cancelTarget?.product?.name}</strong> otomatis dikembalikan
                            menjadi <strong>Tersedia (Ready)</strong> di katalog publik.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Kembali</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleCancelBooking}
                            className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
                        >
                            Ya, Batalkan Booking
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
