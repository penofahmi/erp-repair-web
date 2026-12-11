import { router } from '@inertiajs/react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
    ArrowDownRight,
    ArrowUpRight,
    Banknote,
    CreditCard,
    FileText,
    Lock,
    Pencil,
    QrCode,
    Trash2,
    Wallet,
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
import Pagination from '@/components/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermission } from '@/hooks/use-permission';
import type { CashflowTransaction } from '@/types/finance';
import type { PaginatedData } from '@/types/global';

interface CashflowTableProps {
    transactions: PaginatedData<CashflowTransaction>;
    onEditManual: (tx: CashflowTransaction) => void;
}

const getCategoryBadge = (category: string) => {
    switch (category) {
        case 'dp_servis':
            return {
                label: 'DP Servis',
                className: 'bg-blue-50 text-blue-700 border-blue-200 dark:bg-blue-950/40 dark:text-blue-300 dark:border-blue-800',
            };
        case 'pelunasan_servis':
            return {
                label: 'Pelunasan Servis',
                className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800',
            };
        case 'pengembalian_dana':
            return {
                label: 'Refund Pelanggan',
                className: 'bg-rose-50 text-rose-700 border-rose-200 dark:bg-rose-950/40 dark:text-rose-300 dark:border-rose-800',
            };
        case 'biaya_pengecekan':
            return {
                label: 'Biaya Cek',
                className: 'bg-amber-50 text-amber-700 border-amber-200 dark:bg-amber-950/40 dark:text-amber-300 dark:border-amber-800',
            };
        case 'penjualan_kasir':
            return {
                label: 'Penjualan POS',
                className: 'bg-purple-50 text-purple-700 border-purple-200 dark:bg-purple-950/40 dark:text-purple-300 dark:border-purple-800',
            };
        case 'pembelian_bekas':
            return {
                label: 'Beli Laptop Bekas',
                className: 'bg-indigo-50 text-indigo-700 border-indigo-200 dark:bg-indigo-950/40 dark:text-indigo-300 dark:border-indigo-800',
            };
        case 'pembelian_stok_sparepart':
            return {
                label: 'Stok Sparepart',
                className: 'bg-orange-50 text-orange-700 border-orange-200 dark:bg-orange-950/40 dark:text-orange-300 dark:border-orange-800',
            };
        case 'operasional_toko':
            return {
                label: 'Operasional Toko',
                className: 'bg-slate-100 text-slate-700 border-slate-300 dark:bg-slate-800 dark:text-slate-300 dark:border-slate-700',
            };
        case 'pendapatan_lain':
            return {
                label: 'Pendapatan Lain',
                className: 'bg-teal-50 text-teal-700 border-teal-200 dark:bg-teal-950/40 dark:text-teal-300 dark:border-teal-800',
            };
        default:
            return {
                label: String(category).replace(/_/g, ' '),
                className: 'bg-muted text-muted-foreground border-border',
            };
    }
};

const getPaymentMethodBadge = (method: string) => {
    switch (method) {
        case 'transfer':
            return { label: 'Transfer', Icon: CreditCard, className: 'bg-sky-50 text-sky-700 border-sky-200 dark:bg-sky-950/40 dark:text-sky-300 dark:border-sky-800' };
        case 'qris':
            return { label: 'QRIS', Icon: QrCode, className: 'bg-violet-50 text-violet-700 border-violet-200 dark:bg-violet-950/40 dark:text-violet-300 dark:border-violet-800' };
        case 'cash':
        default:
            return { label: 'Tunai', Icon: Banknote, className: 'bg-emerald-50 text-emerald-700 border-emerald-200 dark:bg-emerald-950/40 dark:text-emerald-300 dark:border-emerald-800' };
    }
};

export function CashflowTable({ transactions, onEditManual }: CashflowTableProps) {
    const { can } = usePermission();
    const canManageCashflow = can('finance.cashflow.manage');
    const canViewServices = can('services.view');

    const [deleteTarget, setDeleteTarget] = useState<CashflowTransaction | null>(null);

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(amount);

    const handleConfirmDelete = () => {
        if (!deleteTarget) return;
        router.delete(`/finance/cashflow/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => setDeleteTarget(null),
        });
    };

    return (
        <TooltipProvider>
            <div className="w-full overflow-x-auto">
                <Table>
                    <TableHeader>
                        <TableRow className="bg-muted/50">
                            <TableHead>Tanggal</TableHead>
                            <TableHead>Tipe</TableHead>
                            <TableHead>Kategori</TableHead>
                            <TableHead>Metode</TableHead>
                            <TableHead>Keterangan</TableHead>
                            <TableHead>Petugas</TableHead>
                            <TableHead className="text-right">Nominal</TableHead>
                            <TableHead className="text-right">Aksi</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {transactions.data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                                    <div className="flex flex-col items-center justify-center">
                                        <Wallet className="h-10 w-10 mb-2 opacity-20" />
                                        <span className="text-sm">Tidak ada transaksi kas yang cocok dengan filter ini.</span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            transactions.data.map((item) => {
                                const catBadge = getCategoryBadge(item.category);
                                const payBadge = getPaymentMethodBadge(item.payment_method);
                                const PayIcon = payBadge.Icon;

                                return (
                                    <TableRow key={item.id} className="hover:bg-muted/30">
                                        <TableCell className="whitespace-nowrap text-sm">
                                            {format(new Date(item.transaction_date), 'dd MMM yyyy, HH:mm', { locale: id })}
                                        </TableCell>
                                        <TableCell>
                                            {item.type === 'income' ? (
                                                <Badge variant="outline" className="bg-emerald-50 text-emerald-600 border-emerald-200 text-xs">
                                                    <ArrowUpRight className="w-3 h-3 mr-1" /> Masuk
                                                </Badge>
                                            ) : (
                                                <Badge variant="outline" className="bg-red-50 text-red-600 border-red-200 text-xs">
                                                    <ArrowDownRight className="w-3 h-3 mr-1" /> Keluar
                                                </Badge>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={`font-semibold text-xs ${catBadge.className}`}>
                                                {catBadge.label}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="outline" className={`text-xs font-medium ${payBadge.className}`}>
                                                <PayIcon className="w-3 h-3 mr-1" /> {payBadge.label}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="max-w-[260px]">
                                            <div className="truncate text-sm text-foreground" title={item.notes || ''}>
                                                {item.notes || '-'}
                                            </div>
                                            <div className="text-xs text-muted-foreground mt-0.5">
                                                {item.is_manual ? 'Input Manual' : 'Otomatis Sistem'}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-sm text-muted-foreground whitespace-nowrap">
                                            {item.user_name || 'Sistem'}
                                        </TableCell>
                                        <TableCell
                                            className={`text-right font-mono font-semibold text-sm whitespace-nowrap ${
                                                item.type === 'income' ? 'text-emerald-600' : 'text-red-600'
                                            }`}
                                        >
                                            {item.type === 'income' ? '+' : '-'}
                                            {formatCurrency(item.amount)}
                                        </TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                {item.is_manual && canManageCashflow ? (
                                                    <>
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <Button
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                                                    onClick={() => onEditManual(item)}
                                                                >
                                                                    <Pencil className="h-4 w-4" />
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent className="text-xs">Edit Transaksi Manual</TooltipContent>
                                                        </Tooltip>

                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <Button
                                                                    size="icon"
                                                                    variant="ghost"
                                                                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                                    onClick={() => setDeleteTarget(item)}
                                                                >
                                                                    <Trash2 className="h-4 w-4" />
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent className="text-xs">Hapus Transaksi Manual</TooltipContent>
                                                        </Tooltip>
                                                    </>
                                                ) : item.service_order_number && canViewServices ? (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-slate-500"
                                                                onClick={() =>
                                                                    router.get(`/services?search=${item.service_order_number}`)
                                                                }
                                                            >
                                                                <FileText className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Lacak Nota {item.service_order_number}
                                                        </TooltipContent>
                                                    </Tooltip>
                                                ) : (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <span className="inline-flex h-8 w-8 items-center justify-center text-muted-foreground/50">
                                                                <Lock className="h-3.5 w-3.5" />
                                                            </span>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            {item.is_manual
                                                                ? 'Membutuhkan izin Kelola Arus Kas untuk edit/hapus'
                                                                : 'Terkunci — transaksi otomatis dari modul asal'}
                                                        </TooltipContent>
                                                    </Tooltip>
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
                    links={transactions.links}
                    from={transactions.from}
                    to={transactions.to}
                    total={transactions.total}
                    perPage={transactions.per_page}
                />
            </div>

            <AlertDialog open={Boolean(deleteTarget)} onOpenChange={(open) => !open && setDeleteTarget(null)}>
                <AlertDialogContent className="rounded-xl border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Transaksi Manual?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Transaksi <strong>{deleteTarget?.notes}</strong> senilai{' '}
                            <strong>{deleteTarget ? formatCurrency(deleteTarget.amount) : ''}</strong> akan dihapus permanen dari Buku Kas.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmDelete}
                            className="bg-destructive text-white hover:bg-destructive/90"
                        >
                            Ya, Hapus
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </TooltipProvider>
    );
}
