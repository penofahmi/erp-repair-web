import { router, Link } from '@inertiajs/react';
import {
    Printer,
    Pencil,
    Send,
    Trash2,
    MessageSquare,
    FolderPen,
    MoreHorizontal,
    Clock,
    Wrench,
} from 'lucide-react';
import { toast } from 'sonner';
import { formatIndonesianPhone } from '@/lib/utils';
import { usePermission } from '@/hooks/use-permission';
import Pagination from '@/components/ui/pagination';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    Tooltip,
    TooltipContent,
    TooltipProvider,
    TooltipTrigger,
} from '@/components/ui/tooltip';
import type { PaginatedData } from '@/types/global';
import type { ServiceListItem } from '@/types/service';

interface ServiceTableProps {
    serviceOrders: PaginatedData<ServiceListItem>;
    onProcessClick: (service: ServiceListItem) => void;
    onChatClick: (service: ServiceListItem) => void;
    onDeleteClick: (service: ServiceListItem) => void;
    unreadChatPhones: string[];
}

export function ServiceTable({
    serviceOrders,
    onProcessClick,
    onChatClick,
    onDeleteClick,
    unreadChatPhones,
}: ServiceTableProps) {
    const { can } = usePermission();
    const canEditFull = can('services.edit_full');
    const canProcess = can('services.process');
    const canDelete = can('services.delete');
    const canChat = can('chat.manage');

    const handlePrint = (item: ServiceListItem) => {
        const isFinished = ['completed', 'taken'].includes(item.status);
        window.open(
            `/services/${item.id}/${isFinished ? 'print-receipt' : 'print-ticket'}`,
            '_blank',
        );
    };

    const handlePrintWaManual = (item: ServiceListItem) => {
        const toastId = toast.loading('Memicu sistem WA...');
        router.post(
            `/services/${item.id}/trigger-wa`,
            {},
            {
                preserveScroll: true,
                onFinish: () => toast.dismiss(toastId),
            },
        );
    };

    const formatCurrency = (value: string | number | null) => {
        if (!value || Number(value) === 0) return '-';
        return new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(Number(value));
    };

    const renderStatusBadge = (item: ServiceListItem) => {
        const { status, status_label } = item;

        const renderBadge = (classes: string) => (
            <Badge className={`${classes} shadow-none flex items-center justify-center whitespace-nowrap`}>
                {status_label}
            </Badge>
        );

        switch (status) {
            case 'waiting_checking':
                return renderBadge("border-pink-300 bg-pink-100 text-pink-700");
            case 'waiting_approval':
                return renderBadge("border-orange-300 bg-orange-100 text-orange-700");
            case 'approved':
                return renderBadge("border-indigo-300 bg-indigo-100 text-indigo-700");
            case 'in_progress':
                return renderBadge("border-blue-300 bg-blue-100 text-blue-700");
            case 'completed':
                return renderBadge("border-emerald-300 bg-emerald-100 text-emerald-700");
            case 'taken':
                return renderBadge("border-teal-300 bg-teal-100 text-teal-700");
            case 'returned':
                return renderBadge("border-rose-300 bg-rose-100 text-rose-700");
            case 'cancelled':
                return renderBadge("border-red-300 bg-red-100 text-red-700");
            default:
                return renderBadge("border-slate-300 bg-slate-100 text-slate-700");
        }
    };



    return (
        <TooltipProvider>
            <Table>
                <TableHeader>
                    <TableRow className="hover:bg-transparent">
                        <TableHead className="w-[60px] text-center font-bold">
                            No
                        </TableHead>
                        <TableHead className="font-bold whitespace-nowrap">
                            Nota
                        </TableHead>
                        <TableHead className="font-bold whitespace-nowrap">
                            Pelanggan
                        </TableHead>
                        <TableHead className="min-w-[200px] font-bold">
                            Perangkat
                        </TableHead>
                        <TableHead className="font-bold whitespace-nowrap">
                            Tagihan
                        </TableHead>
                        <TableHead className="text-center font-bold whitespace-nowrap">
                            Status
                        </TableHead>
                        <TableHead className="pr-4 text-right font-bold whitespace-nowrap">
                            Aksi
                        </TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {serviceOrders.data.length === 0 ? (
                        <TableRow>
                            <TableCell
                                colSpan={7}
                                className="py-8 text-center text-muted-foreground"
                            >
                                Tidak ada data servisan yang ditemukan.
                            </TableCell>
                        </TableRow>
                    ) : (
                        serviceOrders.data.map((item, index) => {
                            const rowNumber =
                                (serviceOrders.current_page - 1) *
                                    serviceOrders.per_page +
                                index +
                                1;
                            return (
                                <TableRow
                                    key={item.id}
                                    className="transition-colors hover:bg-muted/30"
                                >
                                    <TableCell className="text-center font-medium text-muted-foreground">
                                        {rowNumber}
                                    </TableCell>
                                    <TableCell className="py-3">
                                        <div className="font-mono text-sm font-bold text-primary">
                                            {item.order_number}
                                        </div>
                                        <div className="mt-0.5 text-xs text-muted-foreground">
                                            {item.created_at}
                                        </div>
                                        {!['completed', 'taken', 'cancelled', 'returned'].includes(item.status) &&
                                            (item.days_in_store ?? 0) >= 3 && (
                                                <Badge
                                                    variant="outline"
                                                    className={`mt-1 gap-1 text-xs font-medium shadow-none ${
                                                        (item.days_in_store ?? 0) >= 7
                                                            ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                                                            : 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                                    }`}
                                                >
                                                    <Clock className="h-3 w-3" />
                                                    {item.days_in_store} hari
                                                </Badge>
                                            )}
                                    </TableCell>
                                    <TableCell>
                                        <div className="text-sm font-bold">
                                            {item.customer_name}
                                        </div>
                                        <div className="font-mono text-xs text-muted-foreground">
                                            {item.customer_phone && item.customer_phone !== '-'
                                                ? formatIndonesianPhone(item.customer_phone)
                                                : '-'}
                                        </div>
                                    </TableCell>
                                    <TableCell className="max-w-[280px] py-3">
                                        <div className="flex flex-col gap-0.5">
                                            <div className="flex flex-wrap items-center gap-1.5">
                                                <div className="text-sm font-semibold text-foreground">
                                                    {item.device_name}
                                                </div>
                                                {item.complaint.includes(
                                                    'KLAIM GARANSI',
                                                ) && (
                                                    <Badge className="border-blue-300 bg-blue-100 px-1.5 py-0 text-xs text-blue-700 shadow-none">
                                                        Klaim Garansi
                                                    </Badge>
                                                )}
                                            </div>
                                        </div>
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <div
                                                    className={`mt-0.5 max-w-full cursor-help truncate text-xs ${item.complaint.includes('KLAIM GARANSI') ? 'font-medium text-blue-600' : 'text-muted-foreground'}`}
                                                >
                                                    {item.complaint}
                                                </div>
                                            </TooltipTrigger>
                                            <TooltipContent
                                                side="bottom"
                                                className="max-w-sm p-3 text-xs shadow-md"
                                            >
                                                <p className="leading-relaxed font-medium whitespace-pre-wrap">
                                                    {item.complaint}
                                                </p>
                                            </TooltipContent>
                                        </Tooltip>

                                        <div className="mt-1 flex flex-wrap items-center gap-2">
                                            {item.technician_name && (
                                                <span className="inline-flex items-center gap-1 text-xs text-muted-foreground">
                                                    <Wrench className="h-3 w-3 text-blue-500" />
                                                    {item.technician_name}
                                                </span>
                                            )}
                                            {!['completed', 'taken', 'cancelled', 'returned'].includes(item.status) &&
                                                (item.is_unit_left_at_store == false ||
                                                    (item.is_unit_left_at_store as any) == 0 ||
                                                    (item.is_unit_left_at_store as any) === '0') && (
                                                    <span className="text-xs font-semibold text-orange-600 dark:text-orange-400">
                                                        • Dibawa Pulang
                                                    </span>
                                                )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="min-w-[210px] py-3 align-top">
                                        <div className="flex flex-col gap-1.5 px-1 text-xs">
                                            {!['cancelled', 'returned'].includes(item.status) && (
                                                <div className="flex items-center justify-between gap-4">
                                                    <span className="text-muted-foreground">
                                                        Estimasi:
                                                    </span>
                                                    <span className="font-mono text-foreground">
                                                        {formatCurrency(
                                                            item.financials?.estimated,
                                                        )}
                                                    </span>
                                                </div>
                                            )}

                                            {Number(item.financials?.final) > 0 && (
                                                <div className="flex items-center justify-between gap-4">
                                                    <span className="text-muted-foreground">
                                                        {['cancelled', 'returned'].includes(item.status)
                                                            ? 'Biaya Cek:'
                                                            : 'Biaya Akhir:'}
                                                    </span>
                                                    <span className="font-mono font-semibold text-foreground">
                                                        {formatCurrency(
                                                            item.financials?.final,
                                                        )}
                                                    </span>
                                                </div>
                                            )}

                                            {Number(item.financials?.dp) > 0 && (
                                                <div className="flex items-center justify-between gap-4">
                                                    <span className="text-muted-foreground">
                                                        Uang Muka:
                                                    </span>
                                                    <span className="font-mono text-blue-600 dark:text-blue-400">
                                                        {formatCurrency(item.financials?.dp)}
                                                    </span>
                                                </div>
                                            )}

                                            {Number(item.financials?.refund) > 0 && (
                                                <div className="flex items-center justify-between gap-4">
                                                    <span className="text-muted-foreground">
                                                        Refund DP:
                                                    </span>
                                                    <span className="font-mono text-rose-600 dark:text-rose-400">
                                                        -{formatCurrency(Number(item.financials?.refund ?? 0))}
                                                    </span>
                                                </div>
                                            )}

                                            <div className="mt-0.5 flex items-center justify-between gap-4 border-t border-border/50 pt-1.5">
                                                {item.status === 'taken' ? (
                                                    <>
                                                        <span className="font-semibold text-muted-foreground">
                                                            Pembayaran:
                                                        </span>
                                                        <Badge
                                                            variant="outline"
                                                            className="border-emerald-200 bg-emerald-50 px-2 py-0 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                        >
                                                            LUNAS
                                                        </Badge>
                                                    </>
                                                ) : item.status === 'returned' ? (
                                                    <>
                                                        <span className="font-semibold text-muted-foreground">
                                                            Status:
                                                        </span>
                                                        <span className="font-semibold text-muted-foreground">
                                                            Selesai Batal
                                                        </span>
                                                    </>
                                                ) : (
                                                    <>
                                                        <span className="font-semibold text-foreground">
                                                            Sisa:
                                                        </span>
                                                        <div className="flex items-center gap-1.5">
                                                            {item.financials?.is_paid && (
                                                                <Badge
                                                                    variant="outline"
                                                                    className="border-emerald-200 bg-emerald-50 px-1.5 py-0 text-xs font-bold text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                                                                >
                                                                    LUNAS
                                                                </Badge>
                                                            )}
                                                            <span
                                                                className={`font-mono font-bold ${
                                                                    (item.financials?.remaining ?? 0) > 0
                                                                        ? 'text-amber-600 dark:text-amber-400'
                                                                        : 'text-emerald-600 dark:text-emerald-400'
                                                                }`}
                                                            >
                                                                {formatCurrency(
                                                                    item.financials?.remaining,
                                                                )}
                                                            </span>
                                                        </div>
                                                    </>
                                                )}
                                            </div>
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center align-middle">
                                        <div className="flex flex-col items-center justify-center gap-1.5 w-[140px] mx-auto">
                                            {renderStatusBadge(item)}
                                        </div>
                                    </TableCell>
                                    <TableCell className="py-3 pr-4 text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            {canChat && (
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="relative h-8 w-8 text-emerald-600"
                                                            onClick={() =>
                                                                onChatClick(item)
                                                            }
                                                        >
                                                            <MessageSquare className="h-4 w-4" />
                                                            {unreadChatPhones.includes(
                                                                item.customer_phone,
                                                            ) && (
                                                                <span className="absolute top-1 right-1 h-2 w-2 animate-pulse rounded-full border border-background bg-red-500" />
                                                            )}
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-xs">
                                                        Live Chat WA
                                                    </TooltipContent>
                                                </Tooltip>
                                            )}

                                            {canProcess && (
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            variant="ghost"
                                                            size="icon"
                                                            className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                                                            onClick={() => onProcessClick(item)}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-xs">Proses Operasional</TooltipContent>
                                                </Tooltip>
                                            )}

                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button variant="ghost" size="icon" className="h-8 w-8 text-slate-500">
                                                        <MoreHorizontal className="h-4 w-4" />
                                                    </Button>
                                                </DropdownMenuTrigger>
                                                <DropdownMenuContent align="end" className="w-48">
                                                    <DropdownMenuItem onClick={() => handlePrint(item)}>
                                                        <Printer className="mr-2 h-4 w-4 text-slate-500" />
                                                        Cetak Dokumen
                                                    </DropdownMenuItem>
                                                    
                                                    {canEditFull && (
                                                        <DropdownMenuItem asChild>
                                                            <Link href={`/services/${item.id}`} className="flex cursor-pointer items-center w-full">
                                                                <FolderPen className="mr-2 h-4 w-4 text-slate-500" />
                                                                Lihat/Edit Lengkap
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}

                                                    {canProcess && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem onClick={() => handlePrintWaManual(item)}>
                                                                <Send className="mr-2 h-4 w-4 text-emerald-600" />
                                                                Kirim Update WA
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}

                                                    {canDelete && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem onClick={() => onDeleteClick(item)} className="text-destructive focus:text-destructive focus:bg-destructive/10">
                                                                <Trash2 className="mr-2 h-4 w-4" />
                                                                Buang ke Sampah
                                                            </DropdownMenuItem>
                                                        </>
                                                    )}
                                                </DropdownMenuContent>
                                            </DropdownMenu>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })
                    )}
                </TableBody>
            </Table>

            {/* MEMANGGIL PAGINATION GLOBAL */}
            <Pagination
                links={serviceOrders.links}
                from={serviceOrders.from}
                to={serviceOrders.to}
                total={serviceOrders.total}
            />
        </TooltipProvider>
    );
}
