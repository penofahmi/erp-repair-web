import axios from 'axios';
import {
    Laptop,
    LayoutGrid,
    List,
    PackageSearch,
    Search,
    Wrench,
    X,
} from 'lucide-react';
import { useState } from 'react';
import { toast } from 'sonner';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { cn } from '@/lib/utils';
import type { CartItem, PosProduct, PosSparepart } from '@/types/pos';

interface Props {
    searchQuery: string;
    setSearchQuery: (val: string) => void;
    filteredProducts: PosProduct[];
    filteredSpareparts: PosSparepart[];
    cart: CartItem[];
    addToCart: (item: PosProduct | PosSparepart) => void;
}

type CategoryTab = 'all' | 'laptop' | 'sparepart';

export function PosCatalog({
    searchQuery,
    setSearchQuery,
    filteredProducts,
    filteredSpareparts,
    cart,
    addToCart,
}: Props) {
    const [activeCategory, setActiveCategory] = useState<CategoryTab>('all');
    const [viewMode, setViewMode] = useState<'grid' | 'list'>('grid');

    const formatRupiah = (angka: number) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(angka);

    const handleKeyDown = async (e: React.KeyboardEvent<HTMLInputElement>) => {
        if (e.key === 'Enter' && searchQuery.trim() !== '') {
            e.preventDefault();
            let productsToCheck = filteredProducts;
            let sparepartsToCheck = filteredSpareparts;

            try {
                const [prodRes, spareRes] = await Promise.all([
                    axios.get(`/api/products/search?q=${encodeURIComponent(searchQuery.trim())}`),
                    axios.get(`/api/spare-parts/search?q=${encodeURIComponent(searchQuery.trim())}`),
                ]);
                productsToCheck = Array.isArray(prodRes.data) ? prodRes.data : [];
                sparepartsToCheck = Array.isArray(spareRes.data) ? spareRes.data : [];
            } catch {
                // fallback to current filtered list
            }

            const totalMatches = productsToCheck.length + sparepartsToCheck.length;
            if (totalMatches === 1) {
                if (productsToCheck.length === 1) {
                    addToCart({ ...productsToCheck[0], type: 'product' });
                } else if (sparepartsToCheck.length === 1) {
                    addToCart({ ...sparepartsToCheck[0], type: 'sparepart' });
                }
                setSearchQuery('');
            } else if (totalMatches > 1) {
                toast.info('Pencarian menghasilkan lebih dari 1 barang. Silakan pilih manual.');
            } else {
                toast.error('Barang tidak ditemukan!');
            }
        }
    };

    const totalCount = filteredProducts.length + filteredSpareparts.length;
    const showProducts = activeCategory === 'all' || activeCategory === 'laptop';
    const showSpareparts = activeCategory === 'all' || activeCategory === 'sparepart';

    const isEmpty =
        (activeCategory === 'all' && totalCount === 0) ||
        (activeCategory === 'laptop' && filteredProducts.length === 0) ||
        (activeCategory === 'sparepart' && filteredSpareparts.length === 0);

    return (
        <div className="flex min-h-0 flex-1 flex-col overflow-hidden rounded-xl border bg-card shadow-sm">
            {/* Toolbar 1 Baris Standar POS: Search/Barcode + Filter Kategori + Toggle Grid/List */}
            <div className="flex shrink-0 flex-col gap-2.5 border-b bg-muted/30 p-3 xl:flex-row xl:items-center">
                <div className="relative flex-1">
                    <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                    <Input
                        id="pos-search-input"
                        placeholder="Cari produk, merek, SKU, atau scan barcode..."
                        className="h-9 bg-background pr-16 pl-9 text-sm"
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        onKeyDown={handleKeyDown}
                        autoComplete="off"
                    />
                    <div className="absolute top-1.5 right-2 flex items-center gap-1">
                        {searchQuery && (
                            <button
                                type="button"
                                onClick={() => setSearchQuery('')}
                                className="rounded p-1 text-muted-foreground hover:bg-muted hover:text-foreground"
                                title="Bersihkan pencarian"
                            >
                                <X className="h-3.5 w-3.5" />
                            </button>
                        )}
                        <kbd className="pointer-events-none hidden rounded border bg-muted px-1.5 py-0.5 font-mono text-xs text-muted-foreground sm:inline-block">
                            F1
                        </kbd>
                    </div>
                </div>

                <div className="flex items-center justify-between gap-2">
                    {/* Pill Kategori */}
                    <div className="flex items-center rounded-lg border bg-background p-0.5">
                        {[
                            { id: 'all' as const, label: `Semua (${totalCount})` },
                            { id: 'laptop' as const, label: `Laptop (${filteredProducts.length})` },
                            {
                                id: 'sparepart' as const,
                                label: `Sparepart (${filteredSpareparts.length})`,
                            },
                        ].map((tab) => (
                            <button
                                key={tab.id}
                                type="button"
                                onClick={() => setActiveCategory(tab.id)}
                                className={cn(
                                    'rounded-md px-2.5 py-1 text-xs font-medium transition-colors',
                                    activeCategory === tab.id
                                        ? 'bg-primary text-primary-foreground shadow-xs'
                                        : 'text-muted-foreground hover:text-foreground',
                                )}
                            >
                                {tab.label}
                            </button>
                        ))}
                    </div>

                    {/* Toggle Grid / List */}
                    <div className="flex items-center rounded-lg border bg-background p-0.5">
                        <Button
                            type="button"
                            size="icon"
                            variant={viewMode === 'grid' ? 'secondary' : 'ghost'}
                            className="h-7 w-7"
                            onClick={() => setViewMode('grid')}
                            title="Tampilan Grid"
                        >
                            <LayoutGrid className="h-3.5 w-3.5" />
                        </Button>
                        <Button
                            type="button"
                            size="icon"
                            variant={viewMode === 'list' ? 'secondary' : 'ghost'}
                            className="h-7 w-7"
                            onClick={() => setViewMode('list')}
                            title="Tampilan Daftar"
                        >
                            <List className="h-3.5 w-3.5" />
                        </Button>
                    </div>
                </div>
            </div>

            {/* Area Katalog Scrollable */}
            <div className="custom-scrollbar flex-1 space-y-5 overflow-y-auto p-3.5">
                {showProducts && (
                    <CatalogSection
                        title="Laptop Siap Jual"
                        icon={Laptop}
                        items={filteredProducts}
                        type="product"
                        cart={cart}
                        viewMode={viewMode}
                        addToCart={addToCart}
                        formatRupiah={formatRupiah}
                    />
                )}

                {showSpareparts && (
                    <CatalogSection
                        title="Sparepart & Aksesoris"
                        icon={Wrench}
                        items={filteredSpareparts}
                        type="sparepart"
                        cart={cart}
                        viewMode={viewMode}
                        addToCart={addToCart}
                        formatRupiah={formatRupiah}
                    />
                )}

                {isEmpty && <EmptyState />}
            </div>
        </div>
    );
}

function CatalogSection({
    title,
    icon: Icon,
    items,
    type,
    cart,
    viewMode,
    addToCart,
    formatRupiah,
}: any) {
    if (items.length === 0) return null;

    const renderStockBadge = (item: any, isOutOfStock: boolean, isLowStock: boolean) => {
        if (type === 'product') {
            const specText =
                [item.processor, item.ram, item.storage].filter(Boolean).join(' • ') ||
                item.brand ||
                'Unit Laptop';
            const stockCount = Number(item.stock ?? 1);
            return (
                <>
                    <Badge variant="secondary" className="max-w-full truncate text-xs font-normal">
                        {specText}
                    </Badge>
                    {stockCount > 1 && (
                        <Badge
                            variant="outline"
                            className="border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                        >
                            Stok: {stockCount}
                        </Badge>
                    )}
                </>
            );
        }
        if (item.is_always_indent) {
            return (
                <Badge
                    variant="outline"
                    className="border-sky-200 bg-sky-50 text-xs font-normal text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300"
                >
                    Inden
                </Badge>
            );
        }
        if (isOutOfStock) {
            return (
                <Badge
                    variant="outline"
                    className="border-rose-200 bg-rose-50 text-xs font-medium text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300"
                >
                    {Number(item.stock) < 0 ? `Minus (${item.stock})` : 'Habis'}
                </Badge>
            );
        }
        if (isLowStock) {
            return (
                <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-50 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                >
                    Sisa: {item.stock}
                </Badge>
            );
        }
        return (
            <Badge variant="secondary" className="text-xs font-normal">
                Stok: {item.stock}
            </Badge>
        );
    };

    return (
        <div>
            <div className="mb-2.5 flex items-center justify-between">
                <h3 className="flex items-center gap-2 text-xs font-semibold tracking-wider text-muted-foreground uppercase">
                    <Icon className="h-3.5 w-3.5 text-primary" />
                    {title}
                </h3>
                <span className="text-xs text-muted-foreground">{items.length} item</span>
            </div>

            {viewMode === 'list' ? (
                <div className="space-y-1.5">
                    {items.map((item: any) => {
                        const isOutOfStock =
                            type === 'sparepart' &&
                            !item.is_always_indent &&
                            Number(item.stock) <= 0;
                        const isLowStock =
                            type === 'sparepart' &&
                            !item.is_always_indent &&
                            Number(item.stock) > 0 &&
                            Number(item.stock) <= 5;
                        const inCartItem = (cart as CartItem[]).find(
                            (c) =>
                                c.id === item.id &&
                                c.type === type &&
                                (type !== 'product' ||
                                    (c.variant_id ?? null) === (item.variant_id ?? null)),
                        );

                        return (
                            <button
                                key={`${type}-${item.id}-${item.variant_id ?? 0}`}
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => addToCart({ ...item, type })}
                                className={cn(
                                    'flex w-full items-center justify-between gap-3 rounded-lg border bg-background px-3 py-2.5 text-left transition-all',
                                    isOutOfStock
                                        ? 'cursor-not-allowed opacity-55'
                                        : inCartItem
                                          ? 'cursor-pointer border-primary bg-primary/5 ring-1 ring-primary/25'
                                          : 'cursor-pointer hover:border-primary/50 hover:bg-muted/30',
                                )}
                            >
                                <div className="min-w-0 flex-1">
                                    <div className="flex items-center gap-2">
                                        <span className="truncate text-sm font-medium text-foreground">
                                            {item.name}
                                        </span>
                                        {inCartItem && (
                                            <Badge className="shrink-0 font-mono text-xs">
                                                {inCartItem.quantity}x
                                            </Badge>
                                        )}
                                    </div>
                                    <div className="mt-0.5 flex flex-wrap items-center gap-2">
                                        {type === 'sparepart' && item.sku && (
                                            <span className="font-mono text-xs text-muted-foreground">
                                                {item.sku}
                                            </span>
                                        )}
                                        {renderStockBadge(item, isOutOfStock, isLowStock)}
                                    </div>
                                </div>
                                <span className="shrink-0 font-mono text-sm font-bold text-primary">
                                    {formatRupiah(Number(item.selling_price))}
                                </span>
                            </button>
                        );
                    })}
                </div>
            ) : (
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 xl:grid-cols-3">
                    {items.map((item: any) => {
                        const isOutOfStock =
                            type === 'sparepart' &&
                            !item.is_always_indent &&
                            Number(item.stock) <= 0;
                        const isLowStock =
                            type === 'sparepart' &&
                            !item.is_always_indent &&
                            Number(item.stock) > 0 &&
                            Number(item.stock) <= 5;
                        const inCartItem = (cart as CartItem[]).find(
                            (c) =>
                                c.id === item.id &&
                                c.type === type &&
                                (type !== 'product' ||
                                    (c.variant_id ?? null) === (item.variant_id ?? null)),
                        );

                        return (
                            <button
                                key={`${type}-${item.id}-${item.variant_id ?? 0}`}
                                type="button"
                                disabled={isOutOfStock}
                                onClick={() => addToCart({ ...item, type })}
                                className={cn(
                                    'group relative flex flex-col justify-between overflow-hidden rounded-xl border bg-background p-3 text-left transition-all',
                                    isOutOfStock
                                        ? 'cursor-not-allowed opacity-55'
                                        : inCartItem
                                          ? 'cursor-pointer border-primary bg-primary/5 ring-1 ring-primary/30'
                                          : 'cursor-pointer hover:border-primary/50 hover:bg-muted/30 hover:shadow-xs active:scale-[0.99]',
                                )}
                            >
                                {inCartItem && (
                                    <Badge className="absolute top-2.5 right-2.5 z-10 font-mono text-xs shadow-xs">
                                        {inCartItem.quantity}x
                                    </Badge>
                                )}

                                <div className="space-y-2">
                                    {type === 'product' && item.image_path && (
                                        <div className="h-24 w-full overflow-hidden rounded-lg border bg-muted/40">
                                            <img
                                                src={
                                                    String(item.image_path).startsWith('http')
                                                        ? item.image_path
                                                        : `/storage/${item.image_path}`
                                                }
                                                alt={item.name}
                                                className="h-full w-full object-cover transition-transform duration-300 group-hover:scale-105"
                                            />
                                        </div>
                                    )}

                                    <div
                                        className={cn(
                                            'line-clamp-2 min-h-[2.5rem] text-sm leading-snug font-semibold text-foreground transition-colors group-hover:text-primary',
                                            inCartItem && !item.image_path && 'pr-9',
                                        )}
                                    >
                                        {item.name}
                                    </div>

                                    {type === 'sparepart' && item.sku && (
                                        <div className="font-mono text-xs text-muted-foreground">
                                            SKU: {item.sku}
                                        </div>
                                    )}

                                    <div className="flex flex-wrap items-center gap-1.5">
                                        {renderStockBadge(item, isOutOfStock, isLowStock)}
                                    </div>
                                </div>

                                <div className="mt-3 flex items-center justify-between border-t pt-2.5">
                                    <span className="font-mono text-sm font-bold text-primary">
                                        {formatRupiah(Number(item.selling_price))}
                                    </span>
                                    <span className="text-xs font-medium text-muted-foreground opacity-0 transition-opacity group-hover:opacity-100">
                                        + Tambah
                                    </span>
                                </div>
                            </button>
                        );
                    })}
                </div>
            )}
        </div>
    );
}

function EmptyState() {
    return (
        <div className="flex flex-col items-center justify-center py-16 text-center text-muted-foreground">
            <PackageSearch className="mb-3 h-10 w-10 opacity-30" />
            <p className="text-sm font-medium text-foreground">Barang tidak ditemukan</p>
            <p className="mt-1 text-xs">
                Coba gunakan kata kunci pencarian atau pilih kategori lain.
            </p>
        </div>
    );
}
