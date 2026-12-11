import { useForm } from '@inertiajs/react';
import {
    AlertCircle,
    Banknote,
    Cpu,
    CreditCard,
    Loader2,
    QrCode,
    Search,
    Store,
    Wrench,
} from 'lucide-react';
import { useEffect, useMemo, useRef, useState } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Dialog, DialogContent, DialogDescription, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { formatIndonesianPhone } from '@/lib/utils';
import { store as storeTradeIn } from '@/routes/sales/trade-in';
import type { TradeInCatalogOption, TradeInDispositionValue } from '@/types/sales';

interface Customer {
    id: number;
    name: string;
    phone: string;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    catalogOptions: TradeInCatalogOption[];
}

const formatNumberWithDots = (value: string) => {
    const clean = value.replace(/\D/g, '');
    if (!clean) return '';
    return new Intl.NumberFormat('id-ID').format(Number(clean));
};

const getCleanNumber = (value: string) => value.replace(/\D/g, '');

export function TradeInFormModal({ isOpen, onClose, catalogOptions }: Props) {
    const [suggestions, setSuggestions] = useState<Customer[]>([]);
    const [isSearching, setIsSearching] = useState(false);
    const [selectedCustomer, setSelectedCustomer] = useState<Customer | null>(null);
    const searchTimeout = useRef<NodeJS.Timeout | null>(null);

    const [displayPurchasePrice, setDisplayPurchasePrice] = useState('');
    const [displaySellingPrice, setDisplaySellingPrice] = useState('');

    const { data, setData, post, processing, errors, reset, clearErrors, transform } = useForm({
        phone: '',
        name: '',
        item_name: '',
        brand: '',
        serial_number: '',
        specification_summary: '',
        condition_notes: '',
        purchase_price: '',
        payment_method: 'cash' as 'cash' | 'transfer' | 'qris',
        disposition: 'catalog_ready' as TradeInDispositionValue,
        catalog_mode: 'new_product' as 'new_product' | 'existing_variant' | 'new_variant',
        catalog_name: '',
        target_product_id: '',
        target_variant_id: '',
        variant_label: '',
        processor: '',
        ram: '',
        storage: '',
        vga: '',
        selling_price: '',
        warranty_days: '30',
    });

    useEffect(() => {
        if (isOpen) {
            reset();
            setSelectedCustomer(null);
            setSuggestions([]);
            setDisplayPurchasePrice('');
            setDisplaySellingPrice('');
            clearErrors();
        }
    }, [isOpen]);

    const selectedCatalogProduct = useMemo(
        () => catalogOptions.find((opt) => String(opt.id) === data.target_product_id) ?? null,
        [catalogOptions, data.target_product_id],
    );

    const handlePurchasePriceChange = (val: string) => {
        const clean = getCleanNumber(val);
        setDisplayPurchasePrice(formatNumberWithDots(val));
        setData('purchase_price', clean);

        if (clean && !data.selling_price && data.disposition === 'catalog_ready') {
            const suggested = Math.ceil((Number(clean) * 1.2) / 50000) * 50000;
            setDisplaySellingPrice(formatNumberWithDots(String(suggested)));
            setData('selling_price', String(suggested));
        }
    };

    const handleSellingPriceChange = (val: string) => {
        setDisplaySellingPrice(formatNumberWithDots(val));
        setData('selling_price', getCleanNumber(val));
    };

    const handlePhoneChange = (val: string) => {
        const displayVal = formatIndonesianPhone(val);
        setData('phone', displayVal);

        let numericVal = displayVal.replace(/\D/g, '');
        if (numericVal.startsWith('0')) numericVal = '62' + numericVal.substring(1);
        else if (numericVal.startsWith('8') && numericVal.length >= 1) numericVal = '62' + numericVal;

        if (selectedCustomer) {
            setSelectedCustomer(null);
            setData('name', '');
        }

        if (numericVal.length >= 4) {
            if (searchTimeout.current) clearTimeout(searchTimeout.current);
            setIsSearching(true);
            searchTimeout.current = setTimeout(async () => {
                try {
                    const res = await fetch(`/api/search-customer?phone=${numericVal}`);
                    if (!res.ok) throw new Error('Network error');
                    setSuggestions(await res.json());
                } catch (e) {
                    console.error(e);
                } finally {
                    setIsSearching(false);
                }
            }, 400);
        } else {
            setSuggestions([]);
        }
    };

    const handleSelectCustomer = (customer: Customer) => {
        setSelectedCustomer(customer);
        setSuggestions([]);
        setData((prev) => ({ ...prev, phone: customer.phone, name: customer.name }));
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        let finalPhone = data.phone.replace(/\D/g, '');
        if (finalPhone.startsWith('0')) finalPhone = '62' + finalPhone.substring(1);
        else if (finalPhone.startsWith('8') && finalPhone.length >= 1) finalPhone = '62' + finalPhone;

        transform((currentData) => ({
            ...currentData,
            phone: finalPhone,
            purchase_price: currentData.purchase_price ? Number(currentData.purchase_price) : 0,
            selling_price: currentData.selling_price ? Number(currentData.selling_price) : 0,
            warranty_days: currentData.warranty_days ? Number(currentData.warranty_days) : 30,
            target_product_id: currentData.target_product_id ? Number(currentData.target_product_id) : null,
            target_variant_id: currentData.target_variant_id ? Number(currentData.target_variant_id) : null,
        }));

        post(storeTradeIn.url(), {
            preserveScroll: true,
            onSuccess: () => {
                reset();
                setDisplayPurchasePrice('');
                setDisplaySellingPrice('');
                setSelectedCustomer(null);
                setSuggestions([]);
                onClose();
            },
        });
    };

    const dispositionCards: {
        value: TradeInDispositionValue;
        label: string;
        desc: string;
        icon: typeof Store;
    }[] = [
        {
            value: 'catalog_ready',
            label: 'Langsung Katalog',
            desc: 'Unit bagus siap jual',
            icon: Store,
        },
        {
            value: 'inspection',
            label: 'Perlu Cek',
            desc: 'Cek atau servis dulu',
            icon: Wrench,
        },
        {
            value: 'cannibal',
            label: 'Kanibal',
            desc: 'Bahan sparepart saja',
            icon: Cpu,
        },
    ];

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="flex max-h-[95vh] flex-col overflow-hidden rounded-xl border-border p-0 shadow-xl sm:max-w-[880px]">
                <form onSubmit={handleSubmit} className="flex h-full flex-col overflow-hidden">
                    <div className="shrink-0 border-b border-border bg-muted/40 p-5 px-6">
                        <DialogHeader>
                            <DialogTitle className="text-lg font-bold tracking-tight text-foreground">
                                Catat Pembelian Bekas
                            </DialogTitle>
                            <DialogDescription className="mt-1 text-xs">
                                Tentukan tujuan unit agar unit bagus bisa langsung masuk katalog atau unit kanibal cukup berhenti di sini.
                            </DialogDescription>
                        </DialogHeader>
                    </div>

                    <div className="custom-scrollbar flex-1 space-y-6 overflow-y-auto p-6">
                        {Object.keys(errors).length > 0 && (
                            <Alert variant="destructive" className="border-red-500/50 bg-red-50 py-3 dark:bg-red-950/20">
                                <AlertCircle className="h-4 w-4" />
                                <AlertDescription className="text-xs font-semibold">
                                    Periksa kembali kolom yang ditandai merah.
                                </AlertDescription>
                            </Alert>
                        )}

                        {/* Pilihan Tujuan Unit */}
                        <div className="space-y-2.5">
                            <Label className="text-sm font-semibold text-foreground">
                                Tujuan Unit <span className="text-destructive">*</span>
                            </Label>
                            <div className="grid grid-cols-1 gap-2.5 sm:grid-cols-3">
                                {dispositionCards.map((opt) => {
                                    const Icon = opt.icon;
                                    const active = data.disposition === opt.value;
                                    return (
                                        <button
                                            key={opt.value}
                                            type="button"
                                            onClick={() => setData('disposition', opt.value)}
                                            className={`flex items-start gap-3 rounded-xl border p-3 text-left transition-all ${
                                                active
                                                    ? 'border-primary bg-primary/10 ring-1 ring-primary/30'
                                                    : 'border-border bg-background hover:bg-muted/50'
                                            }`}
                                        >
                                            <div
                                                className={`mt-0.5 flex h-8 w-8 shrink-0 items-center justify-center rounded-lg ${
                                                    active
                                                        ? 'bg-primary text-primary-foreground'
                                                        : 'bg-muted text-muted-foreground'
                                                }`}
                                            >
                                                <Icon className="h-4 w-4" />
                                            </div>
                                            <div>
                                                <div className="text-sm font-semibold text-foreground">
                                                    {opt.label}
                                                </div>
                                                <div className="text-xs text-muted-foreground">
                                                    {opt.desc}
                                                </div>
                                            </div>
                                        </button>
                                    );
                                })}
                            </div>
                        </div>

                        <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                            {/* KOLOM KIRI: PENJUAL & HARGA */}
                            <div className="space-y-5">
                                <div className="space-y-3.5">
                                    <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
                                        Data Penjual
                                    </h3>

                                    <div className="relative space-y-1.5">
                                        <Label htmlFor="phone">
                                            No. WhatsApp <span className="text-destructive">*</span>
                                        </Label>
                                        <div className="relative">
                                            <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                            <Input
                                                id="phone"
                                                type="tel"
                                                placeholder="081234..."
                                                className="bg-background pl-9"
                                                value={data.phone}
                                                onChange={(e) => handlePhoneChange(e.target.value)}
                                                autoComplete="off"
                                            />
                                            {isSearching && (
                                                <Loader2 className="absolute top-2.5 right-3 h-4 w-4 animate-spin text-muted-foreground" />
                                            )}
                                        </div>
                                        <InputError message={errors.phone} />

                                        {suggestions.length > 0 && !selectedCustomer && (
                                            <div className="absolute z-50 mt-1 w-full overflow-hidden rounded-md border bg-popover shadow-lg">
                                                <div className="bg-muted px-3 py-1.5 text-xs font-medium text-muted-foreground">
                                                    Pelanggan Terdaftar
                                                </div>
                                                {suggestions.map((cust) => (
                                                    <button
                                                        key={cust.id}
                                                        type="button"
                                                        className="w-full border-b px-3 py-2 text-left hover:bg-muted/60"
                                                        onClick={() => handleSelectCustomer(cust)}
                                                    >
                                                        <div className="text-sm font-semibold text-foreground">
                                                            {cust.name}
                                                        </div>
                                                        <div className="font-mono text-xs text-muted-foreground">
                                                            {cust.phone}
                                                        </div>
                                                    </button>
                                                ))}
                                            </div>
                                        )}
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="name">
                                            Nama Lengkap <span className="text-destructive">*</span>
                                        </Label>
                                        <Input
                                            id="name"
                                            placeholder="Sesuai identitas"
                                            value={data.name}
                                            onChange={(e) => setData('name', e.target.value)}
                                            readOnly={!!selectedCustomer}
                                            className={selectedCustomer ? 'bg-muted text-muted-foreground' : ''}
                                        />
                                        <InputError message={errors.name} />
                                    </div>
                                </div>

                                <div className="space-y-3.5">
                                    <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
                                        Harga & Pembayaran
                                    </h3>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="purchase_price">
                                            Harga Beli <span className="text-destructive">*</span>
                                        </Label>
                                        <div className="relative">
                                            <span className="absolute top-2.5 left-3 text-xs font-semibold text-muted-foreground">
                                                Rp
                                            </span>
                                            <Input
                                                id="purchase_price"
                                                type="text"
                                                placeholder="0"
                                                className="bg-background pl-9 font-mono font-medium"
                                                value={displayPurchasePrice}
                                                onChange={(e) => handlePurchasePriceChange(e.target.value)}
                                            />
                                        </div>
                                        <InputError message={errors.purchase_price} />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label>
                                            Metode Bayar <span className="text-destructive">*</span>
                                        </Label>
                                        <div className="grid grid-cols-3 gap-2">
                                            {[
                                                { value: 'cash' as const, label: 'Tunai', icon: Banknote },
                                                { value: 'transfer' as const, label: 'Transfer', icon: CreditCard },
                                                { value: 'qris' as const, label: 'QRIS', icon: QrCode },
                                            ].map((opt) => {
                                                const Icon = opt.icon;
                                                const active = data.payment_method === opt.value;
                                                return (
                                                    <button
                                                        key={opt.value}
                                                        type="button"
                                                        onClick={() => setData('payment_method', opt.value)}
                                                        className={`flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors ${
                                                            active
                                                                ? 'border-primary bg-primary/10 text-primary'
                                                                : 'border-border bg-background text-muted-foreground hover:bg-muted'
                                                        }`}
                                                    >
                                                        <Icon className="h-3.5 w-3.5" />
                                                        {opt.label}
                                                    </button>
                                                );
                                            })}
                                        </div>
                                        <InputError message={errors.payment_method} />
                                    </div>
                                </div>
                            </div>

                            {/* KOLOM KANAN: DETAIL PERANGKAT */}
                            <div className="space-y-3.5">
                                <h3 className="border-b border-border pb-2 text-sm font-semibold text-foreground">
                                    Detail Perangkat
                                </h3>

                                <div className="grid grid-cols-3 gap-3">
                                    <div className="col-span-2 space-y-1.5">
                                        <Label htmlFor="item_name">
                                            Nama Perangkat <span className="text-destructive">*</span>
                                        </Label>
                                        <Input
                                            id="item_name"
                                            placeholder="Lenovo ThinkPad T480"
                                            value={data.item_name}
                                            onChange={(e) => setData('item_name', e.target.value)}
                                        />
                                        <InputError message={errors.item_name} />
                                    </div>

                                    <div className="space-y-1.5">
                                        <Label htmlFor="brand">Merek</Label>
                                        <Input
                                            id="brand"
                                            placeholder="Lenovo"
                                            value={data.brand}
                                            onChange={(e) => setData('brand', e.target.value)}
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="serial_number">Serial Number</Label>
                                    <Input
                                        id="serial_number"
                                        placeholder="SN atau IMEI perangkat"
                                        value={data.serial_number}
                                        onChange={(e) => setData('serial_number', e.target.value)}
                                    />
                                    <InputError message={errors.serial_number} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="specification_summary">
                                        Ringkasan Spesifikasi <span className="text-destructive">*</span>
                                    </Label>
                                    <Textarea
                                        id="specification_summary"
                                        placeholder="Core i5-8350U, RAM 8GB, SSD 256GB"
                                        className="h-[72px] resize-none"
                                        value={data.specification_summary}
                                        onChange={(e) => setData('specification_summary', e.target.value)}
                                    />
                                    <InputError message={errors.specification_summary} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label htmlFor="condition_notes">
                                        Kondisi & Kelengkapan <span className="text-destructive">*</span>
                                    </Label>
                                    <Textarea
                                        id="condition_notes"
                                        placeholder="Fisik mulus 90%, charger ori, baterai normal"
                                        className="h-[72px] resize-none"
                                        value={data.condition_notes}
                                        onChange={(e) => setData('condition_notes', e.target.value)}
                                    />
                                    <InputError message={errors.condition_notes} />
                                </div>
                            </div>
                        </div>

                        {/* PANEL LANGSUNG KATALOG */}
                        {data.disposition === 'catalog_ready' && (
                            <div className="space-y-4 rounded-xl border border-emerald-200 bg-emerald-50/40 p-4 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                                <div className="flex flex-col gap-2 sm:flex-row sm:items-center sm:justify-between">
                                    <div className="flex items-center gap-2 text-sm font-semibold text-emerald-700 dark:text-emerald-400">
                                        <Store className="h-4 w-4" />
                                        Pengaturan Masuk Katalog
                                    </div>
                                    <div className="flex flex-wrap gap-1.5">
                                        {[
                                            { value: 'new_product' as const, label: 'Produk Baru' },
                                            { value: 'existing_variant' as const, label: 'Tambah Stok Varian' },
                                            { value: 'new_variant' as const, label: 'Tambah Varian Spek' },
                                        ].map((mode) => (
                                            <button
                                                key={mode.value}
                                                type="button"
                                                disabled={
                                                    mode.value !== 'new_product' &&
                                                    catalogOptions.length === 0
                                                }
                                                onClick={() => {
                                                    setData('catalog_mode', mode.value);
                                                    setData('target_variant_id', '');
                                                }}
                                                className={`rounded-md border px-2.5 py-1 text-xs font-medium transition-colors disabled:opacity-40 ${
                                                    data.catalog_mode === mode.value
                                                        ? 'border-emerald-600 bg-emerald-600 text-white'
                                                        : 'border-border bg-background text-muted-foreground hover:text-foreground'
                                                }`}
                                            >
                                                {mode.label}
                                            </button>
                                        ))}
                                    </div>
                                </div>

                                {data.catalog_mode !== 'new_product' && (
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                        <div className="space-y-1.5">
                                            <Label>
                                                Pilih Produk Katalog <span className="text-destructive">*</span>
                                            </Label>
                                            <Select
                                                value={data.target_product_id}
                                                onValueChange={(val) => {
                                                    setData('target_product_id', val);
                                                    setData('target_variant_id', '');
                                                }}
                                            >
                                                <SelectTrigger className="bg-background">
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
                                                <Label>
                                                    Pilih Varian Spek <span className="text-destructive">*</span>
                                                </Label>
                                                <Select
                                                    value={data.target_variant_id}
                                                    onValueChange={(val) => setData('target_variant_id', val)}
                                                    disabled={!selectedCatalogProduct}
                                                >
                                                    <SelectTrigger className="bg-background">
                                                        <SelectValue placeholder="Pilih varian yang sama..." />
                                                    </SelectTrigger>
                                                    <SelectContent>
                                                        {(selectedCatalogProduct?.variants ?? []).map((v) => (
                                                            <SelectItem key={v.id} value={String(v.id)}>
                                                                {v.label} — Rp{' '}
                                                                {new Intl.NumberFormat('id-ID').format(
                                                                    v.selling_price,
                                                                )}{' '}
                                                                (Stok {v.stock_qty})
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
                                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-4">
                                        <div className="space-y-1.5">
                                            <Label>Prosesor</Label>
                                            <Input
                                                className="bg-background"
                                                placeholder="Core i5-8350U"
                                                value={data.processor}
                                                onChange={(e) => setData('processor', e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label>RAM</Label>
                                            <Input
                                                className="bg-background"
                                                placeholder="8GB"
                                                value={data.ram}
                                                onChange={(e) => setData('ram', e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label>Storage</Label>
                                            <Input
                                                className="bg-background"
                                                placeholder="256GB SSD"
                                                value={data.storage}
                                                onChange={(e) => setData('storage', e.target.value)}
                                            />
                                        </div>
                                        <div className="space-y-1.5">
                                            <Label>VGA</Label>
                                            <Input
                                                className="bg-background"
                                                placeholder="Intel UHD / RTX"
                                                value={data.vga}
                                                onChange={(e) => setData('vga', e.target.value)}
                                            />
                                        </div>

                                        <div className="space-y-1.5 sm:col-span-2">
                                            <Label>
                                                Harga Jual <span className="text-destructive">*</span>
                                            </Label>
                                            <div className="relative">
                                                <span className="absolute top-2.5 left-3 text-xs font-semibold text-muted-foreground">
                                                    Rp
                                                </span>
                                                <Input
                                                    className="bg-background pl-9 font-mono font-medium"
                                                    placeholder="0"
                                                    value={displaySellingPrice}
                                                    onChange={(e) => handleSellingPriceChange(e.target.value)}
                                                />
                                            </div>
                                            <InputError message={errors.selling_price} />
                                        </div>

                                        {data.catalog_mode === 'new_product' ? (
                                            <div className="space-y-1.5 sm:col-span-2">
                                                <Label>Masa Garansi Hari</Label>
                                                <Input
                                                    type="number"
                                                    min={0}
                                                    className="bg-background font-mono"
                                                    value={data.warranty_days}
                                                    onChange={(e) => setData('warranty_days', e.target.value)}
                                                />
                                                <InputError message={errors.warranty_days} />
                                            </div>
                                        ) : (
                                            <div className="space-y-1.5 sm:col-span-2">
                                                <Label>Label Varian</Label>
                                                <Input
                                                    className="bg-background"
                                                    placeholder="Opsional, mis. 16GB / 512GB"
                                                    value={data.variant_label}
                                                    onChange={(e) => setData('variant_label', e.target.value)}
                                                />
                                            </div>
                                        )}
                                    </div>
                                )}
                            </div>
                        )}
                    </div>

                    <div className="flex shrink-0 justify-end gap-2 border-t border-border bg-muted/30 p-4 px-6">
                        <Button type="button" variant="outline" onClick={onClose} disabled={processing}>
                            Batal
                        </Button>
                        <Button type="submit" disabled={processing}>
                            {processing ? (
                                <>
                                    <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                                    Menyimpan...
                                </>
                            ) : data.disposition === 'catalog_ready' ? (
                                'Simpan & Masuk Katalog'
                            ) : (
                                'Simpan Pembelian'
                            )}
                        </Button>
                    </div>
                </form>
            </DialogContent>
        </Dialog>
    );
}
