import { Head, router, usePage } from '@inertiajs/react';
import { Package, Trash2, UserRoundCog, Users, Wrench } from 'lucide-react';
import { useEffect } from 'react';
import { toast } from 'sonner';

import { TrashFilters } from '@/components/trash/trash-filters';
import { TrashTable } from '@/components/trash/trash-table';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import AppLayout from '@/layouts/app-layout';
import { cn } from '@/lib/utils';
import type { TrashPageProps } from '@/types/trash';

export default function TrashList({ trashItems, summary, filters }: TrashPageProps) {
    const { flash } = usePage<any>().props;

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

    const handleQuickTypeFilter = (type: string) => {
        const query: Record<string, string> = {};
        if (filters.search) query.search = filters.search;
        if (type !== 'all') query.type = type;
        router.get('/sampah', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const currentType = filters.type ?? 'all';
    const inventoryCount = (summary?.product ?? 0) + (summary?.sparepart ?? 0);

    return (
        <>
            <Head title="Arsip Data" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                <Heading
                    title="Arsip Data"
                    description="Pulihkan atau hapus permanen data yang dihapus sementara."
                />

                {/* 5 Clickable Summary Cards */}
                <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-5">
                    <Card
                        onClick={() => handleQuickTypeFilter('all')}
                        className={cn(
                            'cursor-pointer transition-colors hover:border-primary/50',
                            currentType === 'all' && 'border-primary bg-primary/5',
                        )}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Arsip
                            </CardTitle>
                            <Trash2 className="h-4 w-4 text-muted-foreground" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.total}</div>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => handleQuickTypeFilter('pegawai')}
                        className={cn(
                            'cursor-pointer transition-colors hover:border-violet-400',
                            currentType === 'pegawai' && 'border-violet-500 bg-violet-50/40 dark:bg-violet-950/20',
                        )}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Pegawai
                            </CardTitle>
                            <UserRoundCog className="h-4 w-4 text-violet-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.pegawai}</div>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => handleQuickTypeFilter('customer')}
                        className={cn(
                            'cursor-pointer transition-colors hover:border-blue-400',
                            currentType === 'customer' && 'border-blue-500 bg-blue-50/40 dark:bg-blue-950/20',
                        )}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Pelanggan
                            </CardTitle>
                            <Users className="h-4 w-4 text-blue-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.customer}</div>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() => handleQuickTypeFilter('servis')}
                        className={cn(
                            'cursor-pointer transition-colors hover:border-amber-400',
                            currentType === 'servis' && 'border-amber-500 bg-amber-50/40 dark:bg-amber-950/20',
                        )}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Servis
                            </CardTitle>
                            <Wrench className="h-4 w-4 text-amber-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.servis}</div>
                        </CardContent>
                    </Card>

                    <Card
                        onClick={() =>
                            handleQuickTypeFilter(
                                summary.product >= summary.sparepart ? 'product' : 'sparepart',
                            )
                        }
                        className={cn(
                            'cursor-pointer transition-colors hover:border-emerald-400',
                            (currentType === 'product' || currentType === 'sparepart') &&
                                'border-emerald-500 bg-emerald-50/40 dark:bg-emerald-950/20',
                        )}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-1.5">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Produk &amp; Part
                            </CardTitle>
                            <Package className="h-4 w-4 text-emerald-600" />
                        </CardHeader>
                        <CardContent>
                            <div className="flex items-baseline gap-2">
                                <span className="font-mono text-2xl font-bold">{inventoryCount}</span>
                                <span className="text-xs text-muted-foreground">
                                    ({summary.product} Laptop • {summary.sparepart} Part)
                                </span>
                            </div>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter & Pencarian */}
                <TrashFilters filters={filters} />

                {/* Tabel Arsip Data */}
                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <TrashTable trashItems={trashItems} />
                </div>
            </div>
        </>
    );
}

TrashList.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Arsip Data', href: '/sampah' }]}>
        {page}
    </AppLayout>
);
