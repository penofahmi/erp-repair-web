import { Link } from '@inertiajs/react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
    ArrowDownLeft,
    ArrowUpRight,
    Bot,
    ExternalLink,
    Eye,
    Terminal,
} from 'lucide-react';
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
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermission } from '@/hooks/use-permission';
import { formatIndonesianPhone } from '@/lib/utils';
import type { PaginatedData } from '@/types/global';
import type { ChatLog } from '@/types/settings';

interface LogTableProps {
    logs: PaginatedData<ChatLog>;
}

export function LogTable({ logs }: LogTableProps) {
    const { can } = usePermission();
    const canViewServices = can('services.view');
    const [selectedLog, setSelectedLog] = useState<ChatLog | null>(null);

    const getIntentBadge = (intent: string | null) => {
        if (!intent) {
            return <span className="text-xs text-muted-foreground">-</span>;
        }

        switch (intent) {
            case 'setuju':
                return (
                    <Badge
                        variant="outline"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                        Setuju
                    </Badge>
                );
            case 'batal':
                return (
                    <Badge
                        variant="outline"
                        className="border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                        Batal
                    </Badge>
                );
            case 'tanya_status':
                return (
                    <Badge
                        variant="outline"
                        className="border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                    >
                        Tanya Status
                    </Badge>
                );
            case 'lainnya':
                return (
                    <Badge variant="outline" className="bg-muted text-muted-foreground">
                        Lainnya
                    </Badge>
                );
            default:
                return (
                    <Badge variant="outline" className="capitalize">
                        {intent.replace(/_/g, ' ')}
                    </Badge>
                );
        }
    };

    const getStateBadge = (status: string | null) => {
        if (!status) {
            return (
                <Badge variant="secondary" className="text-xs font-normal opacity-70">
                    Menunggu
                </Badge>
            );
        }

        switch (status) {
            case 'analyzing':
                return (
                    <Badge
                        variant="secondary"
                        className="border-blue-200 bg-blue-50 text-blue-700 dark:bg-blue-950/40 dark:text-blue-300"
                    >
                        Menganalisa
                    </Badge>
                );
            case 'processed':
                return (
                    <Badge
                        variant="secondary"
                        className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                        Diproses (OK)
                    </Badge>
                );
            case 'handoff_triggered':
                return (
                    <Badge
                        variant="secondary"
                        className="border-rose-200 bg-rose-50 font-medium text-rose-700 dark:bg-rose-950/40 dark:text-rose-300"
                    >
                        Handoff (Butuh Admin)
                    </Badge>
                );
            case 'muted_waiting_for_admin':
                return (
                    <Badge variant="outline" className="border-dashed text-muted-foreground">
                        Mute (Tunggu Admin)
                    </Badge>
                );
            case 'muted_due_to_admin_activity':
                return (
                    <Badge variant="outline" className="border-dashed text-muted-foreground">
                        Mute (Admin Aktif)
                    </Badge>
                );
            case 'manual_reply':
                return (
                    <Badge
                        variant="secondary"
                        className="border-amber-200 bg-amber-50 text-amber-700 dark:bg-amber-950/40 dark:text-amber-300"
                    >
                        Balasan Admin
                    </Badge>
                );
            case 'test_message':
                return (
                    <Badge
                        variant="secondary"
                        className="border-sky-200 bg-sky-50 text-sky-700 dark:bg-sky-950/40 dark:text-sky-300"
                    >
                        Tes Gateway
                    </Badge>
                );
            case 'db_fallback_triggered':
            case 'db_fallback_reply':
                return (
                    <Badge
                        variant="secondary"
                        className="border-orange-200 bg-orange-50 text-orange-700 dark:bg-orange-950/40 dark:text-orange-300"
                    >
                        DB Fallback
                    </Badge>
                );
            default:
                return (
                    <Badge variant="outline" className="text-xs font-normal capitalize text-muted-foreground">
                        {status.replace(/_/g, ' ')}
                    </Badge>
                );
        }
    };

    const getResolverBadge = (resolver: string | null) => {
        if (!resolver || resolver === 'pending') {
            return (
                <Badge
                    variant="outline"
                    className="border-dashed border-amber-300 bg-amber-50/50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/30 dark:text-amber-300"
                >
                    Menunggu Antrean
                </Badge>
            );
        }

        if (resolver === 'nlp_model') {
            return (
                <Badge
                    variant="outline"
                    className="border-indigo-200 bg-indigo-50 font-medium text-indigo-700 dark:border-indigo-800 dark:bg-indigo-950/40 dark:text-indigo-300"
                >
                    <Bot className="mr-1 h-3 w-3" />
                    NLP Klasifikasi
                </Badge>
            );
        }

        if (resolver === 'llm_model') {
            return (
                <Badge
                    variant="outline"
                    className="border-sky-200 bg-sky-50 font-medium text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                >
                    <Bot className="mr-1 h-3 w-3" />
                    LLM Generatif
                </Badge>
            );
        }

        if (resolver === 'human') {
            return (
                <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-50 font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                >
                    Manusia Admin
                </Badge>
            );
        }

        if (resolver === 'system') {
            return (
                <Badge variant="secondary" className="font-medium">
                    System
                </Badge>
            );
        }

        return (
            <Badge variant="secondary" className="capitalize">
                {resolver.replace(/_/g, ' ')}
            </Badge>
        );
    };

    return (
        <TooltipProvider>
            <div className="w-full">
                <Table>
                    <TableHeader className="bg-muted/50">
                        <TableRow>
                            <TableHead>Waktu</TableHead>
                            <TableHead>Pengirim</TableHead>
                            <TableHead>Pesan</TableHead>
                            <TableHead>Proses FSM</TableHead>
                            <TableHead>Niat (Intent)</TableHead>
                            <TableHead>Skor &amp; Token</TableHead>
                            <TableHead>Ditangani</TableHead>
                            <TableHead className="w-[60px] text-right">Detail</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {logs.data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={8} className="py-10 text-center text-muted-foreground">
                                    <div className="flex flex-col items-center justify-center">
                                        <Terminal className="mb-2 h-10 w-10 opacity-20" />
                                        <span className="text-sm">
                                            Belum ada aktivitas log yang cocok dengan filter.
                                        </span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            logs.data.map((item) => {
                                const totalTokens =
                                    (item.llm_prompt_tokens || 0) +
                                    (item.llm_completion_tokens || 0);

                                return (
                                    <TableRow
                                        key={item.id}
                                        className="transition-colors hover:bg-muted/40"
                                    >
                                        <TableCell className="whitespace-nowrap font-mono text-xs text-muted-foreground">
                                            {format(new Date(item.created_at), 'dd MMM HH:mm:ss', {
                                                locale: id,
                                            })}
                                        </TableCell>
                                        <TableCell>
                                            <div className="flex items-start gap-2.5">
                                                {item.direction === 'inbound' ? (
                                                    <div
                                                        className="mt-0.5 shrink-0 rounded-full bg-emerald-100 p-1.5 text-emerald-700 dark:bg-emerald-950/60 dark:text-emerald-400"
                                                        title="Inbound (Pelanggan)"
                                                    >
                                                        <ArrowDownLeft className="h-3.5 w-3.5" />
                                                    </div>
                                                ) : (
                                                    <div
                                                        className="mt-0.5 shrink-0 rounded-full bg-sky-100 p-1.5 text-sky-700 dark:bg-sky-950/60 dark:text-sky-400"
                                                        title="Outbound (Sistem/Bot)"
                                                    >
                                                        <ArrowUpRight className="h-3.5 w-3.5" />
                                                    </div>
                                                )}
                                                <div className="min-w-0">
                                                    <div className="truncate text-sm font-medium text-foreground">
                                                        {item.sender_name || '-'}
                                                    </div>
                                                    <div className="font-mono text-xs text-muted-foreground">
                                                        {item.phone
                                                            ? formatIndonesianPhone(item.phone)
                                                            : '-'}
                                                    </div>
                                                </div>
                                            </div>
                                        </TableCell>
                                        <TableCell className="max-w-[260px]">
                                            <button
                                                type="button"
                                                onClick={() => setSelectedLog(item)}
                                                className="block w-full truncate text-left text-sm text-foreground hover:text-primary"
                                                title={item.message}
                                            >
                                                {item.message}
                                            </button>
                                            {item.service_order && (
                                                canViewServices ? (
                                                    <Link
                                                        href={`/services/${item.service_order.id}`}
                                                        className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-primary hover:underline"
                                                    >
                                                        {item.service_order.order_number}
                                                        <ExternalLink className="h-3 w-3" />
                                                    </Link>
                                                ) : (
                                                    <span className="mt-0.5 inline-flex items-center gap-1 font-mono text-xs text-muted-foreground">
                                                        {item.service_order.order_number}
                                                    </span>
                                                )
                                            )}
                                        </TableCell>
                                        <TableCell>{getStateBadge(item.handling_status)}</TableCell>
                                        <TableCell>{getIntentBadge(item.final_intent)}</TableCell>
                                        <TableCell>
                                            <div className="flex flex-col gap-1">
                                                {item.svm_confidence_score !== null ? (
                                                    <span
                                                        className={`inline-flex w-fit items-center rounded px-1.5 py-0.5 font-mono text-xs font-medium ${
                                                            item.is_svm_successful
                                                                ? 'bg-emerald-100 text-emerald-700 dark:bg-emerald-950/50 dark:text-emerald-300'
                                                                : 'bg-amber-100 text-amber-700 dark:bg-amber-950/50 dark:text-amber-300'
                                                        }`}
                                                    >
                                                        NLP: {(item.svm_confidence_score * 100).toFixed(1)}%
                                                    </span>
                                                ) : (
                                                    <span className="text-xs text-muted-foreground">-</span>
                                                )}

                                                {totalTokens > 0 && (
                                                    <span
                                                        className="inline-flex w-fit items-center rounded bg-purple-100 px-1.5 py-0.5 font-mono text-xs font-medium text-purple-700 dark:bg-purple-950/50 dark:text-purple-300"
                                                        title={`Prompt: ${item.llm_prompt_tokens || 0} | Completion: ${item.llm_completion_tokens || 0}`}
                                                    >
                                                        LLM: {totalTokens} Tkn
                                                    </span>
                                                )}
                                            </div>
                                        </TableCell>
                                        <TableCell>{getResolverBadge(item.resolved_by)}</TableCell>
                                        <TableCell className="text-right">
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                        onClick={() => setSelectedLog(item)}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent className="text-xs">
                                                    Baca Pesan Lengkap
                                                </TooltipContent>
                                            </Tooltip>
                                        </TableCell>
                                    </TableRow>
                                );
                            })
                        )}
                    </TableBody>
                </Table>

                <Pagination
                    links={logs.links}
                    from={logs.from}
                    to={logs.to}
                    total={logs.total}
                />
            </div>

            {/* Modal Detail Pesan & Metrik AI */}
            <Dialog
                open={Boolean(selectedLog)}
                onOpenChange={(open) => !open && setSelectedLog(null)}
            >
                <DialogContent className="sm:max-w-[560px]">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-base">
                            Detail Log Interaksi
                            {selectedLog && (
                                <Badge variant="outline" className="text-xs font-normal">
                                    {selectedLog.direction === 'inbound'
                                        ? 'Masuk (Pelanggan)'
                                        : 'Keluar (Sistem/Bot)'}
                                </Badge>
                            )}
                        </DialogTitle>
                        <DialogDescription className="text-xs">
                            {selectedLog && (
                                <>
                                    {selectedLog.sender_name} •{' '}
                                    <span className="font-mono">
                                        {selectedLog.phone
                                            ? formatIndonesianPhone(selectedLog.phone)
                                            : '-'}
                                    </span>{' '}
                                    •{' '}
                                    {format(
                                        new Date(selectedLog.created_at),
                                        'dd MMM yyyy, HH:mm:ss',
                                        { locale: id },
                                    )}
                                </>
                            )}
                        </DialogDescription>
                    </DialogHeader>

                    {selectedLog && (
                        <div className="space-y-4">
                            <div className="rounded-lg border bg-muted/40 p-3.5 text-sm leading-relaxed whitespace-pre-wrap text-foreground">
                                {selectedLog.message}
                            </div>

                            <div className="grid grid-cols-2 gap-3 text-xs">
                                <div className="rounded-lg border p-2.5">
                                    <div className="text-muted-foreground">Proses FSM</div>
                                    <div className="mt-1">
                                        {getStateBadge(selectedLog.handling_status)}
                                    </div>
                                </div>
                                <div className="rounded-lg border p-2.5">
                                    <div className="text-muted-foreground">Ditangani Oleh</div>
                                    <div className="mt-1">
                                        {getResolverBadge(selectedLog.resolved_by)}
                                    </div>
                                </div>
                                <div className="rounded-lg border p-2.5">
                                    <div className="text-muted-foreground">Klasifikasi Niat</div>
                                    <div className="mt-1">
                                        {getIntentBadge(selectedLog.final_intent)}
                                    </div>
                                </div>
                                <div className="rounded-lg border p-2.5">
                                    <div className="text-muted-foreground">Skor NLP &amp; Token LLM</div>
                                    <div className="mt-1 font-mono text-foreground">
                                        {selectedLog.svm_confidence_score !== null
                                            ? `SVM: ${(selectedLog.svm_confidence_score * 100).toFixed(1)}%`
                                            : 'SVM: -'}
                                        {' • '}
                                        {(selectedLog.llm_prompt_tokens || 0) +
                                            (selectedLog.llm_completion_tokens || 0) >
                                        0
                                            ? `LLM: ${(selectedLog.llm_prompt_tokens || 0) + (selectedLog.llm_completion_tokens || 0)} tkn`
                                            : 'LLM: 0 tkn'}
                                    </div>
                                </div>
                            </div>

                            {selectedLog.service_order && (
                                <div className="flex items-center justify-between rounded-lg border bg-muted/30 px-3 py-2 text-xs">
                                    <span className="text-muted-foreground">Nota Servis Terkait</span>
                                    <Link
                                        href={`/services/${selectedLog.service_order.id}`}
                                        className="inline-flex items-center gap-1 font-mono font-semibold text-primary hover:underline"
                                    >
                                        {selectedLog.service_order.order_number}
                                        <ExternalLink className="h-3.5 w-3.5" />
                                    </Link>
                                </div>
                            )}
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </TooltipProvider>
    );
}
