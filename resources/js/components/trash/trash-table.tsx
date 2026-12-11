import { RefreshCcw, Trash2 } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import Pagination from '@/components/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import type { PaginatedData } from '@/types/global';
import type { TrashItem } from '@/types/trash';
import { TrashAlert } from './trash-alert';

interface Props {
    trashItems: PaginatedData<TrashItem>;
}

const getCategoryBadgeClass = (type: string) => {
    switch (type) {
        case 'pegawai':
            return 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300';
        case 'customer':
            return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300';
        case 'servis':
            return 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300';
        case 'product':
            return 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300';
        case 'sparepart':
            return 'border-orange-200 bg-orange-50 text-orange-700 dark:border-orange-800 dark:bg-orange-950/40 dark:text-orange-300';
        default:
            return 'bg-muted text-muted-foreground';
    }
};

export function TrashTable({ trashItems }: Props) {
    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        action: 'restore' | 'force_delete' | null;
        item: TrashItem | null;
    }>({ open: false, action: null, item: null });

    const triggerAlert = (action: 'restore' | 'force_delete', item: TrashItem) => {
        setAlertConfig({ open: true, action, item });
    };

    return (
        <TooltipProvider>
            <Table>
                <TableHeader>
                    <TableRow className="border-b bg-muted/50">
                        <TableHead className="w-[55px] text-center">No</TableHead>
                        <TableHead className="w-[155px]">Kategori</TableHead>
                        <TableHead>Informasi Data</TableHead>
                        <TableHead className="w-[175px]">Waktu Dihapus</TableHead>
                        <TableHead className="w-[100px] text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {trashItems.data.length === 0 ? (
                        <TableRow>
                            <TableCell
                                colSpan={5}
                                className="py-10 text-center text-sm text-muted-foreground"
                            >
                                Tidak ada data arsip di Tempat Sampah.
                            </TableCell>
                        </TableRow>
                    ) : (
                        trashItems.data.map((item, idx) => (
                            <TableRow key={`${item.type}-${item.id}-${idx}`}>
                                <TableCell className="text-center text-sm text-muted-foreground">
                                    {(trashItems.current_page - 1) * trashItems.per_page + idx + 1}
                                </TableCell>
                                <TableCell>
                                    <Badge
                                        variant="outline"
                                        className={`shadow-none ${getCategoryBadgeClass(item.type)}`}
                                    >
                                        {item.category_label}
                                    </Badge>
                                </TableCell>
                                <TableCell className="text-sm font-medium text-foreground">
                                    {item.data_info}
                                </TableCell>
                                <TableCell className="font-mono text-xs text-muted-foreground">
                                    {item.deleted_at}
                                </TableCell>
                                <TableCell className="text-right">
                                    <div className="flex justify-end gap-1">
                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/50"
                                                    onClick={() => triggerAlert('restore', item)}
                                                >
                                                    <RefreshCcw className="h-4 w-4" />
                                                </Button>
                                            </TooltipTrigger>
                                            <TooltipContent className="text-xs">
                                                Pulihkan Data
                                            </TooltipContent>
                                        </Tooltip>

                                        <Tooltip>
                                            <TooltipTrigger asChild>
                                                <Button
                                                    type="button"
                                                    size="icon"
                                                    variant="ghost"
                                                    className="h-8 w-8 text-destructive hover:bg-destructive/10"
                                                    onClick={() => triggerAlert('force_delete', item)}
                                                >
                                                    <Trash2 className="h-4 w-4" />
                                                </Button>
                                            </TooltipTrigger>
                                            <TooltipContent className="text-xs">
                                                Hapus Permanen
                                            </TooltipContent>
                                        </Tooltip>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ))
                    )}
                </TableBody>
            </Table>

            <Pagination
                links={trashItems.links}
                from={trashItems.from}
                to={trashItems.to}
                total={trashItems.total}
            />

            <TrashAlert
                open={alertConfig.open}
                onOpenChange={(val) =>
                    !val && setAlertConfig((prev) => ({ ...prev, open: false }))
                }
                action={alertConfig.action}
                item={alertConfig.item}
            />
        </TooltipProvider>
    );
}
