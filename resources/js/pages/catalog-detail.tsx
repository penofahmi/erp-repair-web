import { Head, Link } from '@inertiajs/react';
import {
    ArrowLeft,
    CalendarCheck,
    Check,
    Clock,
    Cpu,
    HardDrive,
    Laptop,
    Layers,
    MapPin,
    MemoryStick,
    MessageCircle,
    Monitor,
    Share2,
    ShieldCheck,
    Sparkles,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { BookingModal } from '@/components/landing/booking-modal';
import { Footer } from '@/components/landing/footer';
import { Navbar } from '@/components/landing/navbar';
import { ProductCard } from '@/components/landing/product-card';
import { ProductGalleryCarousel } from '@/components/landing/product-gallery-carousel';
import { Button } from '@/components/ui/button';
import { useFlashToast } from '@/hooks/use-flash-toast';
import type { LandingProduct, LandingProductDetail } from '@/types/landing';

interface CatalogDetailProps {
    product: LandingProductDetail;
    relatedProducts?: LandingProduct[];
    store?: {
        store_name?: string;
        phone?: string;
        whatsapp_url?: string;
        address?: string;
        open_hours?: string;
        logo_path?: string | null;
        [key: string]: any;
    };
}

function extractStoreWaPhone(store?: CatalogDetailProps['store']): string {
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

export default function CatalogDetailPage({
    product,
    relatedProducts = [],
    store,
}: CatalogDetailProps) {
    useFlashToast();

    const variants = product.variants ?? [];
    const defaultVariant =
        variants.find((v) => v.stock_qty > 0) ?? variants[0] ?? null;

    const [selectedVariantId, setSelectedVariantId] = useState<number | null>(
        defaultVariant?.id ?? null,
    );
    const [bookingLaptop, setBookingLaptop] = useState<LandingProduct | null>(null);
    const [copiedLink, setCopiedLink] = useState(false);

    const activeVariant =
        variants.find((v) => v.id === selectedVariantId) ?? defaultVariant;
    const hasMultipleVariants = variants.length > 1;

    const activeStatus = activeVariant ? activeVariant.status : product.status;
    const activeStockQty = activeVariant
        ? activeVariant.stock_qty
        : (product.stock_qty ?? (product.status === 'ready' ? 1 : 0));
    const activePrice = activeVariant ? activeVariant.price : product.price;
    const activeSpecs = activeVariant ? activeVariant.specs : product.specs;
    const activeProcessor = activeVariant ? activeVariant.processor : product.processor;
    const activeRam = activeVariant ? activeVariant.ram : product.ram;
    const activeStorage = activeVariant ? activeVariant.storage : product.storage;
    const activeVga = activeVariant ? activeVariant.vga : product.vga;
    const activeNotes =
        activeVariant?.condition_notes?.trim() || product.condition_notes?.trim() || '';

    const isReady = activeStatus === 'ready';
    const isBooked = activeStatus === 'booked';
    const storeName = store?.store_name || 'Anugerah Computer';

    const buildBookingTarget = (): LandingProduct => ({
        ...product,
        price: activePrice,
        specs: activeSpecs,
        status: activeStatus,
        selected_variant_id: activeVariant?.id ?? null,
        selected_variant_label: hasMultipleVariants ? activeVariant?.label ?? null : null,
    });

    const buildWhatsappOrderLink = () => {
        const waPhone = extractStoreWaPhone(store);
        const currentUrl =
            typeof window !== 'undefined' ? window.location.href : `/katalog/${product.slug}`;
        const unitTitle =
            hasMultipleVariants && activeVariant
                ? `${product.name} (${activeVariant.label})`
                : product.name;

        const message = [
            `Halo ${storeName}, saya tertarik dengan laptop berikut dari katalog website:`,
            '',
            `Unit: *${unitTitle}*`,
            `Harga: *${activePrice}*`,
            `Spek: ${activeSpecs}`,
            `Link: ${currentUrl}`,
            '',
            isReady
                ? 'Apakah unit ini masih ready? Saya ingin tanya kondisi / pesan unit ini.'
                : 'Apakah ada unit serupa dengan spesifikasi & harga mendekati ini?',
        ].join('\n');

        return `https://wa.me/${waPhone}?text=${encodeURIComponent(message)}`;
    };

    const handleShareLink = async () => {
        const shareUrl = typeof window !== 'undefined' ? window.location.href : '';
        if (!shareUrl) return;

        if (typeof navigator !== 'undefined' && navigator.share) {
            try {
                await navigator.share({
                    title: `${product.name} - ${storeName}`,
                    text: `${product.name} (${product.price}) — ${product.specs}`,
                    url: shareUrl,
                });
                return;
            } catch {
                // fallback ke clipboard bila user cancel native share
            }
        }

        try {
            await navigator.clipboard.writeText(shareUrl);
            setCopiedLink(true);
            toast.success('Link unit disalin! Siap dibagikan ke WhatsApp atau media sosial.');
            setTimeout(() => setCopiedLink(false), 2000);
        } catch {
            toast.error('Gagal menyalin link unit.');
        }
    };

    const statusBadge = isReady ? (
        <span className="inline-flex items-center rounded-full border border-emerald-500/30 bg-emerald-500/15 px-3 py-1 text-xs font-bold text-emerald-300">
            {activeStockQty > 1 ? `Tersedia • ${activeStockQty} Unit` : 'Tersedia'}
        </span>
    ) : isBooked ? (
        <span className="inline-flex items-center rounded-full border border-amber-500/30 bg-amber-500/15 px-3 py-1 text-xs font-bold text-amber-300">
            Sedang Di-Booking
        </span>
    ) : (
        <span className="inline-flex items-center rounded-full border border-white/15 bg-white/10 px-3 py-1 text-xs font-bold text-zinc-300">
            Terjual
        </span>
    );

    const specItems = [
        { label: 'Merek', value: product.brand || '-', icon: Laptop },
        { label: 'Prosesor', value: activeProcessor || '-', icon: Cpu },
        { label: 'RAM', value: activeRam || '-', icon: MemoryStick },
        { label: 'Penyimpanan', value: activeStorage || '-', icon: HardDrive },
        { label: 'VGA', value: activeVga || '-', icon: Monitor },
        {
            label: 'Garansi Toko',
            value: product.warranty_days > 0 ? `${product.warranty_days} Hari` : 'Sesuai Kesepakatan',
            icon: ShieldCheck,
        },
    ];

    return (
        <div className="dark relative flex min-h-screen flex-col overflow-x-clip bg-background pt-28 pb-24 font-sans text-foreground selection:bg-primary/30 selection:text-primary-foreground sm:pt-32 lg:pb-0">
            <Head title={`${product.name} | ${storeName}`} />

            {/* Background glow konsisten dengan welcome & catalog */}
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]" />
                <div className="absolute -top-[15%] -left-[10%] h-[700px] w-[700px] rounded-full bg-primary/10 blur-[120px]" />
            </div>

            <Navbar store={store} />

            <main className="relative z-10 container mx-auto mb-20 flex-grow px-4 md:px-6">
                {/* Breadcrumb & Share */}
                <div className="mb-6 flex flex-wrap items-center justify-between gap-3">
                    <div className="flex items-center gap-2 text-xs text-zinc-400 sm:text-sm">
                        <Link
                            href="/katalog"
                            className="inline-flex items-center gap-1.5 rounded-full border border-white/10 bg-white/5 px-3 py-1.5 font-medium text-white transition-colors hover:border-primary/40 hover:bg-white/10"
                        >
                            <ArrowLeft className="h-3.5 w-3.5" />
                            Kembali ke Katalog
                        </Link>
                        <span className="hidden text-zinc-600 sm:inline">/</span>
                        <span className="hidden max-w-[260px] truncate text-zinc-300 sm:inline">
                            {product.name}
                        </span>
                    </div>

                    <Button
                        type="button"
                        size="sm"
                        variant="outline"
                        onClick={handleShareLink}
                        className="h-9 rounded-full border-white/15 bg-white/5 px-3.5 text-xs text-white hover:bg-white/15 hover:text-white"
                    >
                        {copiedLink ? (
                            <>
                                <Check className="mr-1.5 h-3.5 w-3.5 text-emerald-400" />
                                Link Disalin
                            </>
                        ) : (
                            <>
                                <Share2 className="mr-1.5 h-3.5 w-3.5" />
                                Bagikan Unit
                            </>
                        )}
                    </Button>
                </div>

                {/* Main Responsive 2-Column Split */}
                <div className="grid grid-cols-1 gap-8 lg:grid-cols-12 lg:gap-10">
                    {/* KIRI: Galeri Swipe Multi-Angle (Sticky di Desktop) */}
                    <div className="lg:sticky lg:top-28 lg:col-span-7 lg:self-start">
                        <ProductGalleryCarousel
                            key={product.id}
                            images={product.images}
                            productName={product.name}
                        />
                    </div>

                    {/* KANAN: Info Unit, Harga, Dual CTA Web & WA, Spesifikasi */}
                    <div className="space-y-6 lg:col-span-5">
                        {/* Header Info */}
                        <div className="space-y-3">
                            <div className="flex flex-wrap items-center gap-2">
                                {product.brand && (
                                    <span className="rounded-full border border-primary/30 bg-primary/15 px-3 py-1 text-xs font-bold tracking-wider text-primary uppercase">
                                        {product.brand}
                                    </span>
                                )}
                                {statusBadge}
                                {product.warranty_days > 0 && (
                                    <span className="inline-flex items-center gap-1 rounded-full border border-white/10 bg-white/5 px-3 py-1 text-xs font-medium text-zinc-200">
                                        <ShieldCheck className="h-3.5 w-3.5 text-emerald-400" />
                                        Garansi {product.warranty_days} Hari
                                    </span>
                                )}
                            </div>

                            <h1 className="text-2xl leading-tight font-extrabold tracking-tight text-white sm:text-3xl">
                                {product.name}
                            </h1>

                            <div className="rounded-2xl border border-white/10 bg-white/5 p-4 backdrop-blur-xl">
                                <p className="text-xs font-medium text-zinc-400">Harga Cash Unit</p>
                                <p className="mt-0.5 text-3xl font-black tracking-tight text-primary sm:text-4xl">
                                    {activePrice}
                                </p>
                                <p className="mt-1.5 text-xs text-zinc-400">
                                    Sudah lulus Quality Control toko • Cek fisik sepuasnya sebelum bayar di tempat.
                                </p>
                            </div>

                            {hasMultipleVariants && (
                                <div className="space-y-2.5 rounded-2xl border border-white/10 bg-white/5 p-4">
                                    <div className="flex items-center justify-between">
                                        <span className="inline-flex items-center gap-1.5 text-xs font-semibold tracking-wider text-zinc-300 uppercase">
                                            <Layers className="h-3.5 w-3.5 text-primary" />
                                            Pilih Varian Spesifikasi
                                        </span>
                                        <span className="text-xs text-zinc-400">
                                            {variants.length} pilihan
                                        </span>
                                    </div>
                                    <div className="grid grid-cols-1 gap-2">
                                        {variants.map((variant) => {
                                            const isSelected = activeVariant?.id === variant.id;
                                            const variantReady = variant.stock_qty > 0;
                                            return (
                                                <button
                                                    key={variant.id}
                                                    type="button"
                                                    onClick={() => setSelectedVariantId(variant.id)}
                                                    className={`flex items-center justify-between gap-3 rounded-xl border px-3.5 py-2.5 text-left transition-all ${
                                                        isSelected
                                                            ? 'border-primary bg-primary/15 ring-1 ring-primary/40'
                                                            : 'border-white/10 bg-black/25 hover:border-white/25 hover:bg-white/5'
                                                    } ${!variantReady ? 'opacity-65' : ''}`}
                                                >
                                                    <div className="min-w-0 flex-1">
                                                        <p className="truncate text-sm font-semibold text-white">
                                                            {variant.label}
                                                        </p>
                                                        <p className="mt-0.5 truncate text-xs text-zinc-400">
                                                            {variantReady
                                                                ? `Tersedia ${variant.stock_qty} unit`
                                                                : variant.booked_qty > 0
                                                                  ? 'Sedang di-booking'
                                                                  : 'Terjual'}
                                                        </p>
                                                    </div>
                                                    <span className="shrink-0 font-mono text-sm font-bold text-primary">
                                                        {variant.price}
                                                    </span>
                                                </button>
                                            );
                                        })}
                                    </div>
                                </div>
                            )}
                        </div>

                        {/* Panel Pemesanan Dual-Channel (Web Booking + WhatsApp) */}
                        <div className="space-y-3 rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5">
                            <p className="text-xs font-semibold tracking-wider text-zinc-400 uppercase">
                                Pilih Cara Pemesanan
                            </p>

                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-2 lg:grid-cols-1 xl:grid-cols-2">
                                <Button
                                    type="button"
                                    size="lg"
                                    disabled={!isReady}
                                    onClick={() => setBookingLaptop(buildBookingTarget())}
                                    className={
                                        isReady
                                            ? 'h-12 w-full cursor-pointer rounded-xl bg-primary font-bold text-primary-foreground shadow-[0_0_20px_-5px_rgba(var(--primary),0.5)] hover:bg-primary/90'
                                            : 'h-12 w-full rounded-xl border border-white/10 bg-white/10 text-zinc-500'
                                    }
                                >
                                    <CalendarCheck className="mr-2 h-4 w-4" />
                                    {isReady
                                        ? 'Booking via Web'
                                        : isBooked
                                          ? 'Sedang Di-Booking'
                                          : 'Unit Terjual'}
                                </Button>

                                <Button
                                    asChild
                                    size="lg"
                                    className="h-12 w-full rounded-xl bg-emerald-600 font-bold text-white hover:bg-emerald-500"
                                >
                                    <a
                                        href={buildWhatsappOrderLink()}
                                        target="_blank"
                                        rel="noopener noreferrer"
                                    >
                                        <MessageCircle className="mr-2 h-4 w-4" />
                                        {isReady ? 'Pesan / Tanya WA' : 'Tanya Unit Serupa'}
                                    </a>
                                </Button>
                            </div>

                            <div className="grid grid-cols-1 gap-1.5 pt-1 text-xs text-zinc-400">
                                <p>
                                    • <strong className="text-zinc-200">Booking via Web:</strong> Kunci unit 24 jam tanpa DP online, langsung dapat kode booking.
                                </p>
                                <p>
                                    • <strong className="text-zinc-200">Pesan / Tanya WA:</strong> Konsultasi langsung, minta foto/video tambahan, atau janjian cek unit.
                                </p>
                            </div>
                        </div>

                        {/* Spesifikasi Lengkap */}
                        <div className="space-y-3">
                            <h2 className="text-sm font-bold tracking-wider text-white uppercase">
                                Spesifikasi Utama
                            </h2>
                            <div className="grid grid-cols-2 gap-2.5 sm:gap-3">
                                {specItems.map((spec) => {
                                    const Icon = spec.icon;
                                    return (
                                        <div
                                            key={spec.label}
                                            className="rounded-2xl border border-white/10 bg-white/5 p-3.5"
                                        >
                                            <div className="flex items-center gap-1.5 text-xs text-zinc-400">
                                                <Icon className="h-3.5 w-3.5 text-primary" />
                                                {spec.label}
                                            </div>
                                            <p className="mt-1 text-sm font-semibold break-words text-white">
                                                {spec.value}
                                            </p>
                                        </div>
                                    );
                                })}
                            </div>
                        </div>

                        {/* Catatan Kondisi / Kelengkapan */}
                        <div className="rounded-2xl border border-white/10 bg-white/5 p-4 sm:p-5">
                            <div className="mb-2 flex items-center gap-2 text-sm font-bold text-white">
                                <Sparkles className="h-4 w-4 text-primary" />
                                Catatan Kondisi &amp; Kelengkapan
                            </div>
                            <p className="text-sm leading-relaxed whitespace-pre-wrap text-zinc-300">
                                {activeNotes
                                    ? activeNotes
                                    : 'Unit sudah dicek fungsi layar, keyboard, baterai, port, dan charger oleh teknisi kami. Silakan hubungi WhatsApp atau datang langsung untuk uji coba fisik.'}
                            </p>
                        </div>

                        {/* Info Lokasi Toko */}
                        {(store?.address || store?.open_hours) && (
                            <div className="space-y-2 rounded-2xl border border-white/10 bg-black/30 p-4 text-xs text-zinc-300">
                                {store?.address && (
                                    <div className="flex items-start gap-2">
                                        <MapPin className="mt-0.5 h-4 w-4 shrink-0 text-primary" />
                                        <span>{store.address}</span>
                                    </div>
                                )}
                                {store?.open_hours && (
                                    <div className="flex items-center gap-2">
                                        <Clock className="h-4 w-4 shrink-0 text-primary" />
                                        <span>{store.open_hours}</span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>

                {/* Unit Rekomendasi Lainnya */}
                {relatedProducts.length > 0 && (
                    <section className="mt-16 border-t border-white/10 pt-12 sm:mt-20">
                        <div className="mb-8 flex flex-wrap items-end justify-between gap-4">
                            <div>
                                <h2 className="text-2xl font-extrabold text-white sm:text-3xl">
                                    Unit Ready Lainnya
                                </h2>
                                <p className="mt-1 text-sm text-zinc-400">
                                    Pilihan laptop lain yang sedang tersedia di etalase kami.
                                </p>
                            </div>
                            <Button
                                asChild
                                variant="outline"
                                className="rounded-full border-white/15 bg-white/5 text-white hover:bg-white/10 hover:text-white"
                            >
                                <Link href="/katalog">Lihat Semua Katalog</Link>
                            </Button>
                        </div>

                        <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3">
                            {relatedProducts.map((item) => (
                                <ProductCard
                                    key={item.id}
                                    laptop={item}
                                    onBook={(selected) => setBookingLaptop(selected)}
                                />
                            ))}
                        </div>
                    </section>
                )}
            </main>

            <Footer store={store} />

            {/* Sticky Bottom Bar Khusus Mobile & Tablet (< lg) agar CTA selalu dekat jempol */}
            <div className="fixed inset-x-0 bottom-0 z-40 border-t border-white/15 bg-zinc-950/95 px-4 py-3 backdrop-blur-xl lg:hidden">
                <div className="mx-auto flex max-w-2xl items-center gap-2.5">
                    <div className="min-w-0 flex-1">
                        <p className="truncate text-xs text-zinc-400">
                            {hasMultipleVariants && activeVariant
                                ? `${product.name} • ${activeVariant.label}`
                                : product.name}
                        </p>
                        <p className="text-base font-extrabold text-primary">{activePrice}</p>
                    </div>
                    <Button
                        asChild
                        size="sm"
                        className="h-11 shrink-0 rounded-xl bg-emerald-600 px-3.5 font-bold text-white hover:bg-emerald-500"
                    >
                        <a
                            href={buildWhatsappOrderLink()}
                            target="_blank"
                            rel="noopener noreferrer"
                            aria-label="Pesan via WhatsApp"
                        >
                            <MessageCircle className="mr-1.5 h-4 w-4" />
                            WA
                        </a>
                    </Button>
                    <Button
                        type="button"
                        size="sm"
                        disabled={!isReady}
                        onClick={() => setBookingLaptop(buildBookingTarget())}
                        className={
                            isReady
                                ? 'h-11 shrink-0 rounded-xl bg-primary px-4 font-bold text-primary-foreground hover:bg-primary/90'
                                : 'h-11 shrink-0 rounded-xl bg-white/10 px-4 text-zinc-500'
                        }
                    >
                        {isReady ? 'Booking Web' : isBooked ? 'Di-Booking' : 'Terjual'}
                    </Button>
                </div>
            </div>

            <BookingModal
                laptop={bookingLaptop}
                store={store}
                onClose={() => setBookingLaptop(null)}
            />
        </div>
    );
}

