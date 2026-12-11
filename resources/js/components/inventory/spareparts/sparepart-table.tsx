import {
    AlertTriangle,
    Pencil,
    ShoppingBag,
    SlidersHorizontal,
    Trash2,
    Wrench,
} from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import Pagination from '@/components/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermission } from '@/hooks/use-permission';
import type { PaginatedData } from '@/types/global';
import type { SparePart } from '@/types/sparepart';
import { SparepartAlert } from './sparepart-alert';
import { SparepartForm } from './sparepart-form';
import { SparepartOpnameModal } from './sparepart-opname-modal';

export function SparepartTable({ spareparts }: { spareparts: PaginatedData<SparePart> }) {
    const { can } = usePermission();
    const canViewCostPrice = can('inventory.view_cost_price');
    const canManage = can('inventory.spareparts.manage');
    const canAdjustStock = can('inventory.spareparts.adjust_stock');
    const canDelete = can('inventory.spareparts.delete');
    const hasAnyAction = canManage || canAdjustStock || canDelete;

    const [editPart, setEditPart] = useState<SparePart | null>(null);
    const [opnamePart, setOpnamePart] = useState<SparePart | null>(null);
    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        type: 'delete' | null;
        part: SparePart | null;
    }>({ open: false, type: null, part: null });

    const triggerAlert = (type: typeof alertConfig.type, part: SparePart) => {
        setAlertConfig({ open: true, type, part });
    };

    const formatRupiah = (angka: string | number | null) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(Number(angka ?? 0));

    const renderStockBadge = (part: SparePart) => {
        if (part.stock < 0) {
            return (
                <Badge className="bg-rose-600 text-white hover:bg-rose-700">
                    <AlertTriangle className="mr-1 h-3 w-3" />
                    Minus ({part.stock})
                </Badge>
            );
        }
        if (part.stock === 0) {
            if (part.is_always_indent) {
                return (
                    <Badge
                        variant="outline"
                        className="border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300"
                    >
                        Pre-Order (0)
                    </Badge>
                );
            }
            return (
                <Badge
                    variant="outline"
                    className="border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                >
                    Habis (0)
                </Badge>
            );
        }
        if (part.stock <= 5) {
            return (
                <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                >
                    Menipis ({part.stock})
                </Badge>
            );
        }
        return (
            <Badge
                variant="outline"
                className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
            >
                {part.stock} Pcs
            </Badge>
        );
    };

    const colSpan = 5 + (canViewCostPrice ? 1 : 0) + (hasAnyAction ? 1 : 0);

    return (
        <TooltipProvider>
            <Table>
                <TableHeader>
                    <TableRow className="bg-muted/50">
                        <TableHead className="w-[55px] text-center">No</TableHead>
                        <TableHead>Informasi Barang</TableHead>
                        {canViewCostPrice && <TableHead>Harga Modal</TableHead>}
                        <TableHead>Harga Jual</TableHead>
                        <TableHead>Terpakai</TableHead>
                        <TableHead className="text-center">Sisa Stok</TableHead>
                        {hasAnyAction && <TableHead className="w-[120px] text-right">Aksi</TableHead>}
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {spareparts.data.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={colSpan} className="py-10 text-center text-sm text-muted-foreground">
                                Tidak ada data sparepart yang sesuai filter.
                            </TableCell>
                        </TableRow>
                    ) : (
                        spareparts.data.map((part, index) => {
                            const serviceCount = part.service_orders_count ?? 0;
                            const posCount = part.pos_transaction_items_count ?? 0;

                            return (
                                <TableRow key={part.id}>
                                    <TableCell className="text-center text-sm text-muted-foreground">
                                        {(spareparts.current_page - 1) * spareparts.per_page + index + 1}
                                    </TableCell>
                                    <TableCell>
                                        <div className="text-sm font-medium text-foreground">{part.name}</div>
                                        <div className="mt-1 flex items-center gap-2">
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {part.sku || 'Tanpa SKU'}
                                            </span>
                                            {part.is_always_indent && (
                                                <Badge
                                                    variant="outline"
                                                    className="border-orange-200 bg-orange-50 text-xs font-normal text-orange-700 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300"
                                                >
                                                    Inden
                                                </Badge>
                                            )}
                                        </div>
                                    </TableCell>
                                    {canViewCostPrice && (
                                        <TableCell>
                                            <div className="font-mono text-sm text-foreground">
                                                {formatRupiah(part.purchase_price)}
                                            </div>
                                        </TableCell>
                                    )}
                                    <TableCell>
                                        <div className="font-mono text-sm font-semibold text-blue-600 dark:text-blue-400">
                                            {formatRupiah(part.selling_price)}
                                        </div>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {serviceCount > 0 && (
                                                <Badge variant="secondary" className="text-xs font-normal">
                                                    <Wrench className="mr-1 h-3 w-3 text-blue-600" />
                                                    {serviceCount} Servis
                                                </Badge>
                                            )}
                                            {posCount > 0 && (
                                                <Badge variant="outline" className="text-xs font-normal">
                                                    <ShoppingBag className="mr-1 h-3 w-3 text-purple-600" />
                                                    {posCount} POS
                                                </Badge>
                                            )}
                                            {serviceCount === 0 && posCount === 0 && (
                                                <span className="text-xs text-muted-foreground">—</span>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center">{renderStockBadge(part)}</TableCell>
                                    {hasAnyAction && (
                                        <TableCell className="text-right">
                                            <div className="flex items-center justify-end gap-1">
                                                {canManage && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                                                onClick={() => setEditPart(part)}
                                                            >
                                                                <Pencil className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">Edit Data</TooltipContent>
                                                    </Tooltip>
                                                )}

                                                {canAdjustStock && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-amber-600 hover:bg-amber-50 dark:hover:bg-amber-950/40"
                                                                onClick={() => setOpnamePart(part)}
                                                            >
                                                                <SlidersHorizontal className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Stock Opname (Sesuaikan Stok)
                                                        </TooltipContent>
                                                    </Tooltip>
                                                )}

                                                {canDelete && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                                onClick={() => triggerAlert('delete', part)}
                                                            >
                                                                <Trash2 className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Hapus Barang
                                                        </TooltipContent>
                                                    </Tooltip>
                                                )}
                                            </div>
                                        </TableCell>
                                    )}
                                </TableRow>
                            );
                        })
                    )}
                </TableBody>
            </Table>

            <Pagination
                links={spareparts.links}
                from={spareparts.from}
                to={spareparts.to}
                total={spareparts.total}
            />

            <Dialog open={Boolean(editPart)} onOpenChange={(val) => !val && setEditPart(null)}>
                <DialogContent>
                    <DialogHeader>
                        <DialogTitle>Edit Data Sparepart</DialogTitle>
                    </DialogHeader>
                    {editPart && <SparepartForm part={editPart} onSuccess={() => setEditPart(null)} />}
                </DialogContent>
            </Dialog>

            <SparepartOpnameModal
                open={Boolean(opnamePart)}
                onOpenChange={(val) => !val && setOpnamePart(null)}
                part={opnamePart}
            />

            <SparepartAlert
                open={alertConfig.open}
                onOpenChange={(val) => setAlertConfig((prev) => ({ ...prev, open: val }))}
                type={alertConfig.type}
                part={alertConfig.part}
            />
        </TooltipProvider>
    );
}
