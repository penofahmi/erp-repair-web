import { Draggable } from '@hello-pangea/dnd';
import { Clock, MoreHorizontal, Wrench } from 'lucide-react';

import { Badge } from '@/components/ui/badge';
import type { ServiceListItem } from '@/types/service';

interface KanbanCardProps {
    service: ServiceListItem;
    index: number;
    onClick: () => void;
}

export function KanbanCard({ service, index, onClick }: KanbanCardProps) {
    const formatRupiah = (angka: string | number | null | undefined): string | null => {
        if (!angka || Number(angka) === 0) return null;
        return new Intl.NumberFormat('id-ID').format(Number(angka));
    };

    const finalCost = service.financials?.final || service.final_cost;
    const estimatedCost = service.financials?.estimated || service.estimated_cost;
    const dp = service.financials?.dp || service.down_payment;
    const isCancelled = service.status === 'cancelled';

    const displayCostRaw = isCancelled ? finalCost : finalCost || estimatedCost;
    const costText = formatRupiah(displayCostRaw);
    const costLabel = finalCost
        ? isCancelled
            ? 'Biaya Cek:'
            : 'Tagihan:'
        : !isCancelled && estimatedCost
          ? 'Est:'
          : '';
    const isWarrantyClaim = service.complaint.includes('KLAIM GARANSI');
    const isAtStore =
        service.is_unit_left_at_store === undefined
            ? true
            : Boolean(Number(service.is_unit_left_at_store));
    const daysInStore = service.days_in_store ?? 0;
    const showAgingAlert =
        !['completed', 'taken', 'cancelled', 'returned'].includes(service.status) &&
        daysInStore >= 3;

    return (
        <Draggable draggableId={service.id.toString()} index={index}>
            {(provided, snapshot) => (
                <div
                    ref={provided.innerRef}
                    {...provided.draggableProps}
                    {...provided.dragHandleProps}
                    onClick={onClick}
                    className={`group cursor-pointer rounded-lg border border-border bg-card p-3 text-card-foreground shadow-sm transition-all hover:border-ring hover:ring-1 hover:ring-ring/50 ${
                        snapshot.isDragging
                            ? 'z-50 scale-105 rotate-1 shadow-lg ring-2 ring-primary/50'
                            : ''
                    }`}
                >
                    <div className="mb-2 flex items-start justify-between gap-2">
                        <div className="flex flex-wrap items-center gap-1.5">
                            <Badge
                                variant="outline"
                                className="border-border bg-transparent px-1.5 py-0 font-mono text-xs text-muted-foreground shadow-none"
                            >
                                {service.order_number}
                            </Badge>
                            {showAgingAlert && (
                                <Badge
                                    variant="outline"
                                    className={`gap-1 px-1.5 py-0 text-xs shadow-none ${
                                        daysInStore >= 7
                                            ? 'border-rose-300 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                                            : 'border-amber-300 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                    }`}
                                >
                                    <Clock className="h-3 w-3" />
                                    {daysInStore}h
                                </Badge>
                            )}
                        </div>
                        <MoreHorizontal className="h-4 w-4 shrink-0 text-muted-foreground transition-colors group-hover:text-primary" />
                    </div>

                    <h4 className="mb-1 text-sm leading-tight font-bold text-foreground">
                        {service.device_name}
                    </h4>

                    <p className="mb-2 text-xs font-medium text-muted-foreground">
                        A.n: {service.customer_name}
                    </p>

                    {isWarrantyClaim && (
                        <Badge className="mb-2 w-full justify-center border-blue-300 bg-blue-100 px-1.5 py-0.5 text-xs text-blue-700 shadow-none hover:bg-blue-100 dark:border-blue-800 dark:bg-blue-900/30 dark:text-blue-300">
                            Klaim Garansi
                        </Badge>
                    )}

                    {service.status === 'cancelled' && (
                        <Badge
                            variant="outline"
                            className={`mb-2 w-full justify-center border-dashed px-1.5 py-0.5 text-xs ${
                                isAtStore
                                    ? 'border-amber-400 text-amber-600 dark:text-amber-400'
                                    : 'border-rose-400 text-rose-600 dark:text-rose-400'
                            }`}
                        >
                            {isAtStore ? 'Unit Masih di Toko' : 'Unit Sudah Dikembalikan'}
                        </Badge>
                    )}

                    {!['completed', 'taken', 'cancelled', 'returned'].includes(service.status) &&
                        !isAtStore && (
                            <Badge
                                variant="outline"
                                className="mb-2 w-full justify-center border-orange-400 bg-orange-50 px-1.5 py-0.5 text-xs text-orange-600 dark:bg-orange-900/20 dark:text-orange-400"
                            >
                                Unit Dibawa Pelanggan (Inden)
                            </Badge>
                        )}

                    <div className="line-clamp-2 rounded border border-border/50 bg-muted/30 p-2 text-xs leading-snug text-muted-foreground">
                        {service.complaint.replace(/\[?KLAIM GARANSI.*?[\]:]/g, '').trim() ||
                            service.complaint}
                    </div>

                    {service.technician_notes && (
                        <div className="mt-2 flex items-start gap-1.5 rounded border border-blue-100 bg-blue-50/50 p-2 text-xs leading-snug text-blue-800/80 dark:border-blue-800/50 dark:bg-blue-900/10 dark:text-blue-300/80">
                            <span className="shrink-0 font-semibold opacity-70">Note:</span>
                            <span className="line-clamp-2 flex-1 italic">
                                {service.technician_notes}
                            </span>
                        </div>
                    )}

                    <div className="mt-3 flex items-end justify-between gap-2 border-t border-border pt-2.5">
                        <div className="min-w-0">
                            {service.technician_name && (
                                <div className="mb-0.5 flex items-center gap-1 truncate text-xs font-medium text-foreground">
                                    <Wrench className="h-3 w-3 shrink-0 text-blue-500" />
                                    <span className="truncate">{service.technician_name}</span>
                                </div>
                            )}
                            <span className="text-xs text-muted-foreground">
                                {service.created_at}
                            </span>
                        </div>
                        <div className="flex shrink-0 flex-col items-end gap-1">
                            {costText && (
                                <span className="font-mono text-xs font-bold text-emerald-600 dark:text-emerald-400">
                                    <span className="mr-1 font-sans font-normal text-muted-foreground">
                                        {costLabel}
                                    </span>
                                    Rp {costText}
                                </span>
                            )}
                            {Number(dp) > 0 && (
                                <span className="rounded bg-amber-50 px-1.5 py-0.5 font-mono text-xs font-semibold text-amber-700 dark:bg-amber-900/20 dark:text-amber-400">
                                    DP: Rp {formatRupiah(dp)}
                                </span>
                            )}
                        </div>
                    </div>
                </div>
            )}
        </Draggable>
    );
}
