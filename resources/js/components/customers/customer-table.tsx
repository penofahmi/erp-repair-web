import { Link } from '@inertiajs/react';
import {
    Eye,
    History,
    Laptop,
    MessageCircle,
    MoreHorizontal,
    Pencil,
    ShoppingBag,
    Star,
    Trash2,
    Wrench,
} from 'lucide-react';
import { useState } from 'react';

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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermission } from '@/hooks/use-permission';
import { formatIndonesianPhone } from '@/lib/utils';
import type { Customer } from '@/types/customer';
import type { PaginatedData } from '@/types/global';
import { CustomerAlert } from './customer-alert';

interface CustomerTableProps {
    customers: PaginatedData<Customer>;
    onViewDetail: (customer: Customer) => void;
    onEdit: (customer: Customer) => void;
}

export function CustomerTable({
    customers,
    onViewDetail,
    onEdit,
}: CustomerTableProps) {
    const { can } = usePermission();
    const canManage = can('customers.manage');
    const canDelete = can('customers.delete');

    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        type: 'delete' | null;
        customer: Customer | null;
    }>({ open: false, type: null, customer: null });

    const triggerAlert = (type: 'delete', customer: Customer) => {
        setAlertConfig({ open: true, type, customer });
    };

    return (
        <TooltipProvider>
            <Table>
                <TableHeader>
                    <TableRow className="bg-muted/50">
                        <TableHead className="w-[55px] text-center">No</TableHead>
                        <TableHead>Pelanggan</TableHead>
                        <TableHead>No. WhatsApp</TableHead>
                        <TableHead>Riwayat &amp; Perangkat</TableHead>
                        <TableHead>Kunjungan Terakhir</TableHead>
                        <TableHead className="w-[130px] text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {customers.data.length === 0 ? (
                        <TableRow>
                            <TableCell
                                colSpan={6}
                                className="py-10 text-center text-sm text-muted-foreground"
                            >
                                Tidak ada data pelanggan yang sesuai filter.
                            </TableCell>
                        </TableRow>
                    ) : (
                        customers.data.map((customer, idx) => {
                            const isLoyal = customer.service_orders_count >= 2;
                            const rawDigits = (customer.phone ?? '').replace(/\D/g, '');
                            const cleanPhone = rawDigits.startsWith('0')
                                ? `62${rawDigits.slice(1)}`
                                : rawDigits.startsWith('8')
                                  ? `62${rawDigits}`
                                  : rawDigits;
                            const waUrl = cleanPhone ? `https://wa.me/${cleanPhone}` : null;

                            return (
                                <TableRow key={customer.id}>
                                    <TableCell className="text-center text-sm text-muted-foreground">
                                        {(customers.current_page - 1) * customers.per_page + idx + 1}
                                    </TableCell>
                                    <TableCell className="max-w-[260px]">
                                        <div className="flex items-center gap-2">
                                            <button
                                                type="button"
                                                onClick={() => onViewDetail(customer)}
                                                className="truncate text-left text-sm font-medium text-foreground hover:text-primary hover:underline"
                                            >
                                                {customer.name}
                                            </button>
                                            {isLoyal && (
                                                <Badge
                                                    variant="outline"
                                                    className="shrink-0 border-amber-200 bg-amber-50 text-xs font-normal text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                                >
                                                    <Star className="mr-1 h-3 w-3 fill-amber-500 text-amber-500" />
                                                    Loyal
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="mt-0.5 truncate text-xs text-muted-foreground">
                                            {customer.address || 'Alamat belum diisi'}
                                        </div>
                                    </TableCell>
                                    <TableCell className="font-mono text-sm">
                                        {cleanPhone ? formatIndonesianPhone(cleanPhone) : '-'}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {customer.service_orders_count > 0 ? (
                                                <Badge variant="secondary" className="text-xs font-normal">
                                                    <Wrench className="mr-1 h-3 w-3 text-blue-600" />
                                                    {customer.service_orders_count} Servis
                                                </Badge>
                                            ) : (
                                                <span className="text-xs text-muted-foreground">
                                                    Belum servis
                                                </span>
                                            )}

                                            {customer.devices_count > 0 && (
                                                <Badge variant="outline" className="text-xs font-normal">
                                                    <Laptop className="mr-1 h-3 w-3 text-muted-foreground" />
                                                    {customer.devices_count} Unit
                                                </Badge>
                                            )}

                                            {customer.pos_transactions_count > 0 && (
                                                <Badge variant="outline" className="text-xs font-normal">
                                                    <ShoppingBag className="mr-1 h-3 w-3 text-purple-600" />
                                                    {customer.pos_transactions_count} POS
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="text-sm text-foreground">
                                            {customer.last_service_date}
                                        </div>
                                        <div className="text-xs text-muted-foreground">
                                            Daftar: {customer.created_at_formatted}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        {/* Rule of 2 + More Options (...) */}
                                        <div className="flex items-center justify-end gap-1">
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-blue-600 hover:bg-blue-50 hover:text-blue-700 dark:hover:bg-blue-950/40"
                                                        onClick={() => onViewDetail(customer)}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent className="text-xs">
                                                    Detail Profil &amp; Riwayat
                                                </TooltipContent>
                                            </Tooltip>

                                            {canManage && (
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                            onClick={() => onEdit(customer)}
                                                        >
                                                            <Pencil className="h-4 w-4" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-xs">
                                                        Edit Pelanggan
                                                    </TooltipContent>
                                                </Tooltip>
                                            )}

                                            <DropdownMenu>
                                                <DropdownMenuTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                    >
                                                        <MoreHorizontal className="h-4 w-4" />
                                                        <span className="sr-only">Aksi Lainnya</span>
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
                                                                Chat WhatsApp
                                                            </a>
                                                        </DropdownMenuItem>
                                                    )}

                                                    {customer.service_orders_count > 0 && cleanPhone && (
                                                        <DropdownMenuItem asChild>
                                                            <Link
                                                                href={`/services?search=${cleanPhone}`}
                                                                className="cursor-pointer"
                                                            >
                                                                <History className="mr-2 h-4 w-4 text-blue-600" />
                                                                Lihat Semua Servis
                                                            </Link>
                                                        </DropdownMenuItem>
                                                    )}

                                                    {canDelete && (
                                                        <>
                                                            <DropdownMenuSeparator />
                                                            <DropdownMenuItem
                                                                className="cursor-pointer text-destructive focus:text-destructive"
                                                                onClick={() =>
                                                                    triggerAlert('delete', customer)
                                                                }
                                                            >
                                                                <Trash2 className="mr-2 h-4 w-4" />
                                                                Hapus Pelanggan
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

            <Pagination
                links={customers.links}
                from={customers.from}
                to={customers.to}
                total={customers.total}
            />

            <CustomerAlert
                open={alertConfig.open}
                onOpenChange={(val) =>
                    !val && setAlertConfig((prev) => ({ ...prev, open: false }))
                }
                type={alertConfig.type}
                customer={alertConfig.customer}
            />
        </TooltipProvider>
    );
}
