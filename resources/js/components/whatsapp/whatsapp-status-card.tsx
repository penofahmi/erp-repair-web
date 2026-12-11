import {
    AlertTriangle,
    CheckCircle2,
    Clock,
    KeyRound,
    LogOut,
    Server,
    ServerOff,
    Smartphone,
    Wifi,
    WifiOff,
} from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardFooter,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { formatIndonesianPhone } from '@/lib/utils';
import type { WaStatus } from '@/types/whatsapp';
import { WaAlert } from './whatsapp-alert';

export function WaStatusCard({ waStatus }: { waStatus: WaStatus }) {
    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        type: 'logout' | null;
    }>({
        open: false,
        type: null,
    });

    const handleLogout = () => {
        setAlertConfig({ open: true, type: 'logout' });
    };

    const renderConnectionBadge = () => {
        if (waStatus.isConnected) {
            return (
                <Badge className="bg-emerald-600 px-2.5 py-0.5 text-white hover:bg-emerald-700">
                    <Wifi className="mr-1.5 h-3.5 w-3.5" />
                    Terhubung
                </Badge>
            );
        }
        if (waStatus.serverOnline) {
            return (
                <Badge
                    variant="outline"
                    className="border-amber-300 bg-amber-50 px-2.5 py-0.5 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                >
                    <Clock className="mr-1.5 h-3.5 w-3.5" />
                    Menunggu Scan QR
                </Badge>
            );
        }
        return (
            <Badge variant="destructive" className="px-2.5 py-0.5">
                <WifiOff className="mr-1.5 h-3.5 w-3.5" />
                Server Offline
            </Badge>
        );
    };

    return (
        <Card className="flex h-full flex-col justify-between">
            <CardHeader className="pb-4">
                <div className="flex items-center justify-between gap-2">
                    <CardTitle className="flex items-center gap-2 text-base">
                        <Smartphone className="h-5 w-5 text-emerald-600" />
                        Status Koneksi &amp; Diagnostik
                    </CardTitle>
                    {renderConnectionBadge()}
                </div>
                <CardDescription>
                    Koneksi antara sistem web dengan layanan WhatsApp Gateway (Baileys).
                </CardDescription>
            </CardHeader>

            <CardContent className="space-y-4">
                {/* Active Phone Box */}
                <div className="rounded-lg border bg-muted/40 p-4">
                    <p className="mb-1 text-xs font-semibold uppercase tracking-wider text-muted-foreground">
                        Nomor WhatsApp Aktif
                    </p>
                    <p className="font-mono text-2xl font-bold tracking-tight text-foreground">
                        {waStatus.phoneNumber
                            ? formatIndonesianPhone(waStatus.phoneNumber)
                            : 'Belum Tertaut'}
                    </p>

                    {waStatus.isConnected ? (
                        <div className="mt-2.5 flex items-center text-xs font-medium text-emerald-600 dark:text-emerald-400">
                            <CheckCircle2 className="mr-1.5 h-4 w-4" />
                            Gateway aktif — Bot AI &amp; notifikasi otomatis siap mengirim pesan
                        </div>
                    ) : waStatus.serverOnline ? (
                        <div className="mt-2.5 flex items-center text-xs font-medium text-amber-600 dark:text-amber-400">
                            <Clock className="mr-1.5 h-4 w-4" />
                            Server Node.js aktif, silakan pindai QR Code di sebelah kanan
                        </div>
                    ) : (
                        <div className="mt-2.5 flex items-start gap-1.5 text-xs font-medium text-destructive">
                            <AlertTriangle className="mt-0.5 h-4 w-4 shrink-0" />
                            <span>
                                {waStatus.errorMessage ??
                                    'Server Node.js Baileys tidak merespons. Pastikan layanan gateway menyala.'}
                            </span>
                        </div>
                    )}
                </div>

                {/* Diagnostic Info */}
                <div className="space-y-2 rounded-lg border p-3.5 text-xs">
                    <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                            {waStatus.serverOnline ? (
                                <Server className="h-3.5 w-3.5 text-emerald-600" />
                            ) : (
                                <ServerOff className="h-3.5 w-3.5 text-destructive" />
                            )}
                            Server Gateway
                        </span>
                        <span
                            className={`font-medium ${
                                waStatus.serverOnline
                                    ? 'text-emerald-600 dark:text-emerald-400'
                                    : 'text-destructive'
                            }`}
                        >
                            {waStatus.serverOnline ? 'Online' : 'Offline'}
                        </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                        <span className="text-muted-foreground">Endpoint URL</span>
                        <span className="max-w-[220px] truncate font-mono text-foreground">
                            {waStatus.gatewayUrl ?? 'Belum diset (.env)'}
                        </span>
                    </div>

                    <div className="flex items-center justify-between gap-2">
                        <span className="flex items-center gap-1.5 text-muted-foreground">
                            <KeyRound className="h-3.5 w-3.5" />
                            Token Gateway
                        </span>
                        <Badge
                            variant="outline"
                            className={`text-xs font-normal ${
                                waStatus.hasToken
                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                    : 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                            }`}
                        >
                            {waStatus.hasToken ? 'Terkonfigurasi' : 'Belum Diset'}
                        </Badge>
                    </div>

                    <div className="flex items-center justify-between gap-2 border-t pt-2">
                        <span className="text-muted-foreground">Pengecekan Terakhir</span>
                        <span className="font-mono text-muted-foreground">
                            {waStatus.checkedAt} WIB
                        </span>
                    </div>
                </div>
            </CardContent>

            {waStatus.isConnected && (
                <CardFooter className="mt-auto pt-2 pb-6">
                    <Button
                        type="button"
                        variant="destructive"
                        className="w-full"
                        onClick={handleLogout}
                    >
                        <LogOut className="mr-2 h-4 w-4" />
                        Putuskan Sesi WhatsApp
                    </Button>
                </CardFooter>
            )}

            <WaAlert
                open={alertConfig.open}
                onOpenChange={(val) =>
                    setAlertConfig((prev) => ({ ...prev, open: val }))
                }
                type={alertConfig.type}
            />
        </Card>
    );
}
