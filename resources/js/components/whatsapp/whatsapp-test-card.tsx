import { useForm } from '@inertiajs/react';
import { Loader2, Phone, Send } from 'lucide-react';

import { Button } from '@/components/ui/button';
import {
    Card,
    CardContent,
    CardDescription,
    CardHeader,
    CardTitle,
} from '@/components/ui/card';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { formatIndonesianPhone } from '@/lib/utils';
import type { WaStatus } from '@/types/whatsapp';

export function WaTestCard({ waStatus }: { waStatus: WaStatus }) {
    const { data, setData, post, processing, errors, transform } = useForm({
        phone: '',
        message: 'Halo! Ini pesan uji coba dari sistem Anugerah Computer. Koneksi WhatsApp Gateway berjalan normal.',
    });

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        let cleanPhone = data.phone.replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.substring(1);
        else if (cleanPhone.startsWith('8')) cleanPhone = '62' + cleanPhone;

        transform((current) => ({
            ...current,
            phone: cleanPhone,
        }));

        post('/config/wa/test-message', {
            preserveScroll: true,
        });
    };

    const isDisabled = !waStatus.isConnected || processing;

    return (
        <Card>
            <CardHeader className="pb-4">
                <CardTitle className="flex items-center gap-2 text-base">
                    <Send className="h-4 w-4 text-primary" />
                    Uji Kirim Pesan WhatsApp
                </CardTitle>
                <CardDescription>
                    Pastikan gateway benar-benar mampu mengirim pesan keluar ke nomor WhatsApp tujuan.
                </CardDescription>
            </CardHeader>

            <CardContent>
                <form onSubmit={handleSubmit} className="grid gap-4 md:grid-cols-12">
                    <div className="space-y-2 md:col-span-4">
                        <Label htmlFor="wa-test-phone">Nomor Tujuan</Label>
                        <div className="relative">
                            <Phone className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                            <Input
                                id="wa-test-phone"
                                type="tel"
                                placeholder="0812-3456-7890"
                                className="pl-9 font-mono"
                                value={data.phone}
                                onChange={(e) => setData('phone', formatIndonesianPhone(e.target.value))}
                                disabled={isDisabled}
                                required
                            />
                        </div>
                        <InputError message={errors.phone} />
                    </div>

                    <div className="space-y-2 md:col-span-6">
                        <Label htmlFor="wa-test-message">Isi Pesan Uji Coba</Label>
                        <Textarea
                            id="wa-test-message"
                            rows={2}
                            className="min-h-[38px] resize-none"
                            value={data.message}
                            onChange={(e) => setData('message', e.target.value)}
                            disabled={isDisabled}
                            required
                        />
                        <InputError message={errors.message} />
                    </div>

                    <div className="flex items-end md:col-span-2">
                        <Button
                            type="submit"
                            className="w-full"
                            disabled={isDisabled}
                        >
                            {processing ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Mengirim...
                                </>
                            ) : (
                                <>
                                    <Send className="mr-2 h-4 w-4" />
                                    Kirim Tes
                                </>
                            )}
                        </Button>
                    </div>
                </form>

                {!waStatus.isConnected && (
                    <p className="mt-3 text-xs text-muted-foreground">
                        * Tombol kirim tes aktif otomatis setelah status WhatsApp <strong>Terhubung</strong>.
                    </p>
                )}
            </CardContent>
        </Card>
    );
}

