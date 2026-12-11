import { Head, router } from '@inertiajs/react';
import { useEcho } from '@laravel/echo-react';
import { toast } from 'sonner';

import { KanbanBoard } from '@/components/services/kanban-board';
import AppLayout from '@/layouts/app-layout';
import type { GlobalPageProps } from '@/types/global';
import type { ServiceListItem, TechnicianOption } from '@/types/service';

interface KanbanPageProps extends GlobalPageProps {
    services: ServiceListItem[];
    technicians?: TechnicianOption[];
    available_spare_parts?: any[];
}

export default function KanbanPage({
    services,
    technicians = [],
    available_spare_parts,
}: KanbanPageProps) {
    useEcho('admin.notifications', '.service.crud', (e: any) => {
        if (e.action === 'updated' && e.serviceOrder) {
            const status = e.serviceOrder.status;
            const nota = e.serviceOrder.order_number;

            if (status === 'approved') {
                toast.success(
                    `Pelanggan (Nota: ${nota}) baru saja menyetujui biaya servis!`,
                    { duration: 6000 },
                );
            } else if (status === 'cancelled') {
                toast.error(`Pelanggan (Nota: ${nota}) membatalkan servis.`, {
                    duration: 6000,
                });
            }
        }

        router.reload();
    });

    return (
        <>
            <Head title="Kanban Operasional" />
            <div className="flex h-[calc(100vh-4rem)] min-h-[500px] flex-col overflow-hidden p-4 md:p-5">
                <KanbanBoard
                    services={services}
                    available_spare_parts={available_spare_parts}
                    technicians={technicians}
                />
            </div>
        </>
    );
}

KanbanPage.layout = (page: React.ReactNode) => (
    <AppLayout
        breadcrumbs={[
            { title: 'Layanan Servis', href: '/services' },
            { title: 'Kanban Board', href: '/kanban' },
        ]}
    >
        {page}
    </AppLayout>
);
