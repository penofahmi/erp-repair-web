import { useForm } from '@inertiajs/react';
import { ArrowRight, Loader2, SlidersHorizontal } from 'lucide-react';
import { useEffect } from 'react';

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
import { cn } from '@/lib/utils';
import type { SparePart } from '@/types/sparepart';

interface SparepartOpnameModalProps {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    part: SparePart | null;
}

const QUICK_REASONS = [
    'Stok Awal Gudang',
    'Koreksi Stok Minus Servis',
    'Hasil Stock Opname Fisik',
    'Barang Rusak / Cacat',
    'Selisih Hitung Kasir',
];

export function SparepartOpnameModal({
    open,
    onOpenChange,
    part,
}: SparepartOpnameModalProps) {
    const { data, setData, patch, processing, errors, clearErrors } = useForm({
        mode: 'set' as 'set' | 'add' | 'subtract',
        quantity: '0',
        reason: '',
    });

    useEffect(() => {
        if (open && part) {
            clearErrors();
            setData({
                mode: 'set',
                quantity: String(Math.max(0, part.stock)),
                reason: part.stock < 0 ? 'Koreksi Stok Minus Servis' : '',
            });
        }
    }, [open, part]);

    if (!part) return null;

    const qtyNum = Number(data.quantity) || 0;
    const previewStock =
        data.mode === 'add'
            ? part.stock + qtyNum
            : data.mode === 'subtract'
              ? part.stock - qtyNum
              : qtyNum;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        patch(`/inventory/spareparts/${part.id}/adjust-stock`, {
            preserveScroll: true,
            onSuccess: () => onOpenChange(false),
        });
    };

    return (
        <Dialog open={open} onOpenChange={onOpenChange}>
            <DialogContent className="sm:max-w-[480px]">
                <form onSubmit={handleSubmit}>
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2">
                            <SlidersHorizontal className="h-4 w-4 text-primary" />
                            Penyesuaian Stok
                        </DialogTitle>
                        <DialogDescription>
                            Sesuaikan jumlah fisik <strong>{part.name}</strong> tanpa mencatat transaksi belanja supplier.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="my-5 space-y-4">
                        {/* Preview Stok Lama -> Baru */}
                        <div className="flex items-center justify-between rounded-lg border bg-muted/40 px-4 py-3">
                            <div>
                                <div className="text-xs text-muted-foreground">Stok Tercatat</div>
                                <div
                                    className={cn(
                                        'font-mono text-xl font-bold',
                                        part.stock < 0 ? 'text-rose-600' : 'text-foreground',
                                    )}
                                >
                                    {part.stock} Pcs
                                </div>
                            </div>
                            <ArrowRight className="h-5 w-5 text-muted-foreground" />
                            <div className="text-right">
                                <div className="text-xs text-muted-foreground">Stok Baru</div>
                                <div
                                    className={cn(
                                        'font-mono text-xl font-bold',
                                        previewStock < 0
                                            ? 'text-rose-600'
                                            : previewStock === 0
                                              ? 'text-amber-600'
                                              : 'text-emerald-600',
                                    )}
                                >
                                    {previewStock} Pcs
                                </div>
                            </div>
                        </div>

                        {/* Mode Penyesuaian */}
                        <div className="space-y-2">
                            <Label>Metode Penyesuaian</Label>
                            <div className="grid grid-cols-3 gap-2">
                                {[
                                    { value: 'set' as const, label: 'Atur Jadi' },
                                    { value: 'add' as const, label: 'Tambah (+)' },
                                    { value: 'subtract' as const, label: 'Kurangi (-)' },
                                ].map((opt) => (
                                    <button
                                        key={opt.value}
                                        type="button"
                                        onClick={() => setData('mode', opt.value)}
                                        className={cn(
                                            'rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                                            data.mode === opt.value
                                                ? 'border-primary bg-primary/10 text-primary'
                                                : 'border-input bg-background text-muted-foreground hover:bg-muted',
                                        )}
                                    >
                                        {opt.label}
                                    </button>
                                ))}
                            </div>
                        </div>

                        {/* Jumlah */}
                        <div className="space-y-2">
                            <Label htmlFor="opname-qty">
                                {data.mode === 'set'
                                    ? 'Jumlah Stok Fisik Sebenarnya'
                                    : data.mode === 'add'
                                      ? 'Jumlah Tambahan (Pcs)'
                                      : 'Jumlah Pengurangan (Pcs)'}{' '}
                                <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="opname-qty"
                                type="number"
                                min={0}
                                className="font-mono"
                                value={data.quantity}
                                onChange={(e) => setData('quantity', e.target.value)}
                                required
                            />
                            <InputError message={errors.quantity} />
                        </div>

                        {/* Alasan */}
                        <div className="space-y-2">
                            <Label htmlFor="opname-reason">
                                Alasan Penyesuaian <span className="text-destructive">*</span>
                            </Label>
                            <Input
                                id="opname-reason"
                                placeholder="Cth: Hasil hitung fisik gudang"
                                value={data.reason}
                                onChange={(e) => setData('reason', e.target.value)}
                                required
                            />
                            <div className="flex flex-wrap gap-1.5 pt-1">
                                {QUICK_REASONS.map((tag) => (
                                    <button
                                        key={tag}
                                        type="button"
                                        onClick={() => setData('reason', tag)}
                                        className="rounded-full border bg-muted/50 px-2.5 py-0.5 text-xs text-muted-foreground transition-colors hover:border-primary/40 hover:bg-primary/10 hover:text-primary"
                                    >
                                        {tag}
                                    </button>
                                ))}
                            </div>
                            <InputError message={errors.reason} />
                        </div>
                    </div>

                    <DialogFooter className="gap-2">
                        <Button
                            type="button"
                            variant="outline"
                            onClick={() => onOpenChange(false)}
                            disabled={processing}
                        >
                            Batal
                        </Button>
                        <Button type="submit" disabled={processing}>
                            {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            Simpan Penyesuaian
                        </Button>
                    </DialogFooter>
                </form>
            </DialogContent>
        </Dialog>
    );
}

