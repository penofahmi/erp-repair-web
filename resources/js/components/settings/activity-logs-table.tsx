import { AlertTriangle, Eye, Info, ShieldAlert } from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import Pagination from '@/components/ui/pagination';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import type { PaginatedData } from '@/types/global';
import type { ActivityLogItem } from '@/types/settings';

interface ActivityLogsTableProps {
    logs: PaginatedData<ActivityLogItem>;
}

export function ActivityLogsTable({ logs }: ActivityLogsTableProps) {
    const [selectedLog, setSelectedLog] = useState<ActivityLogItem | null>(null);

    const renderSeverityBadge = (severity: string) => {
        switch (severity) {
            case 'danger':
                return (
                    <Badge
                        variant="outline"
                        className="gap-1 border-rose-200 bg-rose-50 text-rose-700 shadow-none dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                        <ShieldAlert className="h-3 w-3" />
                        Kritis
                    </Badge>
                );
            case 'warning':
                return (
                    <Badge
                        variant="outline"
                        className="gap-1 border-amber-200 bg-amber-50 text-amber-700 shadow-none dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                        <AlertTriangle className="h-3 w-3" />
                        Peringatan
                    </Badge>
                );
            default:
                return (
                    <Badge
                        variant="outline"
                        className="gap-1 border-sky-200 bg-sky-50 text-sky-700 shadow-none dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                    >
                        <Info className="h-3 w-3" />
                        Info
                    </Badge>
                );
        }
    };

    return (
        <>
            <div className="flex w-full flex-col">
                <div className="w-full overflow-x-auto">
                    <Table className="w-full border-collapse">
                        <TableHeader>
                            <TableRow className="bg-muted/50">
                                <TableHead className="w-[155px] whitespace-nowrap">Waktu</TableHead>
                                <TableHead className="w-[175px] whitespace-nowrap">Pengguna</TableHead>
                                <TableHead className="w-[130px] whitespace-nowrap">Modul</TableHead>
                                <TableHead>Aktivitas</TableHead>
                                <TableHead className="w-[110px] text-center whitespace-nowrap">Level</TableHead>
                                <TableHead className="w-[125px] whitespace-nowrap">IP</TableHead>
                                <TableHead className="w-[64px] pr-4 text-right">Detail</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {logs.data.length === 0 ? (
                                <TableRow>
                                    <TableCell
                                        colSpan={7}
                                        className="py-10 text-center text-sm text-muted-foreground"
                                    >
                                        Belum ada catatan aktivitas sistem yang cocok dengan filter.
                                    </TableCell>
                                </TableRow>
                            ) : (
                                logs.data.map((item) => (
                                    <TableRow key={item.id} className="hover:bg-muted/30">
                                        <TableCell className="font-mono text-xs whitespace-nowrap text-muted-foreground">
                                            {item.created_at_formatted}
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm font-medium text-foreground">
                                                {item.user_name}
                                            </div>
                                            {item.user_role && (
                                                <div className="text-xs capitalize text-muted-foreground">
                                                    {item.user_role.replace(/_/g, ' ')}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell>
                                            <Badge variant="secondary" className="font-normal shadow-none">
                                                {item.module_label}
                                            </Badge>
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm text-foreground">
                                                {item.description}
                                            </div>
                                            <div className="mt-0.5 font-mono text-[11px] text-muted-foreground">
                                                {item.action}
                                                {item.subject_type && item.subject_id
                                                    ? ` • ${item.subject_type} #${item.subject_id}`
                                                    : ''}
                                            </div>
                                        </TableCell>
                                        <TableCell className="text-center">
                                            {renderSeverityBadge(item.severity)}
                                        </TableCell>
                                        <TableCell className="font-mono text-xs text-muted-foreground">
                                            {item.ip_address ?? '-'}
                                        </TableCell>
                                        <TableCell className="pr-4 text-right">
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                onClick={() => setSelectedLog(item)}
                                                aria-label="Detail Aktivitas"
                                            >
                                                <Eye className="h-4 w-4" />
                                            </Button>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>

                <Pagination
                    links={logs.links}
                    from={logs.from}
                    to={logs.to}
                    total={logs.total}
                />
            </div>

            <Dialog open={Boolean(selectedLog)} onOpenChange={(open) => !open && setSelectedLog(null)}>
                <DialogContent className="max-h-[85vh] overflow-y-auto rounded-xl sm:max-w-[520px]">
                    {selectedLog && (
                        <>
                            <DialogHeader>
                                <div className="mb-1 flex items-center gap-2">
                                    <Badge variant="secondary">{selectedLog.module_label}</Badge>
                                    {renderSeverityBadge(selectedLog.severity)}
                                </div>
                                <DialogTitle className="text-base">
                                    Detail Aktivitas Sistem
                                </DialogTitle>
                                <DialogDescription className="text-xs">
                                    {selectedLog.created_at_formatted} • {selectedLog.user_name}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-4 text-sm">
                                <div className="rounded-lg border bg-muted/30 p-3">
                                    <div className="text-xs font-medium text-muted-foreground">
                                        Ringkasan
                                    </div>
                                    <p className="mt-1 text-foreground">
                                        {selectedLog.description}
                                    </p>
                                </div>

                                <div className="grid grid-cols-2 gap-3 text-xs">
                                    <div className="rounded-lg border p-2.5">
                                        <div className="text-muted-foreground">Aksi</div>
                                        <div className="mt-0.5 font-mono font-medium text-foreground">
                                            {selectedLog.action}
                                        </div>
                                    </div>
                                    <div className="rounded-lg border p-2.5">
                                        <div className="text-muted-foreground">Alamat IP</div>
                                        <div className="mt-0.5 font-mono font-medium text-foreground">
                                            {selectedLog.ip_address ?? '-'}
                                        </div>
                                    </div>
                                </div>

                                {selectedLog.properties &&
                                    Object.keys(selectedLog.properties).length > 0 && (
                                        <div className="space-y-1.5">
                                            <div className="text-xs font-medium text-muted-foreground">
                                                Data Perubahan
                                            </div>
                                            <pre className="overflow-x-auto rounded-lg border bg-muted/40 p-3 font-mono text-xs text-foreground">
                                                {JSON.stringify(selectedLog.properties, null, 2)}
                                            </pre>
                                        </div>
                                    )}

                                {selectedLog.user_agent && (
                                    <div className="space-y-1">
                                        <div className="text-xs font-medium text-muted-foreground">
                                            Perangkat / Browser
                                        </div>
                                        <p className="break-all rounded-lg border bg-muted/20 p-2.5 font-mono text-[11px] text-muted-foreground">
                                            {selectedLog.user_agent}
                                        </p>
                                    </div>
                                )}
                            </div>
                        </>
                    )}
                </DialogContent>
            </Dialog>
        </>
    );
}
