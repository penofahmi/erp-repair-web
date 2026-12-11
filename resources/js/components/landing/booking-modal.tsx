import { router, useForm } from '@inertiajs/react';
import { AnimatePresence, motion } from 'framer-motion';
import {
    Check,
    CheckCircle2,
    Clock,
    Copy,
    Laptop,
    Loader2,
    MessageCircle,
    ShieldCheck,
    X,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { createPortal } from 'react-dom';
import { toast } from 'sonner';

import { Button } from '@/components/ui/button';
import { formatIndonesianPhone } from '@/lib/utils';
import type { BookingSuccessPayload, LandingProduct } from '@/types/landing';

interface BookingModalProps {
    laptop: LandingProduct | null;
    store?: {
        store_name?: string;
        phone?: string;
        whatsapp_url?: string;
    };
    onClose: () => void;
}

function extractStoreWaPhone(store?: BookingModalProps['store']): string {
    if (store?.whatsapp_url) {
        const match = store.whatsapp_url.match(/(\d{9,15})/);
        if (match) return match[1];
    }
    if (store?.phone) {
        let digits = store.phone.replace(/\D/g, '');
        if (digits.startsWith('0')) digits = '62' + digits.substring(1);
        else if (digits.startsWith('8')) digits = '62' + digits;
        if (digits.length >= 9) return digits;
    }
    return '6282154853612';
}

export function BookingModal({ laptop, store, onClose }: BookingModalProps) {
    const [bookingResult, setBookingResult] = useState<BookingSuccessPayload | null>(null);
    const [copied, setCopied] = useState(false);

    const { data, setData, post, processing, errors, reset, clearErrors } = useForm({
        product_id: laptop?.id ?? 0,
        product_variant_id: laptop?.selected_variant_id ?? null as number | null,
        customer_name: '',
        customer_phone: '',
    });

    const isOpen = laptop !== null || bookingResult !== null;

    useEffect(() => {
        if (laptop) {
            setData((prev) => ({
                ...prev,
                product_id: laptop.id,
                product_variant_id: laptop.selected_variant_id ?? null,
            }));
            setBookingResult(null);
            setCopied(false);
            clearErrors();
        }
    }, [laptop?.id, laptop?.selected_variant_id]);

    useEffect(() => {
        return router.on('flash', (event) => {
            const flash = (event as CustomEvent).detail?.flash;
            const successData = flash?.booking_success as BookingSuccessPayload | undefined;
            if (successData) {
                setBookingResult(successData);
                reset('customer_name', 'customer_phone');
            }
        });
    }, []);

    useEffect(() => {
        if (!isOpen) return;
        const onKeyDown = (e: KeyboardEvent) => {
            if (e.key === 'Escape' && !processing) {
                handleClose();
            }
        };
        document.body.style.overflow = 'hidden';
        window.addEventListener('keydown', onKeyDown);
        return () => {
            document.body.style.overflow = '';
            window.removeEventListener('keydown', onKeyDown);
        };
    }, [isOpen, processing]);

    const handleClose = () => {
        if (processing) return;
        setBookingResult(null);
        setCopied(false);
        clearErrors();
        onClose();
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        if (!laptop) return;

        post('/katalog/book', {
            preserveScroll: true,
        });
    };

    const handleCopyCode = async () => {
        if (!bookingResult) return;
        try {
            await navigator.clipboard.writeText(bookingResult.booking_number);
            setCopied(true);
            toast.success('Kode booking disalin ke clipboard');
            setTimeout(() => setCopied(false), 2000);
        } catch {
            toast.error('Gagal menyalin kode booking');
        }
    };

    const buildWhatsappLink = (result: BookingSuccessPayload) => {
        const waPhone = extractStoreWaPhone(store);
        const storeName = store?.store_name || 'Anugerah Computer';
        const message = [
            `Halo ${storeName}, saya *${result.customer_name}* baru saja melakukan booking laptop melalui website.`,
            '',
            `Kode Booking: *${result.booking_number}*`,
            `Unit: *${result.product_name}*`,
            `Harga: *${result.product_price}*`,
            '',
            'Mohon konfirmasinya, saya berencana datang untuk cek unit dan transaksi di toko. Terima kasih!',
        ].join('\n');

        return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
    };

    const modalContent = (
        <AnimatePresence>
            {isOpen && (
                <div className="dark fixed inset-0 z-[150] flex items-center justify-center p-4">
                    <motion.div
                        initial={{ opacity: 0 }}
                        animate={{ opacity: 1 }}
                        exit={{ opacity: 0 }}
                        onClick={handleClose}
                        className="absolute inset-0 bg-black/70 backdrop-blur-sm"
                    />
                    <motion.div
                        initial={{ opacity: 0, scale: 0.95, y: 20 }}
                        animate={{ opacity: 1, scale: 1, y: 0 }}
                        exit={{ opacity: 0, scale: 0.95, y: 20 }}
                        className="relative max-h-[90vh] w-full max-w-lg overflow-y-auto rounded-3xl border border-white/10 bg-zinc-900/95 p-6 text-white shadow-[0_0_50px_-12px_rgba(0,0,0,0.85)] backdrop-blur-2xl sm:p-8"
                    >
                        <button
                            type="button"
                            onClick={handleClose}
                            disabled={processing}
                            aria-label="Tutup modal"
                            className="absolute top-6 right-6 rounded-full bg-white/5 p-2 text-zinc-400 transition-colors hover:bg-white/10 hover:text-white"
                        >
                            <X className="h-5 w-5" />
                        </button>

                        {bookingResult ? (
                            <div className="space-y-5 pt-1">
                                <div className="flex flex-col items-center text-center">
                                    <div className="mb-3 flex h-14 w-14 items-center justify-center rounded-full border border-emerald-500/30 bg-emerald-500/15 text-emerald-400">
                                        <CheckCircle2 className="h-7 w-7" />
                                    </div>
                                    <h3 className="text-2xl font-bold text-white">
                                        Unit Berhasil Di-Booking!
                                    </h3>
                                    <p className="mt-1.5 text-sm text-zinc-400">
                                        Simpan kode booking Anda dan konfirmasi via WhatsApp agar tim kami segera menyiapkan unitnya.
                                    </p>
                                </div>

                                <div className="flex items-center justify-between rounded-2xl border border-primary/30 bg-primary/10 px-4 py-3.5">
                                    <div>
                                        <p className="text-xs font-medium text-zinc-400">Kode Booking Anda</p>
                                        <p className="font-mono text-lg font-extrabold tracking-wider text-primary">
                                            {bookingResult.booking_number}
                                        </p>
                                    </div>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant="outline"
                                        onClick={handleCopyCode}
                                        className="gap-1.5 rounded-xl border-white/15 bg-white/5 text-white hover:bg-white/15 hover:text-white"
                                    >
                                        {copied ? (
                                            <>
                                                <Check className="h-3.5 w-3.5 text-emerald-400" />
                                                Tersalin
                                            </>
                                        ) : (
                                            <>
                                                <Copy className="h-3.5 w-3.5" />
                                                Salin
                                            </>
                                        )}
                                    </Button>
                                </div>

                                <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4 text-sm">
                                    <div className="flex items-start justify-between gap-3">
                                        <span className="text-zinc-400">Unit Laptop</span>
                                        <span className="text-right font-semibold text-white">
                                            {bookingResult.product_name}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-zinc-400">Harga</span>
                                        <span className="font-bold text-primary">
                                            {bookingResult.product_price}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3">
                                        <span className="text-zinc-400">Atas Nama</span>
                                        <span className="font-medium text-white">
                                            {bookingResult.customer_name}
                                        </span>
                                    </div>
                                    <div className="flex items-center justify-between gap-3 border-t border-white/10 pt-2.5">
                                        <span className="inline-flex items-center gap-1.5 text-zinc-400">
                                            <Clock className="h-3.5 w-3.5 text-amber-400" />
                                            Berlaku Hingga
                                        </span>
                                        <span className="font-medium text-amber-300">
                                            {bookingResult.expires_at}
                                        </span>
                                    </div>
                                </div>

                                <div className="flex flex-col gap-2 pt-1">
                                    <Button
                                        asChild
                                        size="lg"
                                        className="h-12 w-full rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-500"
                                    >
                                        <a
                                            href={buildWhatsappLink(bookingResult)}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                        >
                                            <MessageCircle className="mr-2 h-4 w-4" />
                                            Konfirmasi via WhatsApp Toko
                                        </a>
                                    </Button>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        onClick={handleClose}
                                        className="h-10 w-full rounded-xl text-zinc-400 hover:bg-white/10 hover:text-white"
                                    >
                                        Tutup
                                    </Button>
                                </div>
                            </div>
                        ) : laptop ? (
                            <form onSubmit={handleSubmit} className="space-y-5">
                                <div className="pr-8">
                                    <h3 className="text-2xl font-bold text-white">Booking Unit Laptop</h3>
                                    <p className="mt-1 text-sm text-zinc-400">
                                        Amankan unit pilihan Anda selama 24 jam tanpa biaya DP online.
                                    </p>
                                </div>

                                {/* Preview Laptop */}
                                <div className="flex items-center gap-4 rounded-2xl border border-white/10 bg-white/5 p-3.5">
                                    {laptop.image ? (
                                        <img
                                            src={laptop.image}
                                            alt={laptop.name}
                                            className="h-16 w-20 shrink-0 rounded-xl object-cover"
                                        />
                                    ) : (
                                        <div className="flex h-16 w-20 shrink-0 items-center justify-center rounded-xl bg-white/5 text-zinc-500">
                                            <Laptop className="h-6 w-6" />
                                        </div>
                                    )}
                                    <div className="min-w-0 flex-1">
                                        <p className="truncate font-bold text-white">
                                            {laptop.name}
                                            {laptop.selected_variant_label
                                                ? ` (${laptop.selected_variant_label})`
                                                : ''}
                                        </p>
                                        <p className="line-clamp-1 text-xs text-zinc-400">{laptop.specs}</p>
                                        <p className="mt-1 text-base font-extrabold text-primary">
                                            {laptop.price}
                                        </p>
                                    </div>
                                </div>

                                <div className="flex items-start gap-2.5 rounded-2xl border border-primary/20 bg-primary/10 px-3.5 py-2.5 text-xs text-zinc-200">
                                    <ShieldCheck className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                    <span>
                                        Unit langsung ditahan selama <strong>24 jam</strong>. Pembayaran dilakukan langsung di toko setelah Anda cek fisik unit.
                                    </span>
                                </div>

                                <div className="space-y-4">
                                    <div>
                                        <label
                                            htmlFor="booking_customer_name"
                                            className="mb-2 block text-sm font-medium text-zinc-300"
                                        >
                                            Nama Lengkap <span className="text-rose-400">*</span>
                                        </label>
                                        <input
                                            id="booking_customer_name"
                                            type="text"
                                            required
                                            autoFocus
                                            placeholder="Contoh: Budi Santoso"
                                            value={data.customer_name}
                                            onChange={(e) => setData('customer_name', e.target.value)}
                                            className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 text-sm text-white placeholder-zinc-500 transition-colors focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                                        />
                                        {errors.customer_name && (
                                            <p className="mt-1.5 text-xs text-rose-400">
                                                {errors.customer_name}
                                            </p>
                                        )}
                                    </div>

                                    <div>
                                        <label
                                            htmlFor="booking_customer_phone"
                                            className="mb-2 block text-sm font-medium text-zinc-300"
                                        >
                                            Nomor WhatsApp Aktif <span className="text-rose-400">*</span>
                                        </label>
                                        <input
                                            id="booking_customer_phone"
                                            type="tel"
                                            required
                                            placeholder="+62 812-3456-7890"
                                            value={data.customer_phone}
                                            onChange={(e) =>
                                                setData(
                                                    'customer_phone',
                                                    formatIndonesianPhone(e.target.value),
                                                )
                                            }
                                            className="w-full rounded-xl border border-white/10 bg-white/5 px-4 py-3 font-mono text-sm text-white placeholder-zinc-500 transition-colors focus:border-primary focus:ring-1 focus:ring-primary focus:outline-none"
                                        />
                                        {errors.customer_phone && (
                                            <p className="mt-1.5 text-xs text-rose-400">
                                                {errors.customer_phone}
                                            </p>
                                        )}
                                        {errors.product_id && (
                                            <p className="mt-1.5 text-xs text-rose-400">
                                                {errors.product_id}
                                            </p>
                                        )}
                                    </div>
                                </div>

                                <div className="flex flex-col-reverse gap-2 pt-1 sm:flex-row sm:justify-end">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        onClick={handleClose}
                                        disabled={processing}
                                        className="h-12 rounded-xl text-zinc-400 hover:bg-white/10 hover:text-white"
                                    >
                                        Batal
                                    </Button>
                                    <Button
                                        type="submit"
                                        size="lg"
                                        disabled={processing}
                                        className="h-12 rounded-xl bg-primary px-6 font-bold text-primary-foreground shadow-[0_0_20px_-5px_rgba(var(--primary),0.4)] hover:bg-primary/90"
                                    >
                                        {processing ? (
                                            <>
                                                <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                                Memproses...
                                            </>
                                        ) : (
                                            'Konfirmasi Booking'
                                        )}
                                    </Button>
                                </div>
                            </form>
                        ) : null}
                    </motion.div>
                </div>
            )}
        </AnimatePresence>
    );

    if (typeof document === 'undefined') return null;

    return createPortal(modalContent, document.body);
}
