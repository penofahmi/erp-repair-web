import { router } from '@inertiajs/react';
import { Copy, Layers, Loader2, Plus, Trash2 } from 'lucide-react';
import { useState } from 'react';
import type { FormEventHandler } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import { Textarea } from '@/components/ui/textarea';
import { usePermission } from '@/hooks/use-permission';
import { store as storeProduct, update as updateProduct } from '@/routes/products';
import type { Product } from '@/types/product';
import {
    ProductGalleryManager,
    type GalleryDraftItem,
} from './product-gallery-manager';

interface Props {
    product?: Product | null;
    onSuccess?: () => void;
    onCancel?: () => void;
}

interface VariantDraft {
    key: string;
    id?: number;
    label: string;
    processor: string;
    ram: string;
    storage: string;
    vga: string;
    condition_notes: string;
    purchase_price: string;
    selling_price: string;
    stock_qty: string;
    booked_qty: number;
    sold_qty: number;
}

function buildInitialGallery(product?: Product | null): GalleryDraftItem[] {
    if (!product) return [];

    if (product.images && product.images.length > 0) {
        return product.images.map((img, idx) => ({
            key: `existing-${img.id}-${idx}`,
            existingId: img.id,
            sourceUrl: img.url,
            previewUrl: img.url,
            caption: img.caption ?? '',
            is_primary: img.is_primary,
        }));
    }

    if (product.image_path) {
        const url = `/storage/${product.image_path}`;
        return [
            {
                key: `legacy-${product.id}`,
                existingId: 0,
                sourceUrl: url,
                previewUrl: url,
                caption: 'Tampak Depan',
                is_primary: true,
            },
        ];
    }

    return [];
}

function buildInitialVariants(product?: Product | null): VariantDraft[] {
    if (product?.variants && product.variants.length > 0) {
        return product.variants.map((v, idx) => ({
            key: `variant-${v.id || idx}`,
            id: v.id > 0 ? v.id : undefined,
            label: v.label ?? '',
            processor: v.processor ?? '',
            ram: v.ram ?? '',
            storage: v.storage ?? '',
            vga: v.vga ?? '',
            condition_notes: v.condition_notes ?? '',
            purchase_price: v.purchase_price !== null ? String(Number(v.purchase_price)) : '',
            selling_price: v.selling_price ? String(Number(v.selling_price)) : '',
            stock_qty: String(v.stock_qty ?? 1),
            booked_qty: v.booked_qty ?? 0,
            sold_qty: v.sold_qty ?? 0,
        }));
    }

    if (product) {
        return [
            {
                key: 'variant-legacy',
                label: '',
                processor: product.processor ?? '',
                ram: product.ram ?? '',
                storage: product.storage ?? '',
                vga: product.vga ?? '',
                condition_notes: '',
                purchase_price: product.purchase_price ? String(Number(product.purchase_price)) : '',
                selling_price: product.selling_price ? String(Number(product.selling_price)) : '',
                stock_qty: product.status === 'ready' ? String(product.stock_qty ?? 1) : '0',
                booked_qty: product.booked_qty ?? (product.status === 'booked' ? 1 : 0),
                sold_qty: product.sold_qty ?? (product.status === 'sold' ? 1 : 0),
            },
        ];
    }

    return [
        {
            key: `variant-new-${Date.now()}`,
            label: '',
            processor: '',
            ram: '',
            storage: '',
            vga: '',
            condition_notes: '',
            purchase_price: '',
            selling_price: '',
            stock_qty: '1',
            booked_qty: 0,
            sold_qty: 0,
        },
    ];
}

export function ProductForm({ product, onSuccess, onCancel }: Props) {
    const isEdit = !!product;
    const { can } = usePermission();
    const canViewCostPrice = can('inventory.view_cost_price');
    const showHppInput = canViewCostPrice || !isEdit;

    const [formValues, setFormValues] = useState({
        name: product?.name ?? '',
        brand: product?.brand ?? '',
        condition_notes: product?.condition_notes ?? '',
        warranty_days: product?.warranty_days?.toString() ?? '30',
    });

    const [variants, setVariants] = useState<VariantDraft[]>(() => buildInitialVariants(product));
    const [gallery, setGallery] = useState<GalleryDraftItem[]>(() => buildInitialGallery(product));
    const [processing, setProcessing] = useState(false);
    const [errors, setErrors] = useState<Record<string, string>>({});

    const setField = <K extends keyof typeof formValues>(key: K, value: (typeof formValues)[K]) => {
        setFormValues((prev) => ({ ...prev, [key]: value }));
    };

    const updateVariant = <K extends keyof VariantDraft>(
        index: number,
        key: K,
        value: VariantDraft[K],
    ) => {
        setVariants((prev) =>
            prev.map((item, idx) => (idx === index ? { ...item, [key]: value } : item)),
        );
    };

    const addEmptyVariant = () => {
        setVariants((prev) => [
            ...prev,
            {
                key: `variant-new-${Date.now()}-${prev.length}`,
                label: '',
                processor: '',
                ram: '',
                storage: '',
                vga: '',
                condition_notes: '',
                purchase_price: '',
                selling_price: '',
                stock_qty: '1',
                booked_qty: 0,
                sold_qty: 0,
            },
        ]);
    };

    const duplicateVariant = (index: number) => {
        const source = variants[index];
        if (!source) return;
        setVariants((prev) => [
            ...prev,
            {
                ...source,
                key: `variant-copy-${Date.now()}-${prev.length}`,
                id: undefined,
                label: '',
                stock_qty: '1',
                booked_qty: 0,
                sold_qty: 0,
            },
        ]);
    };

    const removeVariant = (index: number) => {
        if (variants.length <= 1) return;
        setVariants((prev) => prev.filter((_, idx) => idx !== index));
    };

    const formatNumberWithDots = (val: string) =>
        val.replace(/\D/g, '')
            ? new Intl.NumberFormat('id-ID').format(Number(val.replace(/\D/g, '')))
            : '';

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        setErrors({});
        setProcessing(true);

        const fd = new FormData();
        if (isEdit) {
            fd.append('_method', 'put');
        }

        fd.append('name', formValues.name);
        fd.append('brand', formValues.brand);
        fd.append('condition_notes', formValues.condition_notes);
        fd.append('warranty_days', formValues.warranty_days);
        fd.append('sync_gallery', '1');

        variants.forEach((v, idx) => {
            if (v.id) {
                fd.append(`variants[${idx}][id]`, String(v.id));
            }
            fd.append(`variants[${idx}][label]`, v.label);
            fd.append(`variants[${idx}][processor]`, v.processor);
            fd.append(`variants[${idx}][ram]`, v.ram);
            fd.append(`variants[${idx}][storage]`, v.storage);
            fd.append(`variants[${idx}][vga]`, v.vga);
            fd.append(`variants[${idx}][condition_notes]`, v.condition_notes);
            if (showHppInput) {
                fd.append(`variants[${idx}][purchase_price]`, v.purchase_price || '0');
            }
            fd.append(`variants[${idx}][selling_price]`, v.selling_price || '0');
            fd.append(`variants[${idx}][stock_qty]`, v.stock_qty || '0');
        });

        let existingIdx = 0;
        let newIdx = 0;

        gallery.forEach((item, globalOrder) => {
            if (item.existingId !== undefined && !item.file) {
                fd.append(`existing_images[${existingIdx}][id]`, String(item.existingId));
                fd.append(`existing_images[${existingIdx}][caption]`, item.caption);
                fd.append(`existing_images[${existingIdx}][sort_order]`, String(globalOrder));
                fd.append(`existing_images[${existingIdx}][is_primary]`, item.is_primary ? '1' : '0');
                existingIdx++;
            } else if (item.file) {
                fd.append(`new_images[${newIdx}]`, item.file);
                fd.append(`new_images_meta[${newIdx}][caption]`, item.caption);
                fd.append(`new_images_meta[${newIdx}][sort_order]`, String(globalOrder));
                fd.append(`new_images_meta[${newIdx}][is_primary]`, item.is_primary ? '1' : '0');
                newIdx++;
            }
        });

        const url = isEdit ? updateProduct.url(product.id) : storeProduct.url();

        router.post(url, fd, {
            preserveScroll: true,
            onError: (serverErrors) => {
                setErrors(serverErrors as Record<string, string>);
            },
            onSuccess: () => {
                onSuccess?.();
            },
            onFinish: () => {
                setProcessing(false);
            },
        });
    };

    const galleryError =
        errors.new_images ||
        Object.entries(errors).find(([key]) => key.startsWith('new_images.'))?.[1] ||
        errors.existing_images ||
        errors.image;

    const totalReadyStock = variants.reduce((sum, v) => sum + (Number(v.stock_qty) || 0), 0);

    return (
        <form onSubmit={submit} className="space-y-6 py-2">
            {/* Galeri Multi-Foto */}
            <ProductGalleryManager items={gallery} onChange={setGallery} error={galleryError} />

            {/* Informasi Utama Produk */}
            <div className="space-y-4 border-t pt-5">
                <div>
                    <h3 className="text-sm font-semibold text-foreground">Informasi Produk</h3>
                    <p className="text-xs text-muted-foreground">
                        Berlaku untuk seluruh unit pada seri produk ini.
                    </p>
                </div>

                <div className="grid grid-cols-1 gap-4 sm:grid-cols-4">
                    <div className="grid gap-2 sm:col-span-2">
                        <Label>
                            Nama Produk / Seri <span className="text-destructive">*</span>
                        </Label>
                        <Input
                            value={formValues.name}
                            onChange={(e) => setField('name', e.target.value)}
                            placeholder="Lenovo ThinkPad T480"
                            required
                        />
                        <InputError message={errors.name} />
                    </div>

                    <div className="grid gap-2">
                        <Label>Merek</Label>
                        <Input
                            value={formValues.brand}
                            onChange={(e) => setField('brand', e.target.value)}
                            placeholder="Lenovo"
                        />
                        <InputError message={errors.brand} />
                    </div>

                    <div className="grid gap-2">
                        <Label>
                            Garansi Hari <span className="text-destructive">*</span>
                        </Label>
                        <Input
                            type="number"
                            min={0}
                            className="font-mono"
                            value={formValues.warranty_days}
                            onChange={(e) => setField('warranty_days', e.target.value)}
                            required
                        />
                        <InputError message={errors.warranty_days} />
                    </div>
                </div>

                <div className="grid gap-2">
                    <Label>Catatan Umum &amp; Kelengkapan</Label>
                    <Textarea
                        value={formValues.condition_notes}
                        onChange={(e) => setField('condition_notes', e.target.value)}
                        placeholder="Fisik mulus, charger original, bonus tas laptop."
                        rows={2}
                    />
                    <InputError message={errors.condition_notes} />
                </div>
            </div>

            {/* Varian Spesifikasi, Harga & Stok */}
            <div className="space-y-4 border-t pt-5">
                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                    <div>
                        <div className="flex items-center gap-2">
                            <Layers className="h-4 w-4 text-primary" />
                            <h3 className="text-sm font-semibold text-foreground">
                                Varian Spesifikasi, Harga &amp; Stok
                            </h3>
                            <Badge variant="secondary" className="font-mono text-xs">
                                {variants.length} varian • {totalReadyStock} ready
                            </Badge>
                        </div>
                        <p className="mt-0.5 text-xs text-muted-foreground">
                            Gunakan 1 varian untuk unit tunggal atau stok spek sama. Tambahkan varian jika beda spesifikasi dan harga.
                        </p>
                    </div>
                    <Button type="button" variant="outline" size="sm" onClick={addEmptyVariant}>
                        <Plus className="mr-1.5 h-4 w-4" />
                        Tambah Varian Spek
                    </Button>
                </div>

                <InputError message={errors.variants} />

                <div className="space-y-4">
                    {variants.map((variant, idx) => (
                        <div
                            key={variant.key}
                            className="rounded-xl border border-border bg-muted/20 p-4"
                        >
                            <div className="mb-3 flex flex-wrap items-center justify-between gap-2 border-b border-border/70 pb-2.5">
                                <div className="flex items-center gap-2">
                                    <span className="inline-flex h-6 w-6 items-center justify-center rounded-md bg-primary/10 font-mono text-xs font-bold text-primary">
                                        {idx + 1}
                                    </span>
                                    <span className="text-sm font-semibold text-foreground">
                                        {variants.length === 1
                                            ? 'Spesifikasi & Harga Unit'
                                            : variant.label ||
                                              [variant.processor, variant.ram, variant.storage]
                                                  .filter(Boolean)
                                                  .join(' / ') ||
                                              `Varian #${idx + 1}`}
                                    </span>
                                    {variant.booked_qty > 0 && (
                                        <Badge
                                            variant="outline"
                                            className="border-amber-200 bg-amber-50 text-xs text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                        >
                                            {variant.booked_qty} Di-Booking
                                        </Badge>
                                    )}
                                    {variant.sold_qty > 0 && (
                                        <Badge variant="secondary" className="text-xs">
                                            {variant.sold_qty} Terjual
                                        </Badge>
                                    )}
                                </div>

                                <div className="flex items-center gap-1">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="sm"
                                        className="h-7 px-2 text-xs text-muted-foreground hover:text-foreground"
                                        onClick={() => duplicateVariant(idx)}
                                    >
                                        <Copy className="mr-1 h-3.5 w-3.5" />
                                        Duplikat
                                    </Button>
                                    {variants.length > 1 && (
                                        <Button
                                            type="button"
                                            variant="ghost"
                                            size="sm"
                                            disabled={variant.booked_qty > 0}
                                            className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                                            onClick={() => removeVariant(idx)}
                                        >
                                            <Trash2 className="mr-1 h-3.5 w-3.5" />
                                            Hapus
                                        </Button>
                                    )}
                                </div>
                            </div>

                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-4">
                                {variants.length > 1 && (
                                    <div className="grid gap-1.5 sm:col-span-2 lg:col-span-4">
                                        <Label className="text-xs">Label Singkat Varian</Label>
                                        <Input
                                            className="bg-background"
                                            value={variant.label}
                                            onChange={(e) =>
                                                updateVariant(idx, 'label', e.target.value)
                                            }
                                            placeholder="Opsional, mis. Core i5 / 16GB / 512GB"
                                        />
                                    </div>
                                )}

                                <div className="grid gap-1.5">
                                    <Label className="text-xs">Prosesor</Label>
                                    <Input
                                        className="bg-background"
                                        value={variant.processor}
                                        onChange={(e) =>
                                            updateVariant(idx, 'processor', e.target.value)
                                        }
                                        placeholder="Intel Core i5-8350U"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">RAM</Label>
                                    <Input
                                        className="bg-background"
                                        value={variant.ram}
                                        onChange={(e) => updateVariant(idx, 'ram', e.target.value)}
                                        placeholder="8GB DDR4"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">Penyimpanan</Label>
                                    <Input
                                        className="bg-background"
                                        value={variant.storage}
                                        onChange={(e) =>
                                            updateVariant(idx, 'storage', e.target.value)
                                        }
                                        placeholder="256GB SSD NVMe"
                                    />
                                </div>
                                <div className="grid gap-1.5">
                                    <Label className="text-xs">Kartu Grafis</Label>
                                    <Input
                                        className="bg-background"
                                        value={variant.vga}
                                        onChange={(e) => updateVariant(idx, 'vga', e.target.value)}
                                        placeholder="Intel UHD / RTX 3050"
                                    />
                                </div>

                                {showHppInput && (
                                    <div className="grid gap-1.5">
                                        <Label className="text-xs">
                                            Harga Modal <span className="text-destructive">*</span>
                                        </Label>
                                        <Input
                                            className="bg-background font-mono"
                                            value={formatNumberWithDots(variant.purchase_price)}
                                            onChange={(e) =>
                                                updateVariant(
                                                    idx,
                                                    'purchase_price',
                                                    e.target.value.replace(/\D/g, ''),
                                                )
                                            }
                                            placeholder="0"
                                            required
                                        />
                                        <InputError message={errors[`variants.${idx}.purchase_price`]} />
                                    </div>
                                )}

                                <div className="grid gap-1.5">
                                    <Label className="text-xs">
                                        Harga Jual <span className="text-destructive">*</span>
                                    </Label>
                                    <Input
                                        className="bg-background font-mono"
                                        value={formatNumberWithDots(variant.selling_price)}
                                        onChange={(e) =>
                                            updateVariant(
                                                idx,
                                                'selling_price',
                                                e.target.value.replace(/\D/g, ''),
                                            )
                                        }
                                        placeholder="0"
                                        required
                                    />
                                    <InputError message={errors[`variants.${idx}.selling_price`]} />
                                </div>

                                <div className="grid gap-1.5">
                                    <Label className="text-xs">
                                        Stok Ready <span className="text-destructive">*</span>
                                    </Label>
                                    <Input
                                        type="number"
                                        min={0}
                                        className="bg-background font-mono"
                                        value={variant.stock_qty}
                                        onChange={(e) =>
                                            updateVariant(idx, 'stock_qty', e.target.value)
                                        }
                                        required
                                    />
                                    <InputError message={errors[`variants.${idx}.stock_qty`]} />
                                </div>

                                <div
                                    className={`grid gap-1.5 ${
                                        showHppInput ? '' : 'sm:col-span-2'
                                    }`}
                                >
                                    <Label className="text-xs">Catatan Kondisi Varian</Label>
                                    <Input
                                        className="bg-background"
                                        value={variant.condition_notes}
                                        onChange={(e) =>
                                            updateVariant(idx, 'condition_notes', e.target.value)
                                        }
                                        placeholder="Opsional, mis. mulus 95%"
                                    />
                                </div>
                            </div>
                        </div>
                    ))}
                </div>
            </div>

            <div className="flex flex-col-reverse justify-end gap-2 border-t pt-4 sm:flex-row">
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => (onCancel ? onCancel() : onSuccess?.())}
                    disabled={processing}
                >
                    Batal
                </Button>
                <Button type="submit" disabled={processing}>
                    {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isEdit ? 'Simpan Perubahan' : 'Simpan Produk'}
                </Button>
            </div>
        </form>
    );
}
