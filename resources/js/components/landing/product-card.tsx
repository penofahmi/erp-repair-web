import { Link, router } from '@inertiajs/react';
import { Camera, Eye, Laptop, Layers, ShieldCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import type { LandingProduct } from '@/types/landing';

interface ProductCardProps {
    laptop: LandingProduct;
    onBook?: (laptop: LandingProduct) => void;
}

export function ProductCard({ laptop, onBook }: ProductCardProps) {
    const isReady = laptop.status === 'ready';
    const isBooked = laptop.status === 'booked';
    const detailUrl = `/katalog/${laptop.slug}`;
    const photoCount = laptop.images_count ?? (laptop.image ? 1 : 0);
    const variantsCount = laptop.variants_count ?? 1;
    const stockQty = laptop.stock_qty ?? (isReady ? 1 : 0);
    const hasMultipleVariants = variantsCount > 1;

    const statusBadge = isReady ? (
        <span className="inline-flex shrink-0 items-center rounded-full border border-emerald-500/40 bg-black/70 px-2.5 py-1 text-xs font-bold tracking-wide text-emerald-300 backdrop-blur-md">
            {stockQty > 1 ? `Ready • ${stockQty} Unit` : 'Tersedia'}
        </span>
    ) : isBooked ? (
        <span className="inline-flex shrink-0 items-center rounded-full border border-amber-500/40 bg-black/70 px-2.5 py-1 text-xs font-bold tracking-wide text-amber-300 backdrop-blur-md">
            Di-Booking
        </span>
    ) : (
        <span className="inline-flex shrink-0 items-center rounded-full border border-white/25 bg-black/70 px-2.5 py-1 text-xs font-bold tracking-wide text-zinc-200 backdrop-blur-md">
            {laptop.status === 'sold' ? 'Terjual' : laptop.status}
        </span>
    );

    const handleBookClick = () => {
        if (!isReady) return;
        if (hasMultipleVariants) {
            router.visit(detailUrl);
            return;
        }
        if (onBook) {
            onBook(laptop);
        } else {
            router.visit(detailUrl);
        }
    };

    return (
        <div className="group flex h-full flex-col justify-between overflow-hidden rounded-3xl border border-white/10 bg-white/5 shadow-[0_4px_30px_rgba(0,0,0,0.45)] backdrop-blur-3xl transition-all duration-500 hover:-translate-y-1.5 hover:border-primary/40 hover:bg-white/10 hover:shadow-[0_0_40px_-10px_rgba(var(--primary),0.4)]">
            {/* Foto Rasio 4:3 Seragam & Responsif */}
            <Link
                href={detailUrl}
                className="relative block aspect-[4/3] w-full overflow-hidden bg-black/50"
            >
                {laptop.image ? (
                    <img
                        src={laptop.image}
                        alt={laptop.name}
                        loading="lazy"
                        className="h-full w-full object-cover transition-transform duration-700 group-hover:scale-105"
                    />
                ) : (
                    <div className="flex h-full w-full flex-col items-center justify-center gap-2 text-zinc-500">
                        <Laptop className="h-10 w-10 opacity-40" />
                        <span className="text-xs">Belum ada foto</span>
                    </div>
                )}
                <div className="pointer-events-none absolute inset-0 bg-gradient-to-t from-black/75 via-black/10 to-transparent" />

                {/* Status Badge di kanan atas gambar agar ruang judul lega di HP */}
                <div className="absolute top-3 right-3">{statusBadge}</div>

                {/* Indikator Multi-Foto */}
                {photoCount > 1 && (
                    <span className="absolute bottom-3 left-3 inline-flex items-center gap-1.5 rounded-full border border-white/15 bg-black/65 px-2.5 py-1 text-xs font-medium text-white backdrop-blur-md">
                        <Camera className="h-3.5 w-3.5 text-primary" />
                        {photoCount} Foto
                    </span>
                )}

                {/* Garansi Badge */}
                {(laptop.warranty_days ?? 0) > 0 && (
                    <span className="absolute right-3 bottom-3 inline-flex items-center gap-1 rounded-full border border-emerald-500/30 bg-black/65 px-2.5 py-1 text-xs font-medium text-emerald-300 backdrop-blur-md">
                        <ShieldCheck className="h-3.5 w-3.5" />
                        Garansi {laptop.warranty_days} Hari
                    </span>
                )}
            </Link>

            {/* Body Info */}
            <div className="flex flex-grow flex-col p-5 sm:p-6">
                <div className="mb-1 flex flex-wrap items-center gap-2">
                    {laptop.brand && (
                        <span className="text-xs font-semibold tracking-wider text-primary/90 uppercase">
                            {laptop.brand}
                        </span>
                    )}
                    {hasMultipleVariants && (
                        <span className="inline-flex items-center gap-1 rounded-full border border-primary/30 bg-primary/15 px-2 py-0.5 text-xs font-semibold text-primary">
                            <Layers className="h-3 w-3" />
                            {variantsCount} Varian Spek
                        </span>
                    )}
                </div>
                <Link href={detailUrl} className="block">
                    <h3 className="line-clamp-2 text-lg leading-snug font-bold text-white transition-colors group-hover:text-primary sm:text-xl">
                        {laptop.name}
                    </h3>
                </Link>
                <p className="mt-2.5 line-clamp-2 text-sm leading-relaxed text-zinc-300">
                    {laptop.specs}
                </p>
            </div>

            {/* Footer Harga & Aksi */}
            <div className="mt-auto space-y-3 border-t border-white/10 bg-black/40 p-5 backdrop-blur-md transition-colors group-hover:bg-primary/10 sm:p-6">
                <div className="flex items-baseline justify-between gap-2">
                    <span className="text-xs text-zinc-400">Harga Cash</span>
                    <span className="text-xl font-extrabold tracking-tight text-white sm:text-2xl">
                        {laptop.price}
                    </span>
                </div>

                <div className="grid grid-cols-2 gap-2.5">
                    <Button
                        asChild
                        variant="outline"
                        className="h-11 rounded-xl border-white/15 bg-white/5 px-3 text-xs font-semibold text-white hover:bg-white/15 hover:text-white sm:text-sm"
                    >
                        <Link href={detailUrl}>
                            <Eye className="mr-1.5 h-4 w-4" />
                            Detail Unit
                        </Link>
                    </Button>
                    <Button
                        type="button"
                        disabled={!isReady}
                        onClick={handleBookClick}
                        className={
                            isReady
                                ? 'h-11 cursor-pointer rounded-xl bg-primary px-3 text-xs font-bold text-primary-foreground shadow-[0_0_20px_-5px_rgba(var(--primary),0.5)] transition-all hover:bg-primary/90 sm:text-sm'
                                : 'h-11 rounded-xl border border-white/5 bg-white/10 px-3 text-xs text-zinc-500 sm:text-sm'
                        }
                    >
                        {isReady
                            ? hasMultipleVariants
                                ? 'Pilih Varian'
                                : 'Booking'
                            : isBooked
                              ? 'Di-Booking'
                              : 'Terjual'}
                    </Button>
                </div>
            </div>
        </div>
    );
}
