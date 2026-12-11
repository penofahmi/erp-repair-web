import { Link, router, useForm } from '@inertiajs/react';
import { format } from 'date-fns';
import { id } from 'date-fns/locale';
import {
    Banknote,
    CheckCircle2,
    Cpu,
    CreditCard,
    ExternalLink,
    Eye,
    Loader2,
    PackageOpen,
    QrCode,
    Store,
    Wrench,
} from 'lucide-react';
import { useMemo, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogFooter,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import Pagination from '@/components/ui/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from '@/components/ui/table';
import { Textarea } from '@/components/ui/textarea';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatIndonesianPhone } from '@/lib/utils';
import { edit as editProduct } from '@/routes/products';
import {
    disposition as updateTradeInDisposition,
    promote as promoteTradeIn,
} from '@/routes/sales/trade-in';
import type { PaginatedData } from '@/types/global';
import type { TradeIn, TradeInCatalogOption } from '@/types/sales';

interface TradeInTableProps {
    tradeIns: PaginatedData<TradeIn>;
    catalogOptions: TradeInCatalogOption[];
}

const getPaymentBadge = (method?: string) => {
    switch (method) {
        case 'transfer':
            return {
                label: 'Transfer',
                Icon: CreditCard,
                className:
                    'border-sky-200 bg-sky-50 text-sky-700 dark:border-sky-800 dark:bg-sky-950/40 dark:text-sky-300',
            };
        case 'qris':
            return {
                label: 'QRIS',
                Icon: QrCode,
                className:
                    'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300',
            };
        default:
            return {
                label: 'Tunai',
                Icon: Banknote,
                className:
                    'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300',
            };
    }
};

const formatNumberWithDots = (val: string) => {
    const clean = val.replace(/\D/g, '');
    return clean ? new Intl.NumberFormat('id-ID').format(Number(clean)) : '';
};

export function TradeInTable({ tradeIns, catalogOptions }: TradeInTableProps) {
    const [detailItem, setDetailItem] = useState<TradeIn | null>(null);
    const [promoteItem, setPromoteItem] = useState<TradeIn | null>(null);
    const [updatingDisposition, setUpdatingDisposition] = useState(false);

    const { data, setData, post, processing, errors, clearErrors, transform } = useForm({
        catalog_mode: 'new_product' as 'new_product' | 'existing_variant' | 'new_variant',
        target_product_id: '',
        target_variant_id: '',
        variant_label: '',
        name: '',
        brand: '',
        processor: '',
        ram: '',
        storage: '',
        vga: '',
        selling_price: '',
        warranty_days: '30',
        condition_notes: '',
    });

    const selectedCatalogProduct = useMemo(
        () => catalogOptions.find((opt) => String(opt.id) === data.target_product_id) ?? null,
        [catalogOptions, data.target_product_id],
    );

    const formatCurrency = (amount: number) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(amount);

    const openPromoteModal = (item: TradeIn) => {
        clearErrors();
        const suggestedPrice = Math.ceil((item.purchase_price * 1.2) / 50000) * 50000;
        setData({
            catalog_mode: 'new_product',
            target_product_id: '',
            target_variant_id: '',
            variant_label: '',
            name: item.item_name,
            brand: item.brand || item.item_name.split(' ')[0] || '',
            processor: '',
            ram: '',
            storage: '',
            vga: '',
            selling_price: String(suggestedPrice),
            warranty_days: '30',
            condition_notes: [item.specification_summary, item.condition_notes]
                .filter(Boolean)
                .join('\n'),
        });
        setPromoteItem(item);
    };

    const submitPromote = (e: React.FormEvent) => {
        e.preventDefault();
        if (!promoteItem) return;

        transform((current) => ({
            ...current,
            target_product_id: current.target_product_id ? Number(current.target_product_id) : null,
            target_variant_id: current.target_variant_id ? Number(current.target_variant_id) : null,
            selling_price: current.selling_price ? Number(current.selling_price) : 0,
            warranty_days: current.warranty_days ? Number(current.warranty_days) : 30,
        }));

        post(promoteTradeIn.url(promoteItem.id), {
            preserveScroll: true,
            onSuccess: () => setPromoteItem(null),
        });
    };

    const handleChangeDisposition = (item: TradeIn, nextDisposition: 'inspection' | 'cannibal') => {
        setUpdatingDisposition(true);
        router.patch(
            updateTradeInDisposition.url(item.id),
            { disposition: nextDisposition },
            {
                preserveScroll: true,
                onSuccess: () => setDetailItem(null),
                onFinish: () => setUpdatingDisposition(false),
            },
        );
    };

    const renderDispositionBadge = (item: TradeIn) => {
        if (item.is_promoted) {
            return (
                <div className="flex flex-col gap-1">
                    <Badge
                        variant="outline"
                        className="w-fit gap-1 border-emerald-200 bg-emerald-50 text-xs font-medium text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300"
                    >
                        <CheckCircle2 className="h-3 w-3" />
                        Di Katalog
                    </Badge>
                    {item.catalog_product && !item.catalog_product.is_deleted && (
                        <Link
                            href={editProduct.url(item.catalog_product.id)}
                            className="inline-flex items-center gap-1 text-xs text-primary hover:underline"
                        >
                            <span className="max-w-[140px] truncate">{item.catalog_product.name}</span>
                            <ExternalLink className="h-3 w-3 shrink-0" />
                        </Link>
                    )}
                </div>
            );
        }

        if (item.disposition === 'cannibal') {
            return (
                <Badge
                    variant="outline"
                    className="gap-1 border-slate-300 bg-slate-100 text-xs font-medium text-slate-700 dark:border-slate-700 dark:bg-slate-900 dark:text-slate-300"
                >
                    <Cpu className="h-3 w-3" />
                    Kanibal
                </Badge>
            );
        }

        return (
            <Badge
                variant="outline"
                className="gap-1 border-amber-200 bg-amber-50 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
            >
                <Wrench className="h-3 w-3" />
                Perlu Cek
            </Badge>
        );
    };

    return (
        <TooltipProvider>
            <div>
                <Table>
                    <TableHeader>
                        <TableRow className="bg-muted/50">
                            <TableHead className="w-[52px] text-center">No</TableHead>
                            <TableHead>No. Pembelian</TableHead>
                            <TableHead>Penjual</TableHead>
                            <TableHead>Barang &amp; Spesifikasi</TableHead>
                            <TableHead>Tujuan</TableHead>
                            <TableHead>Metode</TableHead>
                            <TableHead className="text-right">Harga Beli</TableHead>
                            <TableHead>Tanggal</TableHead>
                            <TableHead className="w-[100px] text-right">Aksi</TableHead>
                        </TableRow>
                    </TableHeader>
                    <TableBody>
                        {tradeIns.data.length === 0 ? (
                            <TableRow>
                                <TableCell colSpan={9} className="py-10 text-center text-muted-foreground">
                                    <div className="flex flex-col items-center justify-center">
                                        <PackageOpen className="mb-2 h-10 w-10 opacity-20" />
                                        <span className="text-sm">
                                            Belum ada pembelian bekas yang sesuai filter.
                                        </span>
                                    </div>
                                </TableCell>
                            </TableRow>
                        ) : (
                            tradeIns.data.map((item, index) => {
                                const pm = getPaymentBadge(item.payment_method);
                                const MethodIcon = pm.Icon;
                                const rowNumber =
                                    (tradeIns.current_page - 1) * tradeIns.per_page + index + 1;
                                const canPromote = !item.is_promoted && item.disposition !== 'cannibal';

                                return (
                                    <TableRow key={item.id}>
                                        <TableCell className="text-center font-mono text-xs text-muted-foreground">
                                            {rowNumber}
                                        </TableCell>
                                        <TableCell className="font-mono text-sm font-medium">
                                            {item.purchase_number}
                                        </TableCell>
                                        <TableCell>
                                            <div className="text-sm font-medium text-foreground">
                                                {item.customer?.name || 'Umum'}
                                            </div>
                                            {item.customer?.phone && (
                                                <div className="font-mono text-xs text-muted-foreground">
                                                    {formatIndonesianPhone(item.customer.phone)}
                                                </div>
                                            )}
                                        </TableCell>
                                        <TableCell className="max-w-[240px]">
                                            <div className="truncate text-sm font-medium text-foreground">
                                                {item.item_name}
                                            </div>
                                            <div className="line-clamp-1 text-xs text-muted-foreground">
                                                {item.specification_summary}
                                            </div>
                                        </TableCell>
                                        <TableCell>{renderDispositionBadge(item)}</TableCell>
                                        <TableCell>
                                            <Badge
                                                variant="outline"
                                                className={`gap-1 text-xs font-normal ${pm.className}`}
                                            >
                                                <MethodIcon className="h-3 w-3" />
                                                {pm.label}
                                            </Badge>
                                        </TableCell>
                                        <TableCell className="text-right font-mono text-sm font-semibold text-rose-600 dark:text-rose-400">
                                            - {formatCurrency(item.purchase_price)}
                                        </TableCell>
                                        <TableCell className="whitespace-nowrap text-xs text-muted-foreground">
                                            <div>
                                                {format(new Date(item.created_at), 'dd MMM yyyy', {
                                                    locale: id,
                                                })}
                                            </div>
                                            {item.user_name && (
                                                <div className="text-xs opacity-80">oleh {item.user_name}</div>
                                            )}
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
                                                            onClick={() => setDetailItem(item)}
                                                        >
                                                            <Eye className="h-4 w-4" />
                                                        </Button>
                                                    </TooltipTrigger>
                                                    <TooltipContent className="text-xs">
                                                        Detail Pembelian
                                                    </TooltipContent>
                                                </Tooltip>

                                                {canPromote && (
                                                    <Tooltip>
                                                        <TooltipTrigger asChild>
                                                            <Button
                                                                type="button"
                                                                size="icon"
                                                                variant="ghost"
                                                                className="h-8 w-8 text-emerald-600 hover:bg-emerald-50 dark:hover:bg-emerald-950/40"
                                                                onClick={() => openPromoteModal(item)}
                                                            >
                                                                <Store className="h-4 w-4" />
                                                            </Button>
                                                        </TooltipTrigger>
                                                        <TooltipContent className="text-xs">
                                                            Masukkan ke Katalog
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
                    links={tradeIns.links}
                    from={tradeIns.from}
                    to={tradeIns.to}
                    total={tradeIns.total}
                />
            </div>

            {/* Modal Detail */}
            <Dialog open={Boolean(detailItem)} onOpenChange={(o) => !o && setDetailItem(null)}>
                <DialogContent className="sm:max-w-[520px]">
                    {detailItem && (
                        <>
                            <DialogHeader>
                                <div className="flex items-center justify-between gap-2 pr-6">
                                    <DialogTitle className="text-base">
                                        {detailItem.purchase_number}
                                    </DialogTitle>
                                    {renderDispositionBadge(detailItem)}
                                </div>
                                <DialogDescription className="text-xs">
                                    Penjual: {detailItem.customer?.name || 'Umum'} •{' '}
                                    {format(new Date(detailItem.created_at), 'dd MMM yyyy, HH:mm', {
                                        locale: id,
                                    })}
                                </DialogDescription>
                            </DialogHeader>

                            <div className="space-y-3 text-xs">
                                <div className="rounded-lg border bg-rose-50/50 p-3 text-center dark:bg-rose-950/20">
                                    <div className="text-muted-foreground">Harga Beli</div>
                                    <div className="mt-0.5 font-mono text-xl font-bold text-rose-600 dark:text-rose-400">
                                        {formatCurrency(detailItem.purchase_price)}
                                    </div>
                                    <div className="mt-0.5 text-muted-foreground">
                                        {getPaymentBadge(detailItem.payment_method).label} • Petugas:{' '}
                                        {detailItem.user_name || 'Admin'}
                                    </div>
                                </div>

                                <div className="rounded-lg border p-3">
                                    <div className="font-semibold text-foreground">
                                        {detailItem.item_name}
                                    </div>
                                    {detailItem.serial_number && (
                                        <div className="mt-0.5 font-mono text-muted-foreground">
                                            SN: {detailItem.serial_number}
                                        </div>
                                    )}
                                </div>

                                <div className="rounded-lg border p-3">
                                    <div className="mb-1 font-semibold text-foreground">Spesifikasi</div>
                                    <p className="whitespace-pre-wrap text-muted-foreground">
                                        {detailItem.specification_summary || '-'}
                                    </p>
                                </div>

                                <div className="rounded-lg border p-3">
                                    <div className="mb-1 font-semibold text-foreground">
                                        Kondisi &amp; Kelengkapan
                                    </div>
                                    <p className="whitespace-pre-wrap text-muted-foreground">
                                        {detailItem.condition_notes || '-'}
                                    </p>
                                </div>

                                {detailItem.catalog_variant && (
                                    <div className="rounded-lg border border-emerald-200 bg-emerald-50/40 p-3 dark:border-emerald-900 dark:bg-emerald-950/20">
                                        <div className="font-semibold text-emerald-700 dark:text-emerald-400">
                                            Tertaut di Katalog
                                        </div>
                                        <div className="mt-1 text-foreground">
                                            {detailItem.catalog_product?.name} — {detailItem.catalog_variant.label}
                                        </div>
                                        <div className="mt-0.5 font-mono text-muted-foreground">
                                            Harga Jual: {formatCurrency(detailItem.catalog_variant.selling_price)} • Stok{' '}
                                            {detailItem.catalog_variant.stock_qty}
                                        </div>
                                    </div>
                                )}
                            </div>

                            <DialogFooter className="flex-wrap gap-2">
                                {!detailItem.is_promoted && detailItem.disposition === 'inspection' && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={updatingDisposition}
                                        onClick={() => handleChangeDisposition(detailItem, 'cannibal')}
                                    >
                                        <Cpu className="mr-1.5 h-3.5 w-3.5" />
                                        Jadikan Kanibal
                                    </Button>
                                )}

                                {!detailItem.is_promoted && detailItem.disposition === 'cannibal' && (
                                    <Button
                                        type="button"
                                        variant="outline"
                                        size="sm"
                                        disabled={updatingDisposition}
                                        onClick={() => handleChangeDisposition(detailItem, 'inspection')}
                                    >
                                        <Wrench className="mr-1.5 h-3.5 w-3.5" />
                                        Ubah ke Perlu Cek
                                    </Button>
                                )}

                                {!detailItem.is_promoted && detailItem.disposition !== 'cannibal' && (
                                    <Button
                                        type="button"
                                        size="sm"
                                        onClick={() => {
                                            const target = detailItem;
                                            setDetailItem(null);
                                            openPromoteModal(target);
                                        }}
                                    >
                                        <Store className="mr-1.5 h-4 w-4" />
                                        Masukkan ke Katalog
                                    </Button>
                                )}

                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="sm"
                                    onClick={() => setDetailItem(null)}
                                >
                                    Tutup
                                </Button>
                            </DialogFooter>
                        </>
                    )}
                </DialogContent>
            </Dialog>

            {/* Modal Promosi ke Katalog */}
            <Dialog open={Boolean(promoteItem)} onOpenChange={(o) => !o && setPromoteItem(null)}>
                <DialogContent className="max-h-[90vh] overflow-y-auto sm:max-w-[580px]">
                    <form onSubmit={submitPromote}>
                        <DialogHeader>
                            <DialogTitle className="flex items-center gap-2 text-base">
                                <Store className="h-4 w-4 text-emerald-600" />
                                Masukkan ke Katalog Produk
                            </DialogTitle>
                            <DialogDescription className="text-xs">
                                Harga modal otomatis diambil dari harga beli:{' '}
                                <strong className="font-mono text-foreground">
                                    {promoteItem ? formatCurrency(promoteItem.purchase_price) : '-'}
                                </strong>
                            </DialogDescription>
                        </DialogHeader>

                        <div className="my-4 space-y-4">
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'new_product' as const, label: 'Produk Baru' },
                                    { value: 'existing_variant' as const, label: 'Tambah Stok Varian' },
                                    { value: 'new_variant' as const, label: 'Varian Spek Baru' },
                                ].map((mode) => (
                                    <button
                                        key={mode.value}
                                        type="button"
                                        disabled={
                                            mode.value !== 'new_product' && catalogOptions.length === 0
                                        }
                                        onClick={() => {
                                            setData('catalog_mode', mode.value);
                                            setData('target_variant_id', '');
                                        }}
                                        className={`rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors disabled:opacity-40 ${
                                            data.catalog_mode === mode.value
                                                ? 'border-primary bg-primary/10 text-primary'
                                                : 'border-border bg-background text-muted-foreground hover:bg-muted'
                                        }`}
                                    >
                                        {mode.label}
                                    </button>
                                ))}
                            </div>

                            {data.catalog_mode !== 'new_product' && (
                                <div className="space-y-3">
                                    <div className="space-y-1.5">
                                        <Label>Produk Katalog Tujuan *</Label>
                                        <Select
                                            value={data.target_product_id}
                                            onValueChange={(val) => {
                                                setData('target_product_id', val);
                                                setData('target_variant_id', '');
                                            }}
                                        >
                                            <SelectTrigger>
                                                <SelectValue placeholder="Pilih seri produk..." />
                                            </SelectTrigger>
                                            <SelectContent>
                                                {catalogOptions.map((opt) => (
                                                    <SelectItem key={opt.id} value={String(opt.id)}>
                                                        {opt.name}
                                                    </SelectItem>
                                                ))}
                                            </SelectContent>
                                        </Select>
                                        <InputError message={errors.target_product_id} />
                                    </div>

                                    {data.catalog_mode === 'existing_variant' && (
                                        <div className="space-y-1.5">
                                            <Label>Varian Spesifikasi *</Label>
                                            <Select
                                                value={data.target_variant_id}
                                                onValueChange={(val) => setData('target_variant_id', val)}
                                                disabled={!selectedCatalogProduct}
                                            >
                                                <SelectTrigger>
                                                    <SelectValue placeholder="Pilih varian yang sama..." />
                                                </SelectTrigger>
                                                <SelectContent>
                                                    {(selectedCatalogProduct?.variants ?? []).map((v) => (
                                                        <SelectItem key={v.id} value={String(v.id)}>
                                                            {v.label} — {formatCurrency(v.selling_price)} (Stok{' '}
                                                            {v.stock_qty})
                                                        </SelectItem>
                                                    ))}
                                                </SelectContent>
                                            </Select>
                                            <InputError message={errors.target_variant_id} />
                                        </div>
                                    )}
                                </div>
                            )}

                            {data.catalog_mode !== 'existing_variant' && (
                                <div className="grid grid-cols-2 gap-3">
                                    {data.catalog_mode === 'new_product' && (
                                        <>
                                            <div className="col-span-2 space-y-1.5">
                                                <Label>Nama Produk di Katalog *</Label>
                                                <Input
                                                    value={data.name}
                                                    onChange={(e) => setData('name', e.target.value)}
                                                    required
                                                />
                                                <InputError message={errors.name} />
                                            </div>
                                            <div className="space-y-1.5">
                                                <Label>Merek</Label>
                                                <Input
                                                    value={data.brand}
                                                    onChange={(e) => setData('brand', e.target.value)}
                                                    placeholder="Asus / Lenovo / HP"
                                                />
                                            </div>
                                        </>
                                    )}

                                    <div className="space-y-1.5">
                                        <Label>Label Varian</Label>
                                        <Input
                                            value={data.variant_label}
                                            onChange={(e) => setData('variant_label', e.target.value)}
                                            placeholder="Opsional, mis. i5 / 8GB / 256GB"
                                        />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label>Prosesor</Label>
                                        <Input
                                            value={data.processor}
                                            onChange={(e) => setData('processor', e.target.value)}
                                            placeholder="Intel Core i5 / Ryzen 5"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>RAM</Label>
                                        <Input
                                            value={data.ram}
                                            onChange={(e) => setData('ram', e.target.value)}
                                            placeholder="8GB / 16GB"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Storage</Label>
                                        <Input
                                            value={data.storage}
                                            onChange={(e) => setData('storage', e.target.value)}
                                            placeholder="512GB SSD NVMe"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>VGA</Label>
                                        <Input
                                            value={data.vga}
                                            onChange={(e) => setData('vga', e.target.value)}
                                            placeholder="Intel Iris Xe / RTX 3050"
                                        />
                                    </div>
                                    <div className="space-y-1.5">
                                        <Label>Harga Jual *</Label>
                                        <div className="relative">
                                            <span className="absolute top-2 left-3 text-xs text-muted-foreground">
                                                Rp
                                            </span>
                                            <Input
                                                className="pl-8 font-mono"
                                                value={formatNumberWithDots(data.selling_price)}
                                                onChange={(e) =>
                                                    setData(
                                                        'selling_price',
                                                        e.target.value.replace(/\D/g, ''),
                                                    )
                                                }
                                                required
                                            />
                                        </div>
                                        <InputError message={errors.selling_price} />
                                    </div>
                                    {data.catalog_mode === 'new_product' && (
                                        <div className="space-y-1.5">
                                            <Label>Garansi Toko Hari *</Label>
                                            <Input
                                                type="number"
                                                min={0}
                                                className="font-mono"
                                                value={data.warranty_days}
                                                onChange={(e) => setData('warranty_days', e.target.value)}
                                                required
                                            />
                                        </div>
                                    )}
                                </div>
                            )}

                            {data.catalog_mode !== 'existing_variant' && (
                                <div className="space-y-1.5">
                                    <Label>Catatan Kondisi</Label>
                                    <Textarea
                                        rows={2}
                                        className="resize-none text-xs"
                                        value={data.condition_notes}
                                        onChange={(e) => setData('condition_notes', e.target.value)}
                                    />
                                </div>
                            )}
                        </div>

                        <DialogFooter className="gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                onClick={() => setPromoteItem(null)}
                                disabled={processing}
                            >
                                Batal
                            </Button>
                            <Button type="submit" disabled={processing}>
                                {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                                {data.catalog_mode === 'existing_variant'
                                    ? 'Tambah Stok (+1)'
                                    : data.catalog_mode === 'new_variant'
                                      ? 'Tambahkan Varian'
                                      : 'Terbitkan ke Katalog'}
                            </Button>
                        </DialogFooter>
                    </form>
                </DialogContent>
            </Dialog>
        </TooltipProvider>
    );
}
