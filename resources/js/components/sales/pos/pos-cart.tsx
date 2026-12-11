import {
    CreditCard,
    History,
    Minus,
    Plus,
    ShoppingCart,
    Tag,
    Trash2,
    User,
    X,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';

import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Separator } from '@/components/ui/separator';
import type { CartItem } from '@/types/pos';

interface CustomerOption {
    id: number;
    name: string;
    phone: string;
}

interface Props {
    cart: CartItem[];
    updateQuantity: (
        id: number,
        type: 'product' | 'sparepart',
        delta: number,
        variantId?: number | null,
    ) => void;
    removeFromCart: (
        id: number,
        type: 'product' | 'sparepart',
        variantId?: number | null,
    ) => void;
    clearCart: () => void;
    totalAmount: number;
    discount: number;
    setDiscount: (val: number) => void;
    finalAmount: number;
    selectedCustomer: CustomerOption | null;
    setSelectedCustomer: (cust: CustomerOption | null) => void;
    onOpenPayment: () => void;
    onOpenHistory?: () => void;
    historyCount?: number;
    processing: boolean;
}

export function PosCart({
    cart,
    updateQuantity,
    removeFromCart,
    clearCart,
    totalAmount,
    discount,
    setDiscount,
    finalAmount,
    selectedCustomer,
    setSelectedCustomer,
    onOpenPayment,
    onOpenHistory,
    historyCount = 0,
    processing,
}: Props) {
    const [custQuery, setCustQuery] = useState('');
    const [custSuggestions, setCustSuggestions] = useState<CustomerOption[]>([]);
    const searchTimer = useRef<ReturnType<typeof setTimeout> | null>(null);

    useEffect(() => {
        if (!custQuery.trim() || custQuery.trim().length < 3) {
            setCustSuggestions([]);
            return;
        }

        if (searchTimer.current) clearTimeout(searchTimer.current);
        searchTimer.current = setTimeout(async () => {
            try {
                let q = custQuery.trim();
                const numeric = q.replace(/\D/g, '');
                if (numeric.length >= 4 && numeric === q.replace(/[\s+-]/g, '')) {
                    if (numeric.startsWith('0')) q = '62' + numeric.substring(1);
                    else if (numeric.startsWith('8')) q = '62' + numeric;
                    else q = numeric;
                }
                const res = await fetch(`/api/search-customer?phone=${encodeURIComponent(q)}`);
                if (res.ok) {
                    const data = await res.json();
                    setCustSuggestions(Array.isArray(data) ? data.slice(0, 5) : []);
                }
            } catch {
                setCustSuggestions([]);
            }
        }, 300);

        return () => {
            if (searchTimer.current) clearTimeout(searchTimer.current);
        };
    }, [custQuery]);

    const formatRupiah = (angka: number) =>
        new Intl.NumberFormat('id-ID', {
            style: 'currency',
            currency: 'IDR',
            maximumFractionDigits: 0,
        }).format(angka);

    const totalItems = cart.reduce((acc, item) => acc + item.quantity, 0);

    return (
        <div className="flex min-h-0 w-full shrink-0 flex-col overflow-hidden rounded-xl border bg-card shadow-sm lg:w-[380px] xl:w-[410px]">
            {/* Header Bill Panel */}
            <div className="flex shrink-0 items-center justify-between border-b bg-muted/40 px-4 py-3">
                <div className="flex items-center gap-2">
                    <ShoppingCart className="h-4 w-4 text-primary" />
                    <h2 className="text-sm font-semibold text-foreground">Pesanan Aktif</h2>
                    <Badge variant="secondary" className="font-mono text-xs">
                        {totalItems}
                    </Badge>
                </div>
                <div className="flex items-center gap-1">
                    {cart.length > 0 && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={clearCart}
                            className="h-7 px-2 text-xs text-muted-foreground hover:text-destructive"
                        >
                            Kosongkan
                        </Button>
                    )}
                    {onOpenHistory && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="icon"
                            onClick={onOpenHistory}
                            title={`Riwayat Hari Ini (${historyCount})`}
                            className="h-7 w-7 text-muted-foreground hover:text-foreground"
                        >
                            <History className="h-4 w-4" />
                        </Button>
                    )}
                </div>
            </div>

            {/* Pelanggan Opsional */}
            <div className="relative shrink-0 border-b bg-muted/15 px-3.5 py-2.5">
                {selectedCustomer ? (
                    <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/60 px-3 py-1.5 text-xs dark:border-emerald-900 dark:bg-emerald-950/30">
                        <div className="flex min-w-0 items-center gap-2">
                            <User className="h-3.5 w-3.5 shrink-0 text-emerald-600 dark:text-emerald-400" />
                            <span className="truncate font-semibold text-foreground">
                                {selectedCustomer.name}
                            </span>
                            <span className="font-mono text-muted-foreground">
                                ({selectedCustomer.phone})
                            </span>
                        </div>
                        <button
                            type="button"
                            onClick={() => {
                                setSelectedCustomer(null);
                                setCustQuery('');
                            }}
                            className="text-muted-foreground hover:text-destructive"
                            title="Hapus pelanggan"
                        >
                            <X className="h-3.5 w-3.5" />
                        </button>
                    </div>
                ) : (
                    <div className="relative">
                        <User className="absolute top-2.5 left-2.5 h-3.5 w-3.5 text-muted-foreground" />
                        <Input
                            placeholder="Pelanggan Umum (ketik no. HP untuk tautkan)..."
                            className="h-8 bg-background pl-8 text-xs"
                            value={custQuery}
                            onChange={(e) => setCustQuery(e.target.value)}
                        />
                        {custSuggestions.length > 0 && (
                            <div className="absolute top-9 left-0 z-50 w-full overflow-hidden rounded-lg border bg-popover shadow-md">
                                {custSuggestions.map((c) => (
                                    <button
                                        key={c.id}
                                        type="button"
                                        onClick={() => {
                                            setSelectedCustomer(c);
                                            setCustSuggestions([]);
                                            setCustQuery('');
                                        }}
                                        className="flex w-full items-center justify-between border-b px-3 py-2 text-left text-xs last:border-0 hover:bg-muted"
                                    >
                                        <span className="font-semibold text-foreground">{c.name}</span>
                                        <span className="font-mono text-muted-foreground">{c.phone}</span>
                                    </button>
                                ))}
                            </div>
                        )}
                    </div>
                )}
            </div>

            {/* Daftar Item Belanja (Lega & Scrollable) */}
            <div className="custom-scrollbar min-h-0 flex-1 space-y-2 overflow-y-auto p-3.5">
                {cart.length === 0 ? (
                    <div className="flex h-full min-h-[180px] flex-col items-center justify-center text-center text-muted-foreground">
                        <div className="mb-3 flex h-12 w-12 items-center justify-center rounded-full bg-muted">
                            <ShoppingCart className="h-5 w-5 opacity-50" />
                        </div>
                        <p className="text-sm font-medium text-foreground">Belum ada item dipilih</p>
                        <p className="mt-1 max-w-[220px] text-xs">
                            Klik produk/sparepart di panel kiri atau scan barcode untuk menambahkan.
                        </p>
                    </div>
                ) : (
                    cart.map((item) => (
                        <div
                            key={`${item.type}-${item.id}-${item.variant_id ?? 0}`}
                            className="flex flex-col gap-2 rounded-lg border bg-background p-3"
                        >
                            <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0 flex-1">
                                    <h4 className="line-clamp-2 text-sm leading-snug font-medium text-foreground">
                                        {item.name}
                                    </h4>
                                    <p className="mt-0.5 font-mono text-xs text-muted-foreground">
                                        {formatRupiah(item.price)}
                                        {item.type === 'product' ? ' • Unit' : ' / pcs'}
                                    </p>
                                </div>
                                <Button
                                    type="button"
                                    variant="ghost"
                                    size="icon"
                                    className="h-7 w-7 shrink-0 text-muted-foreground hover:bg-destructive/10 hover:text-destructive"
                                    onClick={() => removeFromCart(item.id, item.type, item.variant_id)}
                                    title="Hapus item"
                                >
                                    <Trash2 className="h-3.5 w-3.5" />
                                </Button>
                            </div>

                            <div className="flex items-center justify-between border-t border-dashed pt-2">
                                <div className="flex items-center gap-1 rounded-md border bg-muted/40 p-0.5">
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 rounded-sm"
                                        onClick={() =>
                                            updateQuantity(item.id, item.type, -1, item.variant_id)
                                        }
                                        disabled={item.quantity <= 1}
                                    >
                                        <Minus className="h-3 w-3" />
                                    </Button>
                                    <span className="w-7 text-center font-mono text-xs font-semibold">
                                        {item.quantity}
                                    </span>
                                    <Button
                                        type="button"
                                        variant="ghost"
                                        size="icon"
                                        className="h-6 w-6 rounded-sm"
                                        onClick={() =>
                                            updateQuantity(item.id, item.type, 1, item.variant_id)
                                        }
                                        disabled={item.quantity >= item.maxStock}
                                    >
                                        <Plus className="h-3 w-3" />
                                    </Button>
                                </div>
                                <span className="font-mono text-sm font-bold text-foreground">
                                    {formatRupiah(item.price * item.quantity)}
                                </span>
                            </div>
                        </div>
                    ))
                )}
            </div>

            {/* Footer Ringkas: Subtotal, Diskon, Total & 1 Tombol Bayar */}
            <div className="shrink-0 space-y-3 border-t bg-muted/25 p-4">
                <div className="space-y-2 text-xs">
                    <div className="flex items-center justify-between text-muted-foreground">
                        <span>Subtotal ({totalItems} item)</span>
                        <span className="font-mono text-sm font-medium text-foreground">
                            {formatRupiah(totalAmount)}
                        </span>
                    </div>
                    <div className="flex items-center justify-between gap-2 text-muted-foreground">
                        <span className="inline-flex items-center gap-1.5">
                            <Tag className="h-3.5 w-3.5" />
                            Diskon (Rp)
                        </span>
                        <Input
                            className="h-8 w-36 bg-background text-right font-mono text-xs"
                            value={
                                discount === 0
                                    ? ''
                                    : new Intl.NumberFormat('id-ID').format(discount)
                            }
                            onChange={(e) => {
                                const clean = e.target.value.replace(/\D/g, '');
                                setDiscount(Math.min(totalAmount, Number(clean)));
                            }}
                            disabled={cart.length === 0}
                            placeholder="0"
                        />
                    </div>
                </div>

                <Separator />

                <div className="flex items-baseline justify-between">
                    <span className="text-sm font-semibold text-foreground">Total Bayar</span>
                    <span className="font-mono text-2xl font-extrabold tracking-tight text-primary">
                        {formatRupiah(finalAmount)}
                    </span>
                </div>

                <Button
                    type="button"
                    size="lg"
                    className="h-11 w-full text-sm font-bold shadow-xs"
                    disabled={cart.length === 0 || processing}
                    onClick={onOpenPayment}
                >
                    <CreditCard className="mr-2 h-4 w-4" />
                    {cart.length > 0
                        ? `Bayar • ${formatRupiah(finalAmount)} (F2)`
                        : 'Bayar Sekarang (F2)'}
                </Button>
            </div>
        </div>
    );
}
