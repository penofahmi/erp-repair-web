import { Head, router, usePage } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import {
    AlertTriangle,
    CheckCircle2,
    Download,
    FileSpreadsheet,
    Plus,
    Store,
    Wrench,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { ImportExcelModal } from '@/components/services/import-excel-modal';
import { ServiceAlert } from '@/components/services/service-alert';
import { ServiceFilters } from '@/components/services/service-filters';
import { ServiceFormModal } from '@/components/services/service-form-modal';
import { ServiceProcessModal } from '@/components/services/service-process-modal';
import { ServiceTable } from '@/components/services/service-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import type { ServiceIndexProps, ServiceListItem } from '@/types/service';

export default function ServicesIndex({
    serviceOrders,
    summary,
    technicians = [],
    filters,
    available_spare_parts,
}: ServiceIndexProps) {
    const { flash } = usePage<any>().props;
    const { can } = usePermission();
    const canCreateService = can('services.create');
    const canExportImport = can('services.export_import');

    const [isCreateModalOpen, setIsCreateModalOpen] = useState(false);
    const [selectedServiceToProcess, setSelectedServiceToProcess] =
        useState<ServiceListItem | null>(null);
    const [selectedServiceToDelete, setSelectedServiceToDelete] =
        useState<ServiceListItem | null>(null);
    const [unreadPhones, setUnreadPhones] = useState<string[]>([]);
    const [isImportModalOpen, setIsImportModalOpen] = useState(false);

    useEcho('admin.notifications', '.service.crud', (e: any) => {
        if (e.action === 'updated' && e.serviceOrder) {
            const status = e.serviceOrder.status;
            const nota = e.serviceOrder.order_number;

            if (status === 'approved') {
                toast.success(
                    `🎉 Pelanggan (Nota: ${nota}) baru saja MENYETUJUI biaya servis!`,
                    { duration: 6000 },
                );
            } else if (status === 'cancelled') {
                toast.error(`❌ Pelanggan (Nota: ${nota}) MEMBATALKAN servis.`, {
                    duration: 6000,
                });
            }
        }

        router.reload();
    });

    useEcho('admin.notifications', '.chat.new_message', (e: any) => {
        if (e.chatLog && e.chatLog.direction === 'inbound') {
            const phone = e.chatLog.phone;
            if (phone) {
                setUnreadPhones((prev) =>
                    prev.includes(phone) ? prev : [...prev, phone],
                );
            }
        }
    });

    useEffect(() => {
        if (flash?.toast) {
            const { type, message } = flash.toast;
            if (type && type in toast && typeof (toast as any)[type] === 'function') {
                (toast as any)[type](message);
            } else {
                toast(message);
            }
        }
    }, [flash]);

    useEffect(() => {
        if (selectedServiceToProcess && serviceOrders?.data) {
            const updated = serviceOrders.data.find(
                (s) => s.id === selectedServiceToProcess.id,
            );
            if (updated) {
                setSelectedServiceToProcess(updated);
            }
        }
    }, [serviceOrders]);

    const handleOpenChat = (service: ServiceListItem) => {
        const phone = service.customer_phone;
        window.dispatchEvent(
            new CustomEvent('open-global-chat', { detail: { phone } }),
        );
        setUnreadPhones((prev) => prev.filter((p) => p !== phone));
    };

    const handleQuickFilter = (params: Record<string, string>) => {
        router.get('/services', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    return (
        <>
            <Head title="Daftar Antrean Servis" />

            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Daftar Antrean Servis"
                        description="Kelola tiket perbaikan, status pengerjaan teknisi, dan notifikasi WhatsApp pelanggan."
                    />
                    {canCreateService && (
                        <div className="flex items-center gap-2">
                            <Button size="sm" onClick={() => setIsCreateModalOpen(true)}>
                                <Plus className="mr-2 h-4 w-4" />
                                Terima Servisan
                            </Button>
                        </div>
                    )}
                </div>

                {/* 4 KPI Operasional Servis */}
                {summary && (
                    <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                        <Card
                            className={`cursor-pointer transition-colors hover:border-primary/40 ${
                                !filters.status && !filters.date
                                    ? 'border-primary/40 ring-1 ring-primary/20'
                                    : ''
                            }`}
                            onClick={() => handleQuickFilter({})}
                        >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                    Unit di Toko
                                </CardTitle>
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                    <Store className="h-4 w-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold">
                                    {summary.at_store_count}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Unit aktif yang sedang dititipkan
                                </p>
                            </CardContent>
                        </Card>

                        <Card
                            className={`cursor-pointer transition-colors hover:border-blue-400 ${
                                filters.status === 'in_progress'
                                    ? 'border-blue-400 ring-1 ring-blue-400/30'
                                    : ''
                            }`}
                            onClick={() => handleQuickFilter({ status: 'in_progress' })}
                        >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                    Sedang Dikerjakan
                                </CardTitle>
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                                    <Wrench className="h-4 w-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold text-indigo-600 dark:text-indigo-400">
                                    {summary.counts.in_progress}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    {summary.counts.waiting_checking} antrean baru menunggu cek
                                </p>
                            </CardContent>
                        </Card>

                        <Card
                            className={`cursor-pointer transition-colors hover:border-emerald-400 ${
                                filters.status === 'completed'
                                    ? 'border-emerald-400 ring-1 ring-emerald-400/30'
                                    : ''
                            }`}
                            onClick={() => handleQuickFilter({ status: 'completed' })}
                        >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium tracking-wider text-muted-foreground uppercase">
                                    Siap Diambil
                                </CardTitle>
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                    <CheckCircle2 className="h-4 w-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                    {summary.counts.completed}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Selesai &amp; menunggu pelunasan pelanggan
                                </p>
                            </CardContent>
                        </Card>

                        <Card
                            className={`cursor-pointer transition-colors hover:border-amber-400 ${
                                filters.date === 'overdue'
                                    ? 'border-amber-400 ring-1 ring-amber-400/30'
                                    : ''
                            }`}
                            onClick={() => handleQuickFilter({ date: 'overdue' })}
                        >
                            <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                                <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                    Menginap &gt; 3 Hari
                                </CardTitle>
                                <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                    <AlertTriangle className="h-4 w-4" />
                                </div>
                            </CardHeader>
                            <CardContent>
                                <div
                                    className={`font-mono text-2xl font-bold ${
                                        summary.overdue_count > 0
                                            ? 'text-amber-600 dark:text-amber-400'
                                            : 'text-foreground'
                                    }`}
                                >
                                    {summary.overdue_count}
                                </div>
                                <p className="mt-1 text-xs text-muted-foreground">
                                    Unit aktif perlu prioritas tindak lanjut
                                </p>
                            </CardContent>
                        </Card>
                    </div>
                )}

                {/* Filter Tabs, Search & Secondary Actions */}
                <ServiceFilters
                    filters={filters}
                    counts={summary?.counts}
                    technicians={technicians}
                >
                    {canExportImport && (
                        <div className="flex items-center gap-2">
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => (window.location.href = '/services/export')}
                            >
                                <Download className="h-4 w-4 md:mr-2" />
                                <span className="hidden md:inline">Export</span>
                            </Button>
                            <Button
                                type="button"
                                size="sm"
                                variant="outline"
                                onClick={() => setIsImportModalOpen(true)}
                            >
                                <FileSpreadsheet className="h-4 w-4 md:mr-2" />
                                <span className="hidden md:inline">Import</span>
                            </Button>
                        </div>
                    )}
                </ServiceFilters>

                {/* Tabel */}
                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <ServiceTable
                        unreadChatPhones={unreadPhones}
                        serviceOrders={serviceOrders}
                        onProcessClick={setSelectedServiceToProcess}
                        onDeleteClick={setSelectedServiceToDelete}
                        onChatClick={handleOpenChat}
                    />
                </div>
            </div>

            {/* Modals */}
            <ServiceFormModal
                isOpen={isCreateModalOpen}
                onClose={() => setIsCreateModalOpen(false)}
            />
            <ImportExcelModal
                isOpen={isImportModalOpen}
                onClose={() => setIsImportModalOpen(false)}
            />
            <ServiceProcessModal
                isOpen={Boolean(selectedServiceToProcess)}
                onClose={() => setSelectedServiceToProcess(null)}
                service={selectedServiceToProcess}
                available_spare_parts={available_spare_parts}
                technicians={technicians}
            />
            <ServiceAlert
                open={Boolean(selectedServiceToDelete)}
                onOpenChange={(val) => !val && setSelectedServiceToDelete(null)}
                type="delete"
                service={selectedServiceToDelete}
            />
        </>
    );
}

ServicesIndex.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Layanan Servis', href: '/services' },
            { title: 'Daftar Antrean', href: '/services' },
        ]}
    >
        {page}
    </AppLayout>
);
