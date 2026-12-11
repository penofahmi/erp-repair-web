import { Head, router } from '@inertiajs/react';
import { PackageX, Search, SlidersHorizontal, X } from 'lucide-react';
import { useState } from 'react';

import { FloatingChatbot } from '@/components/chatbot/floating-chatbot';
import { BookingModal } from '@/components/landing/booking-modal';
import { Footer } from '@/components/landing/footer';
import { Navbar } from '@/components/landing/navbar';
import { ProductCard } from '@/components/landing/product-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { useFlashToast } from '@/hooks/use-flash-toast';
import type { LandingProduct } from '@/types/landing';

const STATUS_TABS = [
    { value: 'all', label: 'Semua Unit' },
    { value: 'ready', label: 'Tersedia' },
    { value: 'booked', label: 'Di-Booking' },
    { value: 'sold', label: 'Terjual' },
];

export default function CatalogPage({ products, brands = [], filters, store }: any) {
    useFlashToast();

    const [searchQuery, setSearchQuery] = useState(filters?.q || '');
    const [selectedBrand, setSelectedBrand] = useState(filters?.brand || 'all');
    const [selectedStatus, setSelectedStatus] = useState(filters?.status || 'all');
    const [bookingLaptop, setBookingLaptop] = useState<LandingProduct | null>(null);

    const applyFilters = (q: string, brand: string, status: string) => {
        const params: Record<string, string> = {};
        if (q.trim()) params.q = q.trim();
        if (brand && brand !== 'all') params.brand = brand;
        if (status && status !== 'all') params.status = status;

        router.get('/katalog', params, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearch = (e: React.FormEvent) => {
        e.preventDefault();
        applyFilters(searchQuery, selectedBrand, selectedStatus);
    };

    const handleBrandChange = (value: string) => {
        setSelectedBrand(value);
        applyFilters(searchQuery, value, selectedStatus);
    };

    const handleStatusChange = (value: string) => {
        setSelectedStatus(value);
        applyFilters(searchQuery, selectedBrand, value);
    };

    const handleResetFilters = () => {
        setSearchQuery('');
        setSelectedBrand('all');
        setSelectedStatus('all');
        applyFilters('', 'all', 'all');
    };

    const parsePaginationLabel = (raw: string) => {
        const lower = raw.toLowerCase();
        if (lower.includes('prev')) return '‹ Sebelumnya';
        if (lower.includes('next')) return 'Selanjutnya ›';
        return raw.replace(/&laquo;/g, '').replace(/&raquo;/g, '').trim();
    };

    const isFiltered = Boolean(
        searchQuery.trim() || selectedBrand !== 'all' || selectedStatus !== 'all',
    );

    return (
        <div className="dark relative flex min-h-screen flex-col overflow-x-clip bg-background pt-28 font-sans text-foreground selection:bg-primary/30 selection:text-primary-foreground sm:pt-32">
            <Head title={`Katalog Laptop | ${store?.store_name || 'Anugerah Computer'}`} />

            {/* Background elements */}
            <div className="pointer-events-none absolute inset-0 z-0 overflow-hidden">
                <div className="absolute inset-0 bg-[linear-gradient(to_right,#80808012_1px,transparent_1px),linear-gradient(to_bottom,#80808012_1px,transparent_1px)] bg-[size:24px_24px]" />
                <div className="absolute -top-[20%] -left-[10%] h-[900px] w-[900px] rounded-full bg-primary/10 blur-[120px]" />
            </div>

            <Navbar store={store} />

            <main className="relative z-10 container mx-auto mb-24 flex-grow px-4 md:px-6">
                <div className="mb-8 text-center md:mb-10 md:text-left">
                    <span className="mb-2 inline-block text-xs font-bold tracking-widest text-primary uppercase">
                        Etalase Stok Unit
                    </span>
                    <h1 className="text-3xl font-extrabold tracking-tight text-white sm:text-4xl lg:text-5xl">
                        Katalog Lengkap
                    </h1>
                    <p className="mt-3 max-w-2xl text-sm text-zinc-400 sm:text-base">
                        Jelajahi seluruh stok laptop kami. Klik unit untuk melihat galeri berbagai angle, spesifikasi lengkap, atau langsung booking.
                    </p>
                </div>

                {/* Filter & Search Bar */}
                <div className="mb-6 space-y-3 rounded-3xl border border-white/10 bg-white/5 p-3.5 backdrop-blur-xl sm:p-4">
                    <div className="flex flex-col gap-3 md:flex-row md:items-center">
                        <form onSubmit={handleSearch} className="relative flex flex-1 items-center gap-2">
                            <div className="relative flex-1">
                                <Search className="pointer-events-none absolute top-1/2 left-3.5 h-4 w-4 -translate-y-1/2 text-zinc-400" />
                                <Input
                                    value={searchQuery}
                                    onChange={(e) => setSearchQuery(e.target.value)}
                                    placeholder="Cari nama laptop, RAM, prosesor, VGA..."
                                    className="h-12 w-full rounded-xl border-white/10 bg-black/30 pr-9 pl-10 text-sm text-white placeholder:text-zinc-500 focus-visible:border-primary focus-visible:ring-primary"
                                />
                                {searchQuery && (
                                    <button
                                        type="button"
                                        onClick={() => {
                                            setSearchQuery('');
                                            applyFilters('', selectedBrand, selectedStatus);
                                        }}
                                        aria-label="Hapus pencarian"
                                        className="absolute top-1/2 right-2.5 -translate-y-1/2 rounded-full p-1 text-zinc-400 hover:bg-white/10 hover:text-white"
                                    >
                                        <X className="h-3.5 w-3.5" />
                                    </button>
                                )}
                            </div>
                            <Button
                                type="submit"
                                className="h-12 shrink-0 rounded-xl bg-primary px-5 text-sm font-bold text-primary-foreground hover:bg-primary/90"
                            >
                                Cari
                            </Button>
                        </form>

                        <div className="flex w-full shrink-0 items-center gap-2.5 md:w-64">
                            <div className="flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-primary/20 bg-primary/10 text-primary">
                                <SlidersHorizontal className="h-4 w-4" />
                            </div>
                            <Select value={selectedBrand} onValueChange={handleBrandChange}>
                                <SelectTrigger className="!h-12 w-full rounded-xl border-white/10 bg-black/30 text-sm text-white focus:ring-primary">
                                    <SelectValue placeholder="Semua Merk" />
                                </SelectTrigger>
                                <SelectContent className="dark border-white/15 bg-zinc-900 text-white">
                                    <SelectItem value="all">Semua Merk</SelectItem>
                                    {brands.map((brand: string) => (
                                        <SelectItem key={brand} value={brand}>
                                            {brand}
                                        </SelectItem>
                                    ))}
                                </SelectContent>
                            </Select>
                        </div>
                    </div>

                    {/* Status Pill Tabs + Counter */}
                    <div className="flex flex-wrap items-center justify-between gap-2 border-t border-white/10 pt-3">
                        <div className="flex flex-wrap items-center gap-1.5">
                            {STATUS_TABS.map((tab) => {
                                const active = selectedStatus === tab.value;
                                return (
                                    <button
                                        key={tab.value}
                                        type="button"
                                        onClick={() => handleStatusChange(tab.value)}
                                        className={`cursor-pointer rounded-full px-3.5 py-1.5 text-xs font-semibold transition-all ${
                                            active
                                                ? 'bg-primary text-primary-foreground shadow-[0_0_15px_-4px_rgba(var(--primary),0.6)]'
                                                : 'border border-white/10 bg-white/5 text-zinc-300 hover:bg-white/10 hover:text-white'
                                        }`}
                                    >
                                        {tab.label}
                                    </button>
                                );
                            })}
                        </div>

                        <div className="flex items-center gap-2 text-xs text-zinc-400">
                            <span>
                                Menampilkan <strong className="text-white">{products.total ?? 0}</strong> unit
                            </span>
                            {isFiltered && (
                                <button
                                    type="button"
                                    onClick={handleResetFilters}
                                    className="cursor-pointer font-semibold text-primary hover:underline"
                                >
                                    Reset
                                </button>
                            )}
                        </div>
                    </div>
                </div>

                {/* Grid Produk */}
                {products.data.length === 0 ? (
                    <div className="mt-8 flex min-h-[340px] flex-col items-center justify-center rounded-3xl border border-dashed border-white/10 bg-white/5 p-8 text-center backdrop-blur-sm sm:p-12">
                        <div className="mb-5 rounded-2xl border border-white/10 bg-white/5 p-4 text-zinc-400 shadow-inner">
                            <PackageX className="h-10 w-10 opacity-60" />
                        </div>
                        <h3 className="text-xl font-bold text-white sm:text-2xl">
                            Laptop Tidak Ditemukan
                        </h3>
                        <p className="mt-2 max-w-sm text-sm text-zinc-400">
                            Maaf, kami tidak menemukan stok yang cocok dengan kriteria pencarian Anda.
                        </p>
                        {isFiltered && (
                            <Button
                                variant="outline"
                                onClick={handleResetFilters}
                                className="mt-6 h-11 rounded-full border-white/15 bg-white/5 px-7 text-white hover:bg-white/10 hover:text-white"
                            >
                                Reset Filter
                            </Button>
                        )}
                    </div>
                ) : (
                    <div className="grid grid-cols-1 gap-6 sm:grid-cols-2 lg:grid-cols-3 xl:gap-7">
                        {products.data.map((laptop: LandingProduct) => (
                            <ProductCard
                                key={laptop.id}
                                laptop={laptop}
                                onBook={(selected) => setBookingLaptop(selected)}
                            />
                        ))}
                    </div>
                )}

                {/* Pagination */}
                {products.last_page > 1 && (
                    <div className="mt-12 flex flex-wrap justify-center gap-2 sm:mt-16">
                        {products.links.map((link: any, idx: number) => {
                            const labelText = parsePaginationLabel(String(link.label));
                            if (link.url === null) {
                                return (
                                    <div
                                        key={idx}
                                        className="flex h-11 items-center justify-center rounded-xl border border-white/5 bg-white/5 px-4 text-sm text-zinc-500 opacity-50"
                                    >
                                        {labelText}
                                    </div>
                                );
                            }

                            return (
                                <button
                                    key={idx}
                                    type="button"
                                    onClick={() => {
                                        let targetUrl = link.url;
                                        try {
                                            const parsed = new URL(link.url, window.location.origin);
                                            targetUrl = `${parsed.pathname}${parsed.search}`;
                                        } catch {
                                            // keep original url
                                        }
                                        router.get(
                                            targetUrl,
                                            {},
                                            { preserveScroll: true, preserveState: true },
                                        );
                                    }}
                                    className={`flex h-11 min-w-[2.75rem] cursor-pointer items-center justify-center rounded-xl border px-4 text-sm font-medium transition-all ${
                                        link.active
                                            ? 'border-primary bg-primary text-primary-foreground shadow-[0_0_20px_-5px_rgba(var(--primary),0.5)]'
                                            : 'border-white/10 bg-white/5 text-white hover:border-white/20 hover:bg-white/10'
                                    }`}
                                >
                                    {labelText}
                                </button>
                            );
                        })}
                    </div>
                )}
            </main>

            <Footer store={store} />
            <FloatingChatbot />
            <BookingModal
                laptop={bookingLaptop}
                store={store}
                onClose={() => setBookingLaptop(null)}
            />
        </div>
    );
}
