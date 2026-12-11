import { Head, router, usePage, usePoll } from '@inertiajs/react';
import {
    Bot,
    Inbox,
    MessageSquare,
    RefreshCcw,
    Send,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { WaQrCard } from '@/components/whatsapp/whatsapp-qr-card';
import { WaStatusCard } from '@/components/whatsapp/whatsapp-status-card';
import { WaTestCard } from '@/components/whatsapp/whatsapp-test-card';
import AppLayout from '@/layouts/app-layout';
import type { ConfigWaPageProps } from '@/types/whatsapp';

export default function ConfigWa({ waStatus, waMetrics }: ConfigWaPageProps) {
    const { flash } = usePage<any>().props;
    const [isRefreshing, setIsRefreshing] = useState(false);

    // Polling adaptif: 4 detik saat menunggu scan QR, 20 detik saat sudah terhubung, dan jeda saat tab tidak aktif
    usePoll(
        waStatus.isConnected ? 20000 : 4000,
        {
            only: ['waStatus', 'waMetrics'],
        },
        {
            keepAlive: false,
        },
    );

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

    const handleManualRefresh = () => {
        setIsRefreshing(true);
        router.reload({
            only: ['waStatus', 'waMetrics'],
            onFinish: () => setIsRefreshing(false),
        });
    };

    return (
        <>
            <Head title="Integrasi WhatsApp" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Integrasi WhatsApp"
                        description="Kelola koneksi Node.js Baileys, QR Code penautan, dan uji kirim notifikasi."
                    />
                    <Button
                        type="button"
                        variant="outline"
                        size="sm"
                        onClick={handleManualRefresh}
                        disabled={isRefreshing}
                    >
                        <RefreshCcw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        Refresh Status
                    </Button>
                </div>

                {/* 4 KPI Cards Aktivitas WA */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Pesan Masuk Hari Ini
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <Inbox className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {waMetrics.inbound_today.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Pesan diterima dari pelanggan
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Pesan Keluar Hari Ini
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <Send className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {waMetrics.outbound_today.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Notifikasi, nota PDF &amp; balasan admin
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Respon Otomatis Hari Ini
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-violet-100 text-violet-600 dark:bg-violet-950/50 dark:text-violet-400">
                                <Bot className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-violet-600 dark:text-violet-400">
                                {waMetrics.bot_resolved_today.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Ditangani sistem, NLP &amp; AI otomatis
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Riwayat Log
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <MessageSquare className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {waMetrics.total_messages.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Total percakapan terekam di sistem
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Status & QR Code Grid */}
                <div className="grid gap-4 lg:grid-cols-2">
                    <WaStatusCard waStatus={waStatus} />
                    <WaQrCard waStatus={waStatus} />
                </div>

                {/* Form Uji Kirim Pesan */}
                <WaTestCard waStatus={waStatus} />
            </div>
        </>
    );
}

ConfigWa.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Integrasi WhatsApp', href: '/config/wa' }]}>
        {page}
    </AppLayout>
);
