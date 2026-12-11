import { Link } from '@inertiajs/react';
import {
    ChevronLeft,
    ChevronRight,
    ExternalLink,
    Eye,
    Image as ImageIcon,
    Layers,
    Pencil,
    ShieldCheck,
    Trash2,
} from 'lucide-react';
import { useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import Pagination from '@/components/ui/pagination';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { usePermission } from '@/hooks/use-permission';
import { edit as editProduct } from '@/routes/products';
import type { PaginatedData } from '@/types/global';
import type { Product } from '@/types/product';
import { ProductAlert } from './product-alert';

export function ProductTable({ products }: { products: PaginatedData<Product> }) {
    const { can } = usePermission();
    const canViewCostPrice = can('inventory.view_cost_price');
    const canManage = can('inventory.products.manage');
    const canDelete = can('inventory.products.delete');

    const [previewProduct, setPreviewProduct] = useState<Product | null>(null);
    const [previewImageIdx, setPreviewImageIdx] = useState(0);

    const openPreview = (p: Product) => {
        setPreviewImageIdx(0);
        setPreviewProduct(p);
    };

    const getProductGallery = (p: Product) => {
        if (p.images && p.images.length > 0) {
            return p.images;
        }
        if (p.image_path) {
            return [
                {
                    id: 0,
                    image_path: p.image_path,
                    url: `/storage/${p.image_path}`,
                    caption: 'Tampak Depan',
                    sort_order: 0,
                    is_primary: true,
                },
            ];
        }
        return [];
    };

    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        type: 'delete' | null;
        product: Product | null;
    }>({ open: false, type: null, product: null });

    const triggerAlert = (type: typeof alertConfig.type, product: Product) => {
        setAlertConfig({ open: true, type, product });
    };

    const formatRupiah = (angka: string | number | null | undefined) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(Number(angka ?? 0));

    const getStatusBadge = (status: Product['status'], stockQty?: number) => {
        if (status === 'ready') {
            return (
                <Badge
                    variant="outline"
                    className="border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                >
                    Ready{stockQty && stockQty > 1 ? ` • ${stockQty} unit` : ''}
                </Badge>
            );
        }
        if (status === 'booked') {
            return (
                <Badge
                    variant="outline"
                    className="border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                >
                    Di-Booking
                </Badge>
            );
        }
        return (
            <Badge variant="secondary" className="text-muted-foreground">
                Terjual
            </Badge>
        );
    };

    const colSpan = 5 + (canViewCostPrice ? 1 : 0);

    return (
        <TooltipProvider>
            <Table>
                <TableHeader className="bg-muted/50">
                    <TableRow>
                        <TableHead className="w-[80px] text-center">Foto</TableHead>
                        <TableHead>Produk &amp; Varian Spesifikasi</TableHead>
                        {canViewCostPrice && <TableHead>Harga Modal</TableHead>}
                        <TableHead>Harga Jual</TableHead>
                        <TableHead className="text-center">Stok &amp; Status</TableHead>
                        <TableHead className="w-[120px] text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {products.data.length === 0 ? (
                        <TableRow>
                            <TableCell colSpan={colSpan} className="py-12 text-center text-sm text-muted-foreground">
                                Tidak ada produk yang cocok dengan filter.
                            </TableCell>
                        </TableRow>
                    ) : (
                        products.data.map((p) => {
                            const variants = p.variants ?? [];
                            const isMultiVariant = variants.length > 1;
                            const minSell = p.min_selling_price ?? Number(p.selling_price);
                            const maxSell = p.max_selling_price ?? Number(p.selling_price);
                            const minCost = p.min_purchase_price ?? (p.purchase_price !== null ? Number(p.purchase_price) : null);
                            const maxCost = p.max_purchase_price ?? minCost;
                            const margin =
                                !isMultiVariant && minCost !== null
                                    ? minSell - minCost
                                    : null;
                            const specs = [p.brand, p.processor, p.ram, p.storage, p.vga]
                                .filter(Boolean)
                                .join(' • ');

                            return (
                                <TableRow key={p.id}>
                                    <TableCell>
                                        <button
                                            type="button"
                                            onClick={() => openPreview(p)}
                                            className="relative flex aspect-[4/3] w-16 items-center justify-center overflow-hidden rounded-md border bg-muted transition-opacity hover:opacity-80"
                                        >
                                            {p.image_path ? (
                                                <img
                                                    src={`/storage/${p.image_path}`}
                                                    alt={p.name}
                                                    className="h-full w-full object-cover"
                                                />
                                            ) : (
                                                <ImageIcon className="h-5 w-5 text-muted-foreground/50" />
                                            )}
                                            {(p.images?.length ?? 0) > 1 && (
                                                <span className="absolute right-0.5 bottom-0.5 rounded bg-black/75 px-1 font-mono text-xs leading-4 text-white">
                                                    {p.images?.length}
                                                </span>
                                            )}
                                        </button>
                                    </TableCell>
                                    <TableCell className="max-w-[340px]">
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            <button
                                                type="button"
                                                onClick={() => openPreview(p)}
                                                className="text-left text-sm font-semibold text-foreground hover:text-primary hover:underline"
                                            >
                                                {p.name}
                                            </button>
                                            {isMultiVariant && (
                                                <Badge variant="secondary" className="gap-1 text-xs font-normal">
                                                    <Layers className="h-3 w-3" />
                                                    {variants.length} Varian
                                                </Badge>
                                            )}
                                        </div>

                                        {isMultiVariant ? (
                                            <div className="mt-1 flex flex-wrap gap-1">
                                                {variants.slice(0, 3).map((v) => (
                                                    <span
                                                        key={v.id}
                                                        className="inline-flex items-center rounded border bg-muted/50 px-1.5 py-0.5 text-xs text-muted-foreground"
                                                    >
                                                        {v.display_label} • {v.stock_qty}
                                                    </span>
                                                ))}
                                                {variants.length > 3 && (
                                                    <span className="text-xs text-muted-foreground">
                                                        +{variants.length - 3} lainnya
                                                    </span>
                                                )}
                                            </div>
                                        ) : (
                                            <div className="mt-0.5 line-clamp-1 text-xs text-muted-foreground">
                                                {specs || 'Spesifikasi belum dilengkapi'}
                                            </div>
                                        )}

                                        {p.warranty_days > 0 && (
                                            <div className="mt-1 inline-flex items-center gap-1 text-xs text-emerald-600 dark:text-emerald-400">
                                                <ShieldCheck className="h-3 w-3" />
                                                Garansi {p.warranty_days} hari
                                            </div>
                                        )}
                                    </TableCell>
                                    {canViewCostPrice && (
                                        <TableCell>
                                            <div className="font-mono text-sm text-foreground">
                                                {minCost !== null && maxCost !== null && maxCost > minCost
                                                    ? `${formatRupiah(minCost)} – ${formatRupiah(maxCost)}`
                                                    : formatRupiah(minCost)}
                                            </div>
                                            {margin !== null && (
                                                <div
                                                    className={`mt-0.5 font-mono text-xs ${
                                                        margin >= 0
                                                            ? 'text-emerald-600 dark:text-emerald-400'
                                                            : 'text-rose-600'
                                                    }`}
                                                >
                                                    Margin: {margin >= 0 ? '+' : ''}
                                                    {formatRupiah(margin)}
                                                </div>
                                            )}
                                        </TableCell>
                                    )}
                                    <TableCell>
                                        <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                                            {maxSell > minSell
                                                ? `${formatRupiah(minSell)} – ${formatRupiah(maxSell)}`
                                                : formatRupiah(minSell)}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-center">
                                        <div className="flex flex-col items-center gap-1">
                                            {getStatusBadge(p.status, p.stock_qty)}
                                            {((p.booked_qty ?? 0) > 0 || (p.sold_qty ?? 0) > 0) && (
                                                <span className="text-xs text-muted-foreground">
                                                    {[
                                                        (p.booked_qty ?? 0) > 0
                                                            ? `${p.booked_qty} booking`
                                                            : null,
                                                        (p.sold_qty ?? 0) > 0
                                                            ? `${p.sold_qty} terjual`
                                                            : null,
                                                    ]
                                                        .filter(Boolean)
                                                        .join(' • ')}
                                                </span>
                                            )}
                                        </div>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                        onClick={() => openPreview(p)}
                                                    >
                                                        <Eye className="h-4 w-4" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent className="text-xs">
                                                    Detail Produk
                                                </TooltipContent>
                                            </Tooltip>

                                            {canManage && (
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/40"
                                                            asChild
                                                        >
                                                            <Link href={editProduct.url(p.id)}>
                                                                <Pencil className="h-4 w-4" />
                                                            </Link>
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-xs">
                                                        Edit Produk
                                                    </TooltipContent>
                                                </Tooltip>
                                            )}

                                            {canDelete && (
                                                <Tooltip>
                                                    <TooltipTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-8 w-8 text-destructive hover:bg-destructive/10 hover:text-destructive"
                                                            onClick={() => triggerAlert('delete', p)}
                                                        >
                                                            <Trash2 className="h-4 w-4" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-xs">
                                                        Hapus Produk
                                                    </TooltipContent>
                                                </Tooltip>
                                            )}
                                        </div>
                                    </TableCell>
                                </TableRow>
                            );
                        })
                    )}
                </TableBody>
            </Table>

            <Pagination
                links={products.links}
                from={products.from}
                to={products.to}
                total={products.total}
            />

            {/* Modal Preview Unit & Varian */}
            <Dialog
                open={Boolean(previewProduct)}
                onOpenChange={(val) => !val && setPreviewProduct(null)}
            >
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[640px]">
                    {previewProduct && (() => {
                        const gallery = getProductGallery(previewProduct);
                        const activeImg = gallery[previewImageIdx] ?? gallery[0] ?? null;
                        const previewVariants = previewProduct.variants ?? [];

                        return (
                            <>
                                <DialogHeader>
                                    <div className="flex items-center justify-between gap-2 pr-6">
                                        <DialogTitle className="text-base">{previewProduct.name}</DialogTitle>
                                        {getStatusBadge(previewProduct.status, previewProduct.stock_qty)}
                                    </div>
                                    <DialogDescription className="flex flex-wrap items-center justify-between gap-2 text-xs">
                                        <span>
                                            {previewProduct.brand || 'Unit Laptop'} • Garansi{' '}
                                            {previewProduct.warranty_days} hari
                                        </span>
                                        <a
                                            href={`/katalog/${previewProduct.slug}`}
                                            target="_blank"
                                            rel="noopener noreferrer"
                                            className="inline-flex items-center gap-1 font-medium text-primary hover:underline"
                                        >
                                            Lihat di Katalog Publik
                                            <ExternalLink className="h-3 w-3" />
                                        </a>
                                    </DialogDescription>
                                </DialogHeader>

                                <div className="space-y-4">
                                    {activeImg ? (
                                        <div className="space-y-2">
                                            <div className="relative aspect-[4/3] overflow-hidden rounded-lg border bg-muted">
                                                <img
                                                    src={activeImg.url}
                                                    alt={activeImg.caption || previewProduct.name}
                                                    className="h-full w-full object-cover"
                                                />
                                                {gallery.length > 1 && (
                                                    <>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setPreviewImageIdx((prev) =>
                                                                    prev === 0 ? gallery.length - 1 : prev - 1,
                                                                )
                                                            }
                                                            className="absolute top-1/2 left-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                                                            aria-label="Foto sebelumnya"
                                                        >
                                                            <ChevronLeft className="h-4 w-4" />
                                                        </button>
                                                        <button
                                                            type="button"
                                                            onClick={() =>
                                                                setPreviewImageIdx((prev) =>
                                                                    prev === gallery.length - 1 ? 0 : prev + 1,
                                                                )
                                                            }
                                                            className="absolute top-1/2 right-2 flex h-8 w-8 -translate-y-1/2 items-center justify-center rounded-full bg-black/60 text-white hover:bg-black/80"
                                                            aria-label="Foto berikutnya"
                                                        >
                                                            <ChevronRight className="h-4 w-4" />
                                                        </button>
                                                    </>
                                                )}
                                                <div className="absolute right-2 bottom-2 left-2 flex items-center justify-between gap-2">
                                                    {activeImg.caption ? (
                                                        <span className="rounded bg-black/65 px-2 py-0.5 text-xs text-white">
                                                            {activeImg.caption}
                                                        </span>
                                                    ) : (
                                                        <span />
                                                    )}
                                                    <span className="rounded bg-black/65 px-2 py-0.5 font-mono text-xs text-white">
                                                        {previewImageIdx + 1} / {gallery.length}
                                                    </span>
                                                </div>
                                            </div>

                                            {gallery.length > 1 && (
                                                <div className="flex gap-2 overflow-x-auto pb-1">
                                                    {gallery.map((img, i) => (
                                                        <button
                                                            key={`${img.id}-${i}`}
                                                            type="button"
                                                            onClick={() => setPreviewImageIdx(i)}
                                                            className={`aspect-[4/3] w-16 shrink-0 overflow-hidden rounded-md border transition-all ${
                                                                i === previewImageIdx
                                                                    ? 'ring-2 ring-primary'
                                                                    : 'opacity-65 hover:opacity-100'
                                                            }`}
                                                        >
                                                            <img
                                                                src={img.url}
                                                                alt={img.caption || `Angle ${i + 1}`}
                                                                className="h-full w-full object-cover"
                                                            />
                                                        </button>
                                                    ))}
                                                </div>
                                            )}
                                        </div>
                                    ) : (
                                        <div className="flex h-32 items-center justify-center rounded-lg border bg-muted/40 text-xs text-muted-foreground">
                                            <ImageIcon className="mr-2 h-5 w-5 opacity-50" />
                                            Belum ada foto produk
                                        </div>
                                    )}

                                    {/* Daftar Varian Spesifikasi */}
                                    <div className="space-y-2">
                                        <div className="text-xs font-semibold text-foreground">
                                            Daftar Varian Spesifikasi ({previewVariants.length})
                                        </div>
                                        <div className="space-y-2">
                                            {previewVariants.map((v) => (
                                                <div
                                                    key={v.id}
                                                    className="flex flex-col justify-between gap-2 rounded-lg border bg-muted/20 p-3 text-xs sm:flex-row sm:items-center"
                                                >
                                                    <div className="space-y-0.5">
                                                        <div className="font-semibold text-foreground">
                                                            {v.display_label}
                                                        </div>
                                                        <div className="text-muted-foreground">
                                                            {v.specs || 'Spesifikasi standar'}
                                                        </div>
                                                        {v.condition_notes && (
                                                            <div className="text-muted-foreground">
                                                                {v.condition_notes}
                                                            </div>
                                                        )}
                                                    </div>
                                                    <div className="flex shrink-0 flex-col items-start gap-1 sm:items-end">
                                                        <div className="font-mono text-sm font-bold text-blue-600 dark:text-blue-400">
                                                            {formatRupiah(v.selling_price)}
                                                        </div>
                                                        {canViewCostPrice && v.purchase_price !== null && (
                                                            <div className="font-mono text-xs text-muted-foreground">
                                                                Modal: {formatRupiah(v.purchase_price)}
                                                            </div>
                                                        )}
                                                        <div className="flex items-center gap-1.5">
                                                            {getStatusBadge(v.status, v.stock_qty)}
                                                            {v.booked_qty > 0 && (
                                                                <span className="text-xs text-amber-600">
                                                                    {v.booked_qty} booking
                                                                </span>
                                                            )}
                                                            {v.sold_qty > 0 && (
                                                                <span className="text-xs text-muted-foreground">
                                                                    {v.sold_qty} terjual
                                                                </span>
                                                            )}
                                                        </div>
                                                    </div>
                                                </div>
                                            ))}
                                        </div>
                                    </div>

                                    {previewProduct.condition_notes && (
                                        <div className="rounded-lg border p-3 text-xs">
                                            <div className="mb-1 font-semibold text-foreground">
                                                Catatan Umum &amp; Kelengkapan
                                            </div>
                                            <p className="leading-relaxed whitespace-pre-wrap text-muted-foreground">
                                                {previewProduct.condition_notes}
                                            </p>
                                        </div>
                                    )}
                                </div>
                            </>
                        );
                    })()}
                </DialogContent>
            </Dialog>

            <ProductAlert
                open={alertConfig.open}
                onOpenChange={(val) => setAlertConfig((prev) => ({ ...prev, open: val }))}
                type={alertConfig.type}
                product={alertConfig.product}
            />
        </TooltipProvider>
    );
}
