import { router } from '@inertiajs/react';
import {
    Ban,
    Banknote,
    CalendarPlus,
    Eye,
    FileText,
    MoreHorizontal,
    RotateCcw,
    ShieldAlert,
    ShoppingBag,
    Wrench,
} from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Pagination from '@/components/ui/pagination';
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
import { usePermission } from '@/hooks/use-permission';
import { formatIndonesianPhone } from '@/lib/utils';
import type {
    PaginatedWarranties,
    WarrantyActionType,
    WarrantyListItem,
} from '@/types/warranty';

interface WarrantyTableProps {
    warranties: PaginatedWarranties;
    onViewDetail: (warranty: WarrantyListItem) => void;
    onActionClick: (warranty: WarrantyListItem, type: WarrantyActionType) => void;
}

export function WarrantyTable({
    warranties,
    onViewDetail,
    onActionClick,
}: WarrantyTableProps) {
    const { can } = usePermission();
    const canClaim = can('warranties.claim');
    const canRefund = can('warranties.refund');
    const canManage = can('warranties.manage');
    const canViewService = can('services.view');

    const renderSourceBadge = (item: WarrantyListItem) => {
        if (item.source_type === 'pos') {
            return (
                <Badge
                    variant="outline"
                    className="gap-1 border-violet-200 bg-violet-50 text-violet-700 shadow-none dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300"
                >
                    <ShoppingBag className="h-3 w-3" />
                    Penjualan
                </Badge>
            );
        }

        return (
            <Badge
                variant="outline"
                className="gap-1 border-sky-200 bg-sky-50 text-sky-700 shadow-none dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
            >
                <Wrench className="h-3 w-3" />
                Servis
            </Badge>
        );
    };

    const renderStatusBadge = (status: string, claimCount: number) => {
        const claimBadge =
            claimCount > 0 ? (
                <span className="ml-1 text-xs font-bold">({claimCount}x Klaim)</span>
            ) : null;

        switch (status) {
            case 'active':
                return (
                    <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700 shadow-none dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                        Aktif {claimBadge}
                    </Badge>
                );
            case 'expired':
                return (
                    <Badge variant="secondary" className="text-muted-foreground shadow-none">
                        Kedaluwarsa {claimBadge}
                    </Badge>
                );
            case 'void':
                return (
                    <Badge
                        variant="outline"
                        className="border-rose-200 bg-rose-50 text-rose-700 shadow-none dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                        Hangus
                    </Badge>
                );
            default:
                return <Badge variant="outline">{status}</Badge>;
        }
    };

    const renderRemainingText = (item: WarrantyListItem) => {
        if (item.status === 'void') {
            return (
                <div
                    className="mt-0.5 line-clamp-1 max-w-[190px] text-xs text-rose-600 dark:text-rose-400"
                    title={item.notes ?? ''}
                >
                    {item.notes ? `Alasan: ${item.notes}` : 'Dihanguskan admin'}
                </div>
            );
        }
        if (item.status === 'expired' || item.days_remaining < 0) {
            return (
                <div className="mt-0.5 text-xs text-muted-foreground">
                    Lewat {Math.abs(item.days_remaining)} hari
                </div>
            );
        }
        if (item.days_remaining === 0) {
            return (
                <div className="mt-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                    Berakhir hari ini
                </div>
            );
        }
        if (item.days_remaining <= 7) {
            return (
                <div className="mt-0.5 text-xs font-medium text-amber-600 dark:text-amber-400">
                    Sisa {item.days_remaining} hari lagi
                </div>
            );
        }
        return (
            <div className="mt-0.5 text-xs text-emerald-600 dark:text-emerald-400">
                Sisa {item.days_remaining} hari
            </div>
        );
    };

    const goToService = (item: WarrantyListItem) => {
        if (item.service_order_id && canViewService) {
            router.get(`/services/${item.service_order_id}`);
        } else if (item.order_number && item.order_number.startsWith('SRV-') && canViewService) {
            router.get(`/services?search=${item.order_number}`);
        }
    };

    return (
        <TooltipProvider>
            <div className="flex h-full w-full flex-col">
                <div className="w-full overflow-x-auto">
                    <Table className="w-full border-collapse">
                        <TableHeader>
                            <TableRow className="bg-muted/50">
                                <TableHead className="w-[50px] text-center">No</TableHead>
                                <TableHead className="whitespace-nowrap">Kode Garansi</TableHead>
                                <TableHead className="whitespace-nowrap">Jenis</TableHead>
                                <TableHead className="whitespace-nowrap">Pelanggan</TableHead>
                                <TableHead className="whitespace-nowrap">Perangkat / Barang</TableHead>
                                <TableHead className="whitespace-nowrap">Masa Berlaku</TableHead>
                                <TableHead className="text-center whitespace-nowrap">Status</TableHead>
                                <TableHead className="w-[125px] pr-4 text-right">Aksi</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {warranties.data.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={8}
                                        className="py-10 text-center text-sm text-muted-foreground"
                                    >
                                        Tidak ada data garansi yang cocok dengan filter.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                warranties.data.map((item, index) => {
                                    const rowNumber =
                                        (warranties.current_page - 1) * warranties.per_page +
                                        index +
                                        1;
                                    const isActive = item.status === 'active';
                                    const isService = item.source_type === 'service';
                                    const isVoid = item.status === 'void';
                                    const canReactivate = isVoid && canManage && item.days_remaining >= 0;

                                    return (
                                        <TableRow key={item.id} className="hover:bg-muted/30">
                                            <TableCell className="text-center text-sm text-muted-foreground">
                                                {rowNumber}
                                            </TableCell>
                                            <TableCell className="py-2.5">
                                                <button
                                                    type="button"
                                                    onClick={() => onViewDetail(item)}
                                                    className="font-mono text-sm font-bold text-emerald-600 hover:underline dark:text-emerald-400"
                                                >
                                                    {item.warranty_code}
                                                </button>
                                                {isService && canViewService ? (
                                                    <div>
                                                        <button
                                                            type="button"
                                                            onClick={() => goToService(item)}
                                                            className="mt-0.5 font-mono text-xs text-muted-foreground hover:text-primary hover:underline"
                                                        >
                                                            Nota: {item.order_number}
                                                        </button>
                                                    </div>
                                                ) : (
                                                    <div className="mt-0.5 font-mono text-xs text-muted-foreground">
                                                        {isService ? 'Nota' : 'Struk POS'}: {item.order_number}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell>{renderSourceBadge(item)}</TableCell>
                                            <TableCell>
                                                <div className="text-sm font-medium text-foreground">
                                                    {item.customer_name}
                                                </div>
                                                <div className="font-mono text-xs text-muted-foreground">
                                                    {item.customer_phone && item.customer_phone !== '-'
                                                        ? formatIndonesianPhone(item.customer_phone)
                                                        : '-'}
                                                </div>
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-sm font-medium text-foreground">
                                                    {item.device_name}
                                                </div>
                                                {item.device_serial && (
                                                    <div className="font-mono text-xs text-muted-foreground">
                                                        S/N: {item.device_serial}
                                                    </div>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <div className="text-xs font-medium text-foreground">
                                                    {item.start_date} – {item.end_date}
                                                </div>
                                                {renderRemainingText(item)}
                                            </TableCell>
                                            <TableCell className="text-center">
                                                {renderStatusBadge(item.status, item.claim_count)}
                                            </TableCell>
                                            <TableCell className="pr-4 text-right">
                                                <div className="flex items-center justify-end gap-1">
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                                onClick={() => onViewDetail(item)}
                                                                aria-label="Detail Kartu Garansi"
                                                            >
                                                                <Eye className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Detail Kartu Garansi
                                                        </TooltipContent>
                                                    </Tooltip>

                                                    {isActive && canClaim && (
                                                        <Tooltip>
                                                            <TooltipTrigger asChild>
                                                                <Button
                                                                    type="button"
                                                                    variant="ghost"
                                                                    size="icon"
                                                                    className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                                                                    onClick={() =>
                                                                        onActionClick(item, 'claim')
                                                                    }
                                                                    aria-label="Klaim Garansi"
                                                                >
                                                                    <ShieldAlert className="h-4 w-4" />
                                                                </Button>
                                                            </TooltipTrigger>
                                                            <TooltipContent className="text-xs">
                                                                Klaim Garansi
                                                            </TooltipContent>
                                                        </Tooltip>
                                                    )}

                                                    <DropdownMenu>
                                                        <DropdownMenuTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                variant="ghost"
                                                                size="icon"
                                                                className="h-8 w-8 text-muted-foreground"
                                                                aria-label="Menu Aksi Garansi"
                                                            >
                                                                <MoreHorizontal className="h-4 w-4" />
                                                            </Button>
                                                        </DropdownMenuTrigger>
                                                        <DropdownMenuContent
                                                            align="end"
                                                            className="w-52"
                                                        >
                                                            <DropdownMenuItem
                                                                className="cursor-pointer"
                                                                onClick={() => onViewDetail(item)}
                                                            >
                                                                <Eye className="mr-2 h-4 w-4 text-muted-foreground" />
                                                                <span>Detail Kartu Garansi</span>
                                                            </DropdownMenuItem>

                                                            {isService && canViewService && (
                                                                <DropdownMenuItem
                                                                    className="cursor-pointer"
                                                                    onClick={() => goToService(item)}
                                                                >
                                                                    <FileText className="mr-2 h-4 w-4 text-muted-foreground" />
                                                                    <span>Lacak Nota Servis</span>
                                                                </DropdownMenuItem>
                                                            )}

                                                            {isActive && canClaim && (
                                                                <DropdownMenuItem
                                                                    className="cursor-pointer text-blue-600 focus:bg-blue-50 focus:text-blue-700 dark:text-blue-400 dark:focus:bg-blue-950/40"
                                                                    onClick={() =>
                                                                        onActionClick(item, 'claim')
                                                                    }
                                                                >
                                                                    <ShieldAlert className="mr-2 h-4 w-4" />
                                                                    <span>Klaim Garansi</span>
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canManage && (
                                                                <DropdownMenuItem
                                                                    className="cursor-pointer"
                                                                    onClick={() =>
                                                                        onActionClick(item, 'extend')
                                                                    }
                                                                >
                                                                    <CalendarPlus className="mr-2 h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                                                    <span>Perpanjang Garansi</span>
                                                                </DropdownMenuItem>
                                                            )}

                                                            {canReactivate && (
                                                                <DropdownMenuItem
                                                                    className="cursor-pointer text-emerald-700 focus:bg-emerald-50 focus:text-emerald-800 dark:text-emerald-400 dark:focus:bg-emerald-950/40"
                                                                    onClick={() =>
                                                                        onActionClick(item, 'reactivate')
                                                                    }
                                                                >
                                                                    <RotateCcw className="mr-2 h-4 w-4" />
                                                                    <span>Aktifkan Kembali</span>
                                                                </DropdownMenuItem>
                                                            )}

                                                            {isActive &&
                                                                canRefund &&
                                                                (item.refundable_amount ?? 0) > 0 && (
                                                                    <DropdownMenuItem
                                                                        className="cursor-pointer text-amber-700 focus:bg-amber-50 focus:text-amber-800 dark:text-amber-400 dark:focus:bg-amber-950/40"
                                                                        onClick={() =>
                                                                            onActionClick(
                                                                                item,
                                                                                'refund',
                                                                            )
                                                                        }
                                                                    >
                                                                        <Banknote className="mr-2 h-4 w-4" />
                                                                        <span>Refund Garansi</span>
                                                                    </DropdownMenuItem>
                                                                )}

                                                            {isActive && canManage && (
                                                                <>
                                                                    <DropdownMenuSeparator />
                                                                    <DropdownMenuItem
                                                                        onClick={() =>
                                                                            onActionClick(
                                                                                item,
                                                                                'void',
                                                                            )
                                                                        }
                                                                        className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                    >
                                                                        <Ban className="mr-2 h-4 w-4" />
                                                                        <span>Hanguskan</span>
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
                </div>

                <Pagination
                    links={warranties.links}
                    from={warranties.from}
                    to={warranties.to}
                    total={warranties.total}
                />
            </div>
        </TooltipProvider>
    );
}
