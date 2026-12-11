import { Loader2, QrCode, ServerOff, Wifi } from 'lucide-react';
import { QRCodeSVG } from 'qrcode.react';

import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import type { WaStatus } from '@/types/whatsapp';

export function WaQrCard({ waStatus }: { waStatus: WaStatus }) {
    return (
        <Card className="flex h-full flex-col justify-between">
            <CardHeader className="pb-2">
                <CardTitle className="flex items-center gap-2 text-base">
                    <QrCode className="h-5 w-5 text-muted-foreground" />
                    Tautkan Perangkat
                </CardTitle>
                <CardDescription>
                    Pindai QR Code menggunakan menu Perangkat Tertaut di WhatsApp HP Anda.
                </CardDescription>
            </CardHeader>

            <CardContent className="flex flex-1 flex-col items-center justify-center p-6">
                {waStatus.isConnected ? (
                    <div className="text-center">
                        <div className="mx-auto mb-5 flex h-20 w-20 items-center justify-center rounded-full bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400">
                            <Wifi className="h-10 w-10" />
                        </div>
                        <p className="text-base font-bold text-emerald-600 dark:text-emerald-400">
                            WhatsApp Tersambung!
                        </p>
                        <p className="mt-1.5 max-w-xs text-sm text-muted-foreground">
                            Bot AI, pengiriman nota PDF otomatis, dan Live Chat web siap digunakan.
                        </p>
                    </div>
                ) : !waStatus.serverOnline ? (
                    <div className="max-w-xs text-center">
                        <div className="mx-auto mb-4 flex h-16 w-16 items-center justify-center rounded-full bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400">
                            <ServerOff className="h-8 w-8" />
                        </div>
                        <p className="text-base font-semibold text-foreground">
                            Server Gateway Offline
                        </p>
                        <p className="mt-1.5 text-xs leading-relaxed text-muted-foreground">
                            QR Code tidak dapat dimuat karena layanan Node.js Baileys belum berjalan atau alamat{' '}
                            <code className="rounded bg-muted px-1 py-0.5 font-mono">WA_GATEWAY_URL</code>{' '}
                            tidak terjangkau. Jalankan service WA Gateway lalu klik <strong>Refresh</strong>.
                        </p>
                    </div>
                ) : (
                    <>
                        <div className="mb-5 rounded-xl border-2 border-border bg-white p-4 shadow-xs">
                            {waStatus.qrCode ? (
                                <QRCodeSVG value={waStatus.qrCode} size={210} />
                            ) : (
                                <div className="flex h-[210px] w-[210px] flex-col items-center justify-center gap-3 bg-slate-50 text-xs text-slate-600">
                                    <Loader2 className="h-6 w-6 animate-spin text-primary" />
                                    <span>Menyiapkan QR Code baru...</span>
                                </div>
                            )}
                        </div>
                        <ol className="space-y-1 text-left text-xs text-muted-foreground">
                            <li>1. Buka WhatsApp di HP toko Anda.</li>
                            <li>
                                2. Pilih <strong>Menu (⋮) / Pengaturan → Perangkat Tertaut</strong>.
                            </li>
                            <li>3. Klik <strong>Tautkan Perangkat</strong> lalu arahkan kamera ke QR di atas.</li>
                        </ol>
                    </>
                )}
            </CardContent>
        </Card>
    );
}
