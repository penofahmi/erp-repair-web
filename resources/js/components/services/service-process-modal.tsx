import { router, useForm } from '@inertiajs/react';
import axios from 'axios';
import {
    ArrowDownLeft,
    ArrowLeft,
    ArrowUpRight,
    Banknote,
    Check,
    CheckCircle,
    CheckCircle2,
    CreditCard,
    FileText,
    HandCoins,
    Home,
    MapPin,
    MoreVertical,
    Play,
    Plus,
    QrCode,
    RotateCcw,
    Save,
    Search,
    Send,
    ShieldCheck,
    Trash2,
    Undo2,
    UserCheck,
    Wrench,
    XCircle,
    Zap,
} from 'lucide-react';
import { useEffect, useRef, useState } from 'react';
import { toast } from 'sonner';

import { Alert as UIAlert, AlertDescription } from '@/components/ui/alert';
import {
    AlertDialog,
    AlertDialogAction,
    AlertDialogCancel,
    AlertDialogContent,
    AlertDialogDescription,
    AlertDialogFooter,
    AlertDialogHeader,
    AlertDialogTitle,
} from '@/components/ui/alert-dialog';
import { Badge } from '@/components/ui/badge';
import { Button } from '@/components/ui/button';
import {
    Dialog,
    DialogContent,
    DialogDescription,
    DialogHeader,
    DialogTitle,
} from '@/components/ui/dialog';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn } from '@/lib/utils';
import type { ServiceListItem, TechnicianOption } from '@/types/service';

interface ServiceProcessModalProps {
    isOpen: boolean;
    onClose: () => void;
    service:
        | (ServiceListItem & {
              final_cost?: string | number | null;
              down_payment?: string | number | null;
              refund_amount?: string | number | null;
              warranty_refund_info?: {
                  warranty_code: string;
                  original_order_number: string;
                  max_refundable: number;
              } | null;
          })
        | null;
    available_spare_parts?: any[];
    technicians?: TechnicianOption[];
    initialMode?: 'default' | 'fast_track_complete';
}

const FAST_TRACK_ELIGIBLE_STATUSES = ['waiting_checking', 'waiting_approval', 'approved'];

export function ServiceProcessModal({
    isOpen,
    onClose,
    service,
    technicians = [],
    initialMode = 'default',
}: ServiceProcessModalProps) {
    const { data, setData, processing, clearErrors } = useForm({
        estimated_cost: '',
        final_cost: '',
        down_payment: '',
        refund_amount: '',
        technician_id: 'unassigned',
        technician_notes: '',
        warranty_days: '30',
        is_full_update: false,
        payment_method: 'cash',
    });

    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        action: string;
        title: string;
        desc: string;
        isWa?: boolean;
    }>({
        open: false,
        action: '',
        title: '',
        desc: '',
        isWa: false,
    });

    const [isFastTrackComplete, setIsFastTrackComplete] = useState(false);
    const [isEditingDp, setIsEditingDp] = useState(false);
    const [cancelCheckingFee, setCancelCheckingFee] = useState('');
    const [detachingPivotId, setDetachingPivotId] = useState<number | null>(null);

    // State untuk input sparepart
    const [selectedSparepart, setSelectedSparepart] = useState<string>('');
    const [sparepartSearchQuery, setSparepartSearchQuery] = useState('');
    const [isSparepartDropdownOpen, setIsSparepartDropdownOpen] = useState(false);
    const [sparepartQty, setSparepartQty] = useState<number>(1);
    const [fetchedSpareparts, setFetchedSpareparts] = useState<any[]>([]);

    const sparepartDropdownRef = useRef<HTMLDivElement>(null);

    useEffect(() => {
        const delayDebounceFn = setTimeout(() => {
            if (sparepartSearchQuery && !selectedSparepart) {
                axios
                    .get(`/api/spare-parts/search?q=${encodeURIComponent(sparepartSearchQuery)}`)
                    .then((res) => setFetchedSpareparts(res.data))
                    .catch(() => setFetchedSpareparts([]));
            } else if (!sparepartSearchQuery) {
                setFetchedSpareparts([]);
            }
        }, 300);
        return () => clearTimeout(delayDebounceFn);
    }, [sparepartSearchQuery, selectedSparepart]);

    useEffect(() => {
        function handleClickOutside(event: MouseEvent) {
            if (
                sparepartDropdownRef.current &&
                !sparepartDropdownRef.current.contains(event.target as Node)
            ) {
                setIsSparepartDropdownOpen(false);
            }
        }
        document.addEventListener('mousedown', handleClickOutside);
        return () => document.removeEventListener('mousedown', handleClickOutside);
    }, []);

    useEffect(() => {
        if (isOpen && service) {
            const initialFinalCost =
                service.final_cost !== null && service.final_cost !== undefined
                    ? Number(service.final_cost)
                    : service.estimated_cost
                      ? Number(service.estimated_cost)
                      : 0;

            const initialDp = service.down_payment ? Number(service.down_payment) : 0;
            const initialRefund =
                service.refund_amount !== undefined && service.refund_amount !== null
                    ? Number(service.refund_amount)
                    : initialDp;

            setData({
                estimated_cost: service.estimated_cost
                    ? Math.round(Number(service.estimated_cost)).toString()
                    : '',
                final_cost:
                    service.status === 'cancelled' || service.status === 'returned'
                        ? service.final_cost !== null && service.final_cost !== undefined
                            ? Math.round(Number(service.final_cost)).toString()
                            : '0'
                        : initialFinalCost
                          ? Math.round(initialFinalCost).toString()
                          : '',
                down_payment: initialDp ? Math.round(initialDp).toString() : '',
                refund_amount: initialRefund ? Math.round(initialRefund).toString() : '',
                technician_id: service.technician_id ? String(service.technician_id) : 'unassigned',
                technician_notes: service.technician_notes || '',
                warranty_days: '30',
                is_full_update: false,
                payment_method: 'cash',
            });
            clearErrors();
            setIsEditingDp(false);
            setCancelCheckingFee('');
            setSelectedSparepart('');
            setSparepartSearchQuery('');
            setSparepartQty(1);
            setIsFastTrackComplete(
                initialMode === 'fast_track_complete' &&
                    FAST_TRACK_ELIGIBLE_STATUSES.includes(service.status),
            );
        }
    }, [isOpen, service?.id, initialMode]);

    if (!service) return null;

    const formatRupiah = (angka: string | number | null | undefined) => {
        if (!angka) return '0';
        return new Intl.NumberFormat('id-ID').format(Number(angka));
    };

    const processAction = (targetStatus: string, isTriggerWa: boolean = false) => {
        setSelectedSparepart('');
        setSparepartSearchQuery('');
        setSparepartQty(1);

        const payload: Record<string, any> = {
            status: targetStatus,
            estimated_cost: data.estimated_cost ? Number(data.estimated_cost) : null,
            final_cost:
                targetStatus === 'cancelled'
                    ? cancelCheckingFee !== ''
                        ? Number(cancelCheckingFee)
                        : 0
                    : data.final_cost !== ''
                      ? Number(data.final_cost)
                      : null,
            down_payment: data.down_payment ? Number(data.down_payment) : 0,
            refund_amount: data.refund_amount ? Number(data.refund_amount) : 0,
            technician_notes: data.technician_notes,
            warranty_days: data.warranty_days ? Number(data.warranty_days) : 0,
            payment_method: data.payment_method || 'cash',
            is_full_update: false,
            send_wa: isTriggerWa,
        };

        if (data.technician_id && data.technician_id !== 'unassigned') {
            payload.technician_id = Number(data.technician_id);
        } else if (service.technician_id) {
            payload.technician_id = null;
        }

        const toastId = isTriggerWa
            ? toast.loading('Menyimpan data dan mengirim pesan WhatsApp...')
            : toast.loading('Menyimpan data...');

        router.put(`/services/${service.id}`, payload, {
            preserveScroll: true,
            onSuccess: () => {
                toast.dismiss(toastId);
                setIsFastTrackComplete(false);
                onClose();
            },
            onError: (errors) => {
                toast.dismiss(toastId);
                const firstErr = Object.values(errors)[0];
                if (firstErr) {
                    toast.error(String(firstErr));
                }
            },
        });
    };

    const handleConfirmAlert = () => {
        if (alertConfig.action) processAction(alertConfig.action, alertConfig.isWa);
        setAlertConfig({ ...alertConfig, open: false });
    };

    const handleAddSparepart = () => {
        if (!selectedSparepart || !service) return;
        router.post(
            `/services/${service.id}/spareparts`,
            {
                spare_part_id: selectedSparepart,
                quantity: sparepartQty,
            },
            {
                preserveScroll: true,
                preserveState: true,
                onSuccess: () => {
                    setSelectedSparepart('');
                    setSparepartSearchQuery('');
                    setSparepartQty(1);
                },
            },
        );
    };

    const handleRemoveSparepart = (pivotId: number) => {
        if (detachingPivotId === pivotId) return;
        setDetachingPivotId(pivotId);
        router.delete(`/services/${service.id}/spareparts/${pivotId}`, {
            preserveScroll: true,
            preserveState: true,
            onFinish: () => setDetachingPivotId(null),
        });
    };

    const renderCompletionWorkForm = (isFastTrack: boolean) => {
        return (
            <div className="flex h-full flex-col space-y-4">
                {isFastTrack && (
                    <UIAlert className="border-emerald-200 bg-emerald-50/70 py-2.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                        <AlertDescription className="flex items-center justify-between gap-2 text-xs font-medium text-emerald-800 dark:text-emerald-300">
                            <span className="flex items-center gap-2">
                                <Zap className="h-4 w-4 shrink-0 text-emerald-600 dark:text-emerald-400" />
                                <span>
                                    <strong>Mode Cepat (Fast-Track):</strong> Tandai langsung{' '}
                                    <strong>Selesai (Siap Diambil)</strong> dari status{' '}
                                    <em>{service.status_label}</em>.
                                </span>
                            </span>
                        </AlertDescription>
                    </UIAlert>
                )}

                {/* Pilih Teknisi Pengerja */}
                {technicians.length > 0 && (
                    <div className="space-y-1.5">
                        <Label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            <UserCheck className="h-3.5 w-3.5" />
                            Teknisi Pengerja
                        </Label>
                        <Select
                            value={data.technician_id}
                            onValueChange={(val) => setData('technician_id', val)}
                        >
                            <SelectTrigger className="h-9 bg-background text-sm">
                                <SelectValue placeholder="Pilih teknisi yang mengerjakan..." />
                            </SelectTrigger>
                            <SelectContent>
                                <SelectItem value="unassigned">
                                    Belum dipilih (Otomatis jika akun teknisi)
                                </SelectItem>
                                {technicians.map((tech) => (
                                    <SelectItem key={tech.id} value={String(tech.id)}>
                                        {tech.name}
                                    </SelectItem>
                                ))}
                            </SelectContent>
                        </Select>
                    </div>
                )}

                {/* Sparepart Terpakai */}
                <div className="space-y-3 rounded-xl border bg-muted/30 p-3.5">
                    <Label className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                        <Wrench className="h-3.5 w-3.5 text-primary" />
                        Sparepart Terpakai (Opsional — Potong Stok Otomatis)
                    </Label>
                    <div className="relative z-50 flex flex-col gap-2 sm:flex-row">
                        <div className="relative flex-1" ref={sparepartDropdownRef}>
                            <div className="relative">
                                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                                <Input
                                    className="h-9 bg-background pr-8 pl-9 text-sm"
                                    placeholder="Cari sparepart yang dipasang..."
                                    value={sparepartSearchQuery}
                                    onChange={(e) => {
                                        setSparepartSearchQuery(e.target.value);
                                        setIsSparepartDropdownOpen(true);
                                        setSelectedSparepart('');
                                    }}
                                    onFocus={() => setIsSparepartDropdownOpen(true)}
                                />
                                {sparepartSearchQuery && (
                                    <button
                                        type="button"
                                        className="absolute top-2.5 right-2.5 text-muted-foreground hover:text-destructive"
                                        onClick={() => {
                                            setSelectedSparepart('');
                                            setSparepartSearchQuery('');
                                            setIsSparepartDropdownOpen(true);
                                        }}
                                    >
                                        <XCircle className="h-4 w-4" />
                                    </button>
                                )}
                            </div>

                            {isSparepartDropdownOpen && (
                                <div className="custom-scrollbar absolute z-50 mt-1 max-h-56 w-full overflow-y-auto rounded-lg border bg-popover shadow-md">
                                    {fetchedSpareparts.length > 0 ? (
                                        fetchedSpareparts.map((sp) => {
                                            const isOutOfStock = !sp.is_always_indent && sp.stock <= 0;
                                            return (
                                                <button
                                                    key={sp.id}
                                                    type="button"
                                                    disabled={isOutOfStock}
                                                    className={cn(
                                                        'flex w-full items-center justify-between border-b px-3 py-2 text-left text-sm transition-colors last:border-0 hover:bg-muted',
                                                        isOutOfStock
                                                            ? 'cursor-not-allowed opacity-50'
                                                            : 'cursor-pointer',
                                                    )}
                                                    onClick={() => {
                                                        setSelectedSparepart(String(sp.id));
                                                        setSparepartSearchQuery(sp.name);
                                                        setIsSparepartDropdownOpen(false);
                                                    }}
                                                >
                                                    <span className="font-medium text-foreground">
                                                        {sp.name}
                                                    </span>
                                                    <span className="ml-2 shrink-0 text-xs text-muted-foreground">
                                                        {sp.is_always_indent
                                                            ? '(Inden)'
                                                            : isOutOfStock
                                                              ? '(Stok Habis)'
                                                              : `(Stok: ${sp.stock})`}
                                                    </span>
                                                </button>
                                            );
                                        })
                                    ) : (
                                        <div className="p-3 text-center text-xs text-muted-foreground">
                                            Ketik nama atau SKU sparepart...
                                        </div>
                                    )}
                                </div>
                            )}
                        </div>
                        <div className="flex gap-2">
                            <Input
                                type="number"
                                min="1"
                                className="h-9 w-16 bg-background px-2 text-center font-mono text-sm font-semibold"
                                value={sparepartQty}
                                onChange={(e) => setSparepartQty(Math.max(1, Number(e.target.value)))}
                                title="Kuantitas"
                            />
                            <Button
                                type="button"
                                size="sm"
                                onClick={handleAddSparepart}
                                disabled={!selectedSparepart || processing}
                                className="h-9 shrink-0"
                            >
                                <Plus className="mr-1 h-4 w-4" /> Tambah
                            </Button>
                        </div>
                    </div>

                    {service.spare_parts && service.spare_parts.length > 0 && (
                        <div className="custom-scrollbar max-h-28 space-y-1.5 overflow-y-auto pr-1">
                            {service.spare_parts.map((sp: any) => (
                                <div
                                    key={sp.pivot_id ?? sp.id}
                                    className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs"
                                >
                                    <div className="flex items-center gap-2">
                                        <Badge variant="secondary" className="font-mono text-xs">
                                            {sp.quantity}x
                                        </Badge>
                                        <span className="font-medium text-foreground">{sp.name}</span>
                                    </div>
                                    <button
                                        type="button"
                                        onClick={() => handleRemoveSparepart(sp.pivot_id)}
                                        className="text-muted-foreground transition-colors hover:text-destructive"
                                        title="Copot sparepart"
                                    >
                                        <Trash2 className="h-3.5 w-3.5" />
                                    </button>
                                </div>
                            ))}
                        </div>
                    )}
                </div>

                {/* Estimasi & Biaya Akhir */}
                <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                    <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-muted-foreground">
                            Estimasi Awal
                        </Label>
                        <Input
                            disabled
                            className="h-9 bg-muted font-mono text-sm text-foreground"
                            value={`Rp ${formatRupiah(data.estimated_cost)}`}
                        />
                    </div>
                    <div className="space-y-1.5">
                        <Label className="text-xs font-semibold text-primary">
                            Biaya Akhir (Final Cost)
                        </Label>
                        <div className="relative">
                            <span className="absolute top-2.5 left-3 font-mono text-xs font-semibold text-muted-foreground">
                                Rp
                            </span>
                            <Input
                                type="text"
                                placeholder="0"
                                className="h-9 border-primary/40 bg-background pl-9 font-mono text-sm font-bold text-primary"
                                value={data.final_cost ? formatRupiah(Number(data.final_cost)) : ''}
                                onChange={(e) => {
                                    const clean = e.target.value.replace(/\D/g, '');
                                    setData('final_cost', clean);
                                }}
                            />
                        </div>
                    </div>
                </div>

                {/* Catatan Tindakan */}
                <div className="flex min-h-0 flex-1 flex-col space-y-1.5">
                    <Label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                        <FileText className="h-3.5 w-3.5" />
                        Tindakan / Catatan Pekerjaan
                    </Label>
                    <Textarea
                        placeholder="Misal: Ganti SSD 256GB, instal ulang Windows 11, bersihkan kipas & ganti pasta..."
                        className="custom-scrollbar min-h-[84px] flex-1 resize-none bg-background text-sm"
                        value={data.technician_notes}
                        onChange={(e) => setData('technician_notes', e.target.value)}
                    />
                </div>
            </div>
        );
    };

    const renderFastTrackPrompt = () => (
        <div className="flex items-center justify-between gap-3 rounded-xl border border-dashed border-emerald-300 bg-emerald-50/50 px-3.5 py-2.5 dark:border-emerald-800 dark:bg-emerald-950/20">
            <div className="text-xs text-muted-foreground">
                <span className="font-semibold text-foreground">Unit sudah selesai di rak depan?</span>{' '}
                Langsung tandai selesai dalam 1 langkah.
            </div>
            <Button
                type="button"
                size="sm"
                variant="outline"
                onClick={() => {
                    if (!data.final_cost && data.estimated_cost) {
                        setData('final_cost', data.estimated_cost);
                    }
                    setIsFastTrackComplete(true);
                }}
                className="shrink-0 border-emerald-300 text-xs font-semibold text-emerald-700 hover:bg-emerald-100 dark:border-emerald-800 dark:text-emerald-300 dark:hover:bg-emerald-950/50"
            >
                <Zap className="mr-1.5 h-3.5 w-3.5" />
                Langsung Selesai
            </Button>
        </div>
    );

    const renderFormContent = () => {
        const status = service.status;
        const isWarranty = service?.complaint?.startsWith('KLAIM GARANSI');

        const warningBawaPulang = !service.is_unit_left_at_store &&
            status !== 'taken' &&
            status !== 'returned' && (
                <UIAlert className="border-amber-300 bg-amber-50/70 py-2.5 dark:border-amber-800 dark:bg-amber-950/30">
                    <AlertDescription className="flex items-center gap-2 text-xs font-medium text-amber-800 dark:text-amber-300">
                        <Home className="h-4 w-4 shrink-0" />
                        Unit saat ini tidak berada di toko (dibawa pulang pelanggan / inden).
                    </AlertDescription>
                </UIAlert>
            );

        // Mode Cepat (Fast-Track) dari status awal langsung ke Selesai
        if (isFastTrackComplete && FAST_TRACK_ELIGIBLE_STATUSES.includes(status)) {
            return (
                <div className="space-y-4">
                    {warningBawaPulang}
                    {renderCompletionWorkForm(true)}
                </div>
            );
        }

        if (status === 'waiting_checking') {
            return (
                <div className="flex h-full flex-col space-y-4">
                    {warningBawaPulang}
                    <UIAlert className="border-border bg-muted/40 py-2.5">
                        <AlertDescription className="text-xs leading-relaxed text-muted-foreground">
                            Lakukan pengecekan awal pada perangkat, masukkan estimasi biaya, lalu kirim penawaran ke pelanggan via WhatsApp.
                        </AlertDescription>
                    </UIAlert>

                    {renderFastTrackPrompt()}

                    <div className="space-y-1.5">
                        <Label className="text-xs font-medium text-foreground">
                            Estimasi Biaya Pengecekan (Rp)
                        </Label>
                        <div className="relative">
                            <span className="absolute top-2.5 left-3 font-mono text-xs font-semibold text-muted-foreground">
                                Rp
                            </span>
                            <Input
                                type="text"
                                placeholder="0"
                                className="h-9 bg-background pl-9 font-mono text-sm"
                                value={data.estimated_cost ? formatRupiah(data.estimated_cost) : ''}
                                onChange={(e) => {
                                    const clean = e.target.value.replace(/\D/g, '');
                                    setData('estimated_cost', clean);
                                }}
                            />
                        </div>
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col space-y-1.5">
                        <Label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            Catatan Hasil Pengecekan
                        </Label>
                        <Textarea
                            className="custom-scrollbar min-h-[90px] flex-1 resize-none bg-background text-sm"
                            placeholder="Misal: IC Power short, keyboard konslet, atau perlu ganti LCD..."
                            value={data.technician_notes}
                            onChange={(e) => setData('technician_notes', e.target.value)}
                        />
                    </div>
                </div>
            );
        }

        if (status === 'waiting_approval' || status === 'approved') {
            return (
                <div className="flex h-full flex-col space-y-4">
                    {warningBawaPulang}
                    <UIAlert
                        className={
                            status === 'approved'
                                ? 'border-emerald-200 bg-emerald-50/70 py-2.5 dark:border-emerald-900 dark:bg-emerald-950/30'
                                : 'border-amber-200 bg-amber-50/70 py-2.5 dark:border-amber-900 dark:bg-amber-950/30'
                        }
                    >
                        <AlertDescription
                            className={
                                status === 'approved'
                                    ? 'text-xs font-medium text-emerald-800 dark:text-emerald-300'
                                    : 'text-xs font-medium text-amber-800 dark:text-amber-300'
                            }
                        >
                            {status === 'approved'
                                ? 'Pelanggan telah menyetujui estimasi biaya. Anda bisa klik Mulai Kerjakan atau Langsung Selesai jika unit sudah beres.'
                                : 'Menunggu persetujuan pelanggan. Jika pelanggan sudah setuju secara lisan/WA, Anda dapat langsung mulai pengerjaan.'}
                        </AlertDescription>
                    </UIAlert>

                    {renderFastTrackPrompt()}

                    <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                        <div className="space-y-1.5">
                            <Label className="text-xs font-medium text-muted-foreground">
                                Estimasi Kesepakatan
                            </Label>
                            <Input
                                disabled
                                className="h-9 bg-muted font-mono text-sm font-semibold text-foreground"
                                value={`Rp ${formatRupiah(data.estimated_cost)}`}
                            />
                        </div>

                        {technicians.length > 0 && (
                            <div className="space-y-1.5">
                                <Label className="text-xs font-medium text-muted-foreground">
                                    Teknisi Penanggung Jawab
                                </Label>
                                <Select
                                    value={data.technician_id}
                                    onValueChange={(val) => setData('technician_id', val)}
                                >
                                    <SelectTrigger className="h-9 bg-background text-sm">
                                        <SelectValue placeholder="Pilih teknisi..." />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="unassigned">Belum dipilih</SelectItem>
                                        {technicians.map((tech) => (
                                            <SelectItem key={tech.id} value={String(tech.id)}>
                                                {tech.name}
                                            </SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>
                        )}
                    </div>

                    <div className="flex min-h-0 flex-1 flex-col space-y-1.5">
                        <Label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            Catatan Teknisi
                        </Label>
                        <Textarea
                            className="custom-scrollbar min-h-[84px] flex-1 resize-none bg-background text-sm"
                            placeholder="Catatan pengerjaan atau hasil konfirmasi pelanggan..."
                            value={data.technician_notes}
                            onChange={(e) => setData('technician_notes', e.target.value)}
                        />
                    </div>
                </div>
            );
        }

        if (status === 'in_progress') {
            return (
                <div className="space-y-4">
                    {warningBawaPulang}
                    {renderCompletionWorkForm(false)}
                </div>
            );
        }

        if (status === 'completed') {
            const dp = Number(data.down_payment || 0);
            const finalCost = Number(data.final_cost || data.estimated_cost || 0);
            const remaining = finalCost - dp;

            return (
                <div className="flex h-full flex-col space-y-4">
                    {warningBawaPulang}

                    {/* Kartu Kalkulasi Kasir Semantik (Selaras Light & Dark Mode) */}
                    <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
                        {/* Biaya Akhir */}
                        <div className="flex items-center justify-between border-b pb-3">
                            <div>
                                <span className="flex items-center gap-1.5 text-xs font-semibold text-foreground">
                                    <CheckCircle2 className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    Biaya Akhir Perbaikan
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    Total biaya jasa &amp; sparepart
                                </span>
                            </div>
                            <span className="font-mono text-base font-bold text-foreground">
                                Rp {formatRupiah(finalCost)}
                            </span>
                        </div>

                        {/* Uang Muka (DP) */}
                        <div className="flex items-center justify-between border-b pb-3">
                            <div>
                                <span className="block text-xs font-semibold text-foreground">
                                    Uang Muka (DP) Awal
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {dp > 0 ? 'Sudah tercatat di kas masuk awal' : 'Tanpa DP di awal'}
                                </span>
                            </div>
                            <div className="flex items-center gap-2">
                                {!isEditingDp ? (
                                    <>
                                        <span className="font-mono text-sm font-semibold text-foreground">
                                            Rp {formatRupiah(dp)}
                                        </span>
                                        <button
                                            type="button"
                                            onClick={() => setIsEditingDp(true)}
                                            className="text-xs font-medium text-primary underline hover:opacity-80"
                                        >
                                            Koreksi
                                        </button>
                                    </>
                                ) : (
                                    <div className="flex items-center gap-1.5">
                                        <div className="relative w-32">
                                            <span className="absolute top-2 left-2.5 font-mono text-xs text-muted-foreground">
                                                Rp
                                            </span>
                                            <Input
                                                type="text"
                                                className="h-8 bg-background pl-8 text-right font-mono text-xs font-semibold"
                                                value={
                                                    data.down_payment
                                                        ? formatRupiah(Number(data.down_payment))
                                                        : ''
                                                }
                                                onChange={(e) =>
                                                    setData(
                                                        'down_payment',
                                                        e.target.value.replace(/\D/g, ''),
                                                    )
                                                }
                                                placeholder="0"
                                            />
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="secondary"
                                            className="h-8 px-2.5 text-xs"
                                            onClick={() => setIsEditingDp(false)}
                                        >
                                            OK
                                        </Button>
                                    </div>
                                )}
                            </div>
                        </div>

                        {/* Status Pelunasan */}
                        {remaining > 0 ? (
                            <div className="space-y-2 rounded-xl border border-emerald-200 bg-emerald-50/70 p-3.5 dark:border-emerald-900 dark:bg-emerald-950/30">
                                <div className="flex items-center justify-between gap-2">
                                    <div className="flex items-center gap-2.5">
                                        <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-900/50 dark:text-emerald-400">
                                            <HandCoins className="h-4 w-4" />
                                        </div>
                                        <div>
                                            <span className="block text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                                                Sisa Tagihan Pelunasan
                                            </span>
                                            <span className="text-xs text-emerald-700/80 dark:text-emerald-400/80">
                                                {dp > 0
                                                    ? `Biaya Rp ${formatRupiah(finalCost)} − DP Rp ${formatRupiah(dp)}`
                                                    : 'Dibayar lunas saat pengambilan unit'}
                                            </span>
                                        </div>
                                    </div>
                                    <span className="font-mono text-xl font-bold text-emerald-700 dark:text-emerald-300">
                                        Rp {formatRupiah(remaining)}
                                    </span>
                                </div>
                            </div>
                        ) : remaining === 0 ? (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-blue-200 bg-blue-50/70 p-3.5 dark:border-blue-900 dark:bg-blue-950/30">
                                <div className="flex items-center gap-2.5">
                                    <CheckCircle2 className="h-5 w-5 shrink-0 text-blue-600 dark:text-blue-400" />
                                    <div>
                                        <span className="block text-xs font-semibold text-blue-800 dark:text-blue-300">
                                            Status Pembayaran: Sudah Lunas
                                        </span>
                                        <span className="text-xs text-blue-700/80 dark:text-blue-400/80">
                                            Kasir tidak perlu menagih pembayaran tambahan.
                                        </span>
                                    </div>
                                </div>
                                <span className="font-mono text-base font-bold text-blue-700 dark:text-blue-300">
                                    Rp 0
                                </span>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between gap-2 rounded-xl border border-rose-200 bg-rose-50/70 p-3.5 dark:border-rose-900 dark:bg-rose-950/30">
                                <div className="flex items-center gap-2.5">
                                    <ArrowUpRight className="h-5 w-5 shrink-0 text-rose-600 dark:text-rose-400" />
                                    <div>
                                        <span className="block text-xs font-semibold text-rose-800 dark:text-rose-300">
                                            Kelebihan Bayar DP (Uang Kembali)
                                        </span>
                                        <span className="text-xs text-rose-700/80 dark:text-rose-400/80">
                                            Kembalikan selisih uang ke pelanggan
                                        </span>
                                    </div>
                                </div>
                                <span className="font-mono text-lg font-bold text-rose-700 dark:text-rose-300">
                                    Rp {formatRupiah(Math.abs(remaining))}
                                </span>
                            </div>
                        )}

                        {/* Metode Pembayaran Pelunasan atau Pengembalian Kelebihan DP */}
                        {remaining !== 0 && (
                            <div className="space-y-2 pt-1">
                                <Label className="text-xs font-medium text-muted-foreground">
                                    {remaining > 0
                                        ? 'Metode Pembayaran Pelunasan'
                                        : 'Metode Pengembalian Kelebihan DP (Refund)'}
                                </Label>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { id: 'cash', label: 'Tunai', icon: Banknote },
                                        { id: 'transfer', label: 'Transfer', icon: CreditCard },
                                        { id: 'qris', label: 'QRIS', icon: QrCode },
                                    ].map((method) => {
                                        const Icon = method.icon;
                                        const isSelected = data.payment_method === method.id;
                                        return (
                                            <button
                                                key={method.id}
                                                type="button"
                                                onClick={() => setData('payment_method', method.id)}
                                                className={cn(
                                                    'flex items-center justify-center gap-1.5 rounded-lg border px-3 py-2 text-xs font-medium transition-colors',
                                                    isSelected
                                                        ? 'border-primary bg-primary/10 text-primary'
                                                        : 'border-input bg-background text-muted-foreground hover:bg-muted',
                                                )}
                                            >
                                                <Icon className="h-4 w-4" />
                                                {method.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    {/* Masa Garansi */}
                    {!isWarranty ? (
                        <div className="space-y-2 rounded-xl border border-emerald-200/80 bg-emerald-50/40 p-3.5 dark:border-emerald-900/60 dark:bg-emerald-950/20">
                            <Label className="flex items-center gap-1.5 text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                                <ShieldCheck className="h-4 w-4" />
                                Masa Berlaku Garansi (Hari)
                            </Label>
                            <div className="flex flex-wrap items-center gap-2">
                                <Input
                                    type="number"
                                    min="0"
                                    max="365"
                                    className="h-9 w-20 bg-background text-center font-mono text-sm font-semibold"
                                    value={data.warranty_days}
                                    onChange={(e) => setData('warranty_days', e.target.value)}
                                />
                                <div className="flex flex-wrap gap-1.5">
                                    {['0', '7', '14', '30', '90'].map((days) => (
                                        <Button
                                            key={days}
                                            type="button"
                                            size="sm"
                                            variant={data.warranty_days === days ? 'default' : 'outline'}
                                            className="h-8 px-2.5 text-xs"
                                            onClick={() => setData('warranty_days', days)}
                                        >
                                            {days === '0'
                                                ? 'Tanpa'
                                                : days === '30'
                                                  ? '1 Bln'
                                                  : days === '90'
                                                    ? '3 Bln'
                                                    : `${days} Hr`}
                                        </Button>
                                    ))}
                                </div>
                            </div>
                        </div>
                    ) : (
                        <UIAlert className="border-blue-200 bg-blue-50/60 py-2.5 dark:border-blue-900 dark:bg-blue-950/30">
                            <AlertDescription className="flex items-center gap-2 text-xs font-medium text-blue-800 dark:text-blue-300">
                                <ShieldCheck className="h-4 w-4 shrink-0" />
                                Unit Klaim Garansi — tidak menerbitkan kartu garansi baru.
                            </AlertDescription>
                        </UIAlert>
                    )}

                    {/* Histori Teknisi */}
                    <div className="space-y-1.5">
                        <Label className="flex items-center gap-1.5 text-xs font-medium text-muted-foreground">
                            <FileText className="h-3.5 w-3.5" />
                            Catatan Tindakan Teknisi
                        </Label>
                        <Textarea
                            disabled
                            className="custom-scrollbar min-h-[64px] resize-none bg-muted text-sm text-muted-foreground"
                            value={data.technician_notes || '-'}
                        />
                    </div>
                </div>
            );
        }

        if (status === 'cancelled') {
            const dp = Number(data.down_payment || 0);
            const checkingFee = Number(data.final_cost || 0);
            const refund = Number(data.refund_amount || 0);
            const extraPayFromCustomer = Math.max(0, checkingFee - dp);
            const attachedParts = service.spare_parts ?? [];
            const warrantyRefundInfo = service.warranty_refund_info;
            const warrantyMaxRefund = Number(warrantyRefundInfo?.max_refundable || 0);
            const showWarrantyRefundBox = isWarranty && warrantyMaxRefund > 0;

            return (
                <div className="flex h-full flex-col space-y-4">
                    {warningBawaPulang}

                    <UIAlert className="border-rose-200 bg-rose-50/70 py-2.5 dark:border-rose-900 dark:bg-rose-950/30">
                        <AlertDescription className="flex items-center gap-2 text-xs font-medium text-rose-800 dark:text-rose-300">
                            <XCircle className="h-4 w-4 shrink-0" />
                            <span>
                                <strong>Unit Batal (Masih di Toko):</strong> Arus kas (Biaya Cek / Refund DP) baru dicatat ke Buku Kas saat tombol <strong>Kembalikan</strong> ditekan.
                            </span>
                        </AlertDescription>
                    </UIAlert>

                    {/* SOP 4.2: Proteksi Fisik Sparepart Terpasang Sebelum Unit Batal Dikembalikan */}
                    {attachedParts.length > 0 && (
                        <div className="space-y-2.5 rounded-xl border border-amber-300 bg-amber-50/80 p-3.5 dark:border-amber-800 dark:bg-amber-950/30">
                            <div className="text-xs font-semibold text-amber-900 dark:text-amber-300">
                                Perhatian: Masih ada {attachedParts.length} sparepart terpasang di unit ini!
                            </div>
                            <p className="text-xs text-amber-800/90 dark:text-amber-400/90">
                                Cabut sparepart dari unit fisik lalu klik ikon hapus di bawah agar stok kembali ke gudang sebelum menyerahkan unit ke pelanggan.
                            </p>
                            <div className="space-y-1.5">
                                {attachedParts.map((sp: any) => (
                                    <div
                                        key={sp.pivot_id ?? sp.id}
                                        className="flex items-center justify-between rounded-lg border bg-background px-3 py-2 text-xs"
                                    >
                                        <div className="flex items-center gap-2">
                                            <Badge variant="secondary" className="font-mono text-xs">
                                                {sp.quantity}x
                                            </Badge>
                                            <span className="font-medium text-foreground">{sp.name}</span>
                                        </div>
                                        <Button
                                            type="button"
                                            size="sm"
                                            variant="ghost"
                                            onClick={() => handleRemoveSparepart(sp.pivot_id)}
                                            className="h-7 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
                                        >
                                            <Trash2 className="mr-1 h-3.5 w-3.5" />
                                            Copot
                                        </Button>
                                    </div>
                                ))}
                            </div>
                        </div>
                    )}

                    <div className="space-y-3 rounded-xl border bg-muted/40 p-4">
                        <div className="flex items-center justify-between border-b pb-2.5">
                            <div>
                                <span className="block text-xs font-semibold text-foreground">
                                    Uang Muka (DP) Awal
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {dp > 0 ? 'DP tercatat di kas toko' : 'Tanpa DP awal'}
                                </span>
                            </div>
                            <span className="font-mono text-sm font-bold text-emerald-600 dark:text-emerald-400">
                                Rp {formatRupiah(dp)}
                            </span>
                        </div>

                        <div className="flex items-center justify-between gap-3 border-b pb-2.5">
                            <div>
                                <span className="block text-xs font-semibold text-foreground">
                                    Biaya Pengecekan
                                </span>
                                <span className="text-xs text-muted-foreground">
                                    {checkingFee === 0 ? 'Bebas biaya cek' : 'Dikenakan biaya pemeriksaan'}
                                </span>
                            </div>
                            <div className="relative w-36">
                                <span className="absolute top-2.5 left-3 font-mono text-xs text-muted-foreground">
                                    Rp
                                </span>
                                <Input
                                    type="text"
                                    className="h-9 bg-background pl-9 text-right font-mono text-sm font-semibold"
                                    placeholder="0"
                                    value={data.final_cost ? formatRupiah(data.final_cost) : ''}
                                    onChange={(e) =>
                                        setData('final_cost', e.target.value.replace(/\D/g, ''))
                                    }
                                />
                            </div>
                        </div>

                        {/* Skenario B: Refund Full/Parsial pada Tiket KLAIM GARANSI yang Dibatalkan */}
                        {showWarrantyRefundBox && (
                            <div className="space-y-2.5 rounded-lg border border-amber-200 bg-amber-50/70 p-3 dark:border-amber-900 dark:bg-amber-950/30">
                                <div className="flex items-center justify-between gap-2 text-xs">
                                    <span className="font-semibold text-amber-900 dark:text-amber-300">
                                        Refund Garansi ({warrantyRefundInfo?.warranty_code})
                                    </span>
                                    <span className="font-mono font-semibold text-foreground">
                                        Nota Asal: Rp {formatRupiah(warrantyMaxRefund)}
                                    </span>
                                </div>
                                <div className="grid grid-cols-2 gap-1.5">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={refund === 0 ? 'default' : 'outline'}
                                        className="h-8 text-xs"
                                        onClick={() =>
                                            setData((prev) => ({
                                                ...prev,
                                                final_cost: '0',
                                                refund_amount: '0',
                                            }))
                                        }
                                    >
                                        Tanpa Refund (Rp 0)
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={
                                            refund === Math.round(warrantyMaxRefund)
                                                ? 'default'
                                                : 'outline'
                                        }
                                        className="h-8 text-xs"
                                        onClick={() =>
                                            setData((prev) => ({
                                                ...prev,
                                                final_cost: '0',
                                                refund_amount: String(Math.round(warrantyMaxRefund)),
                                            }))
                                        }
                                    >
                                        Refund Full (Rp {formatRupiah(warrantyMaxRefund)})
                                    </Button>
                                </div>
                                <div className="flex items-center justify-between gap-3 pt-1">
                                    <div>
                                        <span className="block text-xs font-semibold text-rose-600 dark:text-rose-400">
                                            Nominal Refund Garansi
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            Maks Rp {formatRupiah(warrantyMaxRefund)} (otomatis VOID garansi)
                                        </span>
                                    </div>
                                    <div className="relative w-36">
                                        <span className="absolute top-2.5 left-3 font-mono text-xs text-rose-500">
                                            Rp
                                        </span>
                                        <Input
                                            type="text"
                                            className="h-9 bg-background pl-9 text-right font-mono text-sm font-semibold text-rose-600 dark:text-rose-400"
                                            placeholder="0"
                                            value={
                                                data.refund_amount
                                                    ? formatRupiah(data.refund_amount)
                                                    : ''
                                            }
                                            onChange={(e) =>
                                                setData(
                                                    'refund_amount',
                                                    e.target.value.replace(/\D/g, ''),
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {dp > 0 && (
                            <div className="space-y-2">
                                <Label className="text-xs font-medium text-muted-foreground">
                                    Pilihan Cepat Penyelesaian DP
                                </Label>
                                <div className="grid grid-cols-3 gap-1.5">
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={
                                            refund === dp && checkingFee === 0 ? 'default' : 'outline'
                                        }
                                        className="h-8 text-xs"
                                        onClick={() =>
                                            setData((prev) => ({
                                                ...prev,
                                                final_cost: '0',
                                                refund_amount: dp.toString(),
                                            }))
                                        }
                                    >
                                        Refund 100%
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={refund > 0 && refund < dp ? 'default' : 'outline'}
                                        className="h-8 text-xs"
                                        onClick={() => {
                                            const fee =
                                                checkingFee > 0 ? checkingFee : Math.round(dp / 2);
                                            const sisa = Math.max(0, dp - fee);
                                            setData((prev) => ({
                                                ...prev,
                                                final_cost: fee.toString(),
                                                refund_amount: sisa.toString(),
                                            }));
                                        }}
                                    >
                                        Potong Cek
                                    </Button>
                                    <Button
                                        type="button"
                                        size="sm"
                                        variant={refund === 0 ? 'default' : 'outline'}
                                        className="h-8 text-xs"
                                        onClick={() =>
                                            setData((prev) => ({ ...prev, refund_amount: '0' }))
                                        }
                                    >
                                        DP Hangus
                                    </Button>
                                </div>

                                <div className="flex items-center justify-between gap-3 border-t pt-2.5">
                                    <div>
                                        <span className="block text-xs font-semibold text-rose-600 dark:text-rose-400">
                                            DP Dikembalikan (Refund)
                                        </span>
                                        <span className="text-xs text-muted-foreground">
                                            Maksimal Rp {formatRupiah(dp)}
                                        </span>
                                    </div>
                                    <div className="relative w-36">
                                        <span className="absolute top-2.5 left-3 font-mono text-xs text-rose-500">
                                            Rp
                                        </span>
                                        <Input
                                            type="text"
                                            className="h-9 bg-background pl-9 text-right font-mono text-sm font-semibold text-rose-600 dark:text-rose-400"
                                            placeholder="0"
                                            value={
                                                data.refund_amount
                                                    ? formatRupiah(data.refund_amount)
                                                    : ''
                                            }
                                            onChange={(e) =>
                                                setData(
                                                    'refund_amount',
                                                    e.target.value.replace(/\D/g, ''),
                                                )
                                            }
                                        />
                                    </div>
                                </div>
                            </div>
                        )}

                        {/* Ringkasan Arus Kas Pembatalan */}
                        {refund > 0 ? (
                            <div className="flex items-center justify-between rounded-lg border border-rose-200 bg-rose-50/70 p-3 dark:border-rose-900 dark:bg-rose-950/30">
                                <div className="flex items-center gap-2">
                                    <ArrowUpRight className="h-4 w-4 text-rose-600 dark:text-rose-400" />
                                    <div>
                                        <p className="text-xs font-semibold text-rose-800 dark:text-rose-300">
                                            Kas Keluar (Refund Pelanggan)
                                        </p>
                                        <p className="text-xs text-rose-700/80 dark:text-rose-400/80">
                                            Kembalikan dana ke pelanggan
                                        </p>
                                    </div>
                                </div>
                                <span className="font-mono text-base font-bold text-rose-700 dark:text-rose-300">
                                    Rp {formatRupiah(refund)}
                                </span>
                            </div>
                        ) : extraPayFromCustomer > 0 ? (
                            <div className="flex items-center justify-between rounded-lg border border-emerald-200 bg-emerald-50/70 p-3 dark:border-emerald-900 dark:bg-emerald-950/30">
                                <div className="flex items-center gap-2">
                                    <ArrowDownLeft className="h-4 w-4 text-emerald-600 dark:text-emerald-400" />
                                    <div>
                                        <p className="text-xs font-semibold text-emerald-800 dark:text-emerald-300">
                                            Kas Masuk (Sisa Biaya Cek)
                                        </p>
                                        <p className="text-xs text-emerald-700/80 dark:text-emerald-400/80">
                                            Terima pembayaran dari pelanggan
                                        </p>
                                    </div>
                                </div>
                                <span className="font-mono text-base font-bold text-emerald-700 dark:text-emerald-300">
                                    Rp {formatRupiah(extraPayFromCustomer)}
                                </span>
                            </div>
                        ) : (
                            <div className="flex items-center justify-between rounded-lg border bg-background p-3">
                                <div className="flex items-center gap-2">
                                    <Check className="h-4 w-4 text-muted-foreground" />
                                    <span className="text-xs font-medium text-muted-foreground">
                                        {dp > 0 ? 'DP Hangus — Tidak ada pertukaran kas' : 'Bebas Biaya (Rp 0)'}
                                    </span>
                                </div>
                                <span className="font-mono text-sm font-semibold">Rp 0</span>
                            </div>
                        )}

                        {(refund > 0 || extraPayFromCustomer > 0) && (
                            <div className="space-y-1.5 border-t pt-2.5">
                                <Label className="text-xs font-medium text-muted-foreground">
                                    {refund > 0
                                        ? 'Metode Pengeluaran Refund'
                                        : 'Metode Pembayaran Biaya Cek'}
                                </Label>
                                <div className="grid grid-cols-3 gap-2">
                                    {[
                                        { id: 'cash', label: 'Tunai', icon: Banknote },
                                        { id: 'transfer', label: 'Transfer', icon: CreditCard },
                                        { id: 'qris', label: 'QRIS', icon: QrCode },
                                    ].map((method) => {
                                        const Icon = method.icon;
                                        const isSelected = data.payment_method === method.id;
                                        return (
                                            <button
                                                key={method.id}
                                                type="button"
                                                onClick={() => setData('payment_method', method.id)}
                                                className={cn(
                                                    'flex items-center justify-center gap-1.5 rounded-lg border px-2.5 py-2 text-xs font-medium transition-colors',
                                                    isSelected
                                                        ? 'border-primary bg-primary/10 text-primary'
                                                        : 'border-input bg-background text-muted-foreground hover:bg-muted',
                                                )}
                                            >
                                                <Icon className="h-3.5 w-3.5" />
                                                {method.label}
                                            </button>
                                        );
                                    })}
                                </div>
                            </div>
                        )}
                    </div>

                    <div className="space-y-1.5">
                        <Label className="flex items-center gap-1.5 text-xs font-medium text-foreground">
                            <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                            Alasan Pembatalan / Catatan Pengembalian
                        </Label>
                        <Textarea
                            placeholder="Alasan batal: Biaya tidak cocok, sparepart kosong, unit tidak dapat diperbaiki..."
                            className="custom-scrollbar min-h-[70px] resize-none bg-background text-sm"
                            value={data.technician_notes}
                            onChange={(e) => setData('technician_notes', e.target.value)}
                        />
                    </div>
                </div>
            );
        }

        if (status === 'taken' || status === 'returned') {
            const dp = Number(data.down_payment || 0);
            const checkingFee = Number(data.final_cost || 0);
            const refund = Number(service.refund_amount || data.refund_amount || 0);
            const isReturned = status === 'returned';

            return (
                <div className="flex flex-col items-center justify-center space-y-4">
                    <div className="flex w-full flex-col items-center justify-center space-y-3 rounded-xl border bg-muted/40 p-6 text-center">
                        <div
                            className={cn(
                                'flex h-12 w-12 items-center justify-center rounded-full bg-background shadow-xs',
                                isReturned
                                    ? 'text-amber-600 dark:text-amber-400'
                                    : 'text-emerald-600 dark:text-emerald-400',
                            )}
                        >
                            {isReturned ? (
                                <XCircle className="h-6 w-6" />
                            ) : (
                                <HandCoins className="h-6 w-6" />
                            )}
                        </div>
                        <h4 className="text-sm font-bold tracking-wide text-foreground uppercase">
                            {service.status_label}
                        </h4>
                        <p className="text-xs text-muted-foreground">
                            {isReturned
                                ? 'Unit fisik telah diserahkan kembali ke pelanggan sebagai servis batal.'
                                : 'Unit fisik telah diambil oleh pelanggan dan masa garansi aktif.'}
                        </p>

                        {isReturned ? (
                            <div className="w-full max-w-xs space-y-1.5 rounded-lg border bg-background p-3.5 text-left text-xs">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">DP Terbayar</span>
                                    <span className="font-mono font-medium">Rp {formatRupiah(dp)}</span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Biaya Pengecekan</span>
                                    <span className="font-mono font-medium">
                                        Rp {formatRupiah(checkingFee)}
                                    </span>
                                </div>
                                <div className="flex justify-between border-t pt-1.5 font-semibold text-rose-600 dark:text-rose-400">
                                    <span>Refund DP</span>
                                    <span className="font-mono">Rp {formatRupiah(refund)}</span>
                                </div>
                            </div>
                        ) : (
                            <div className="w-full max-w-xs space-y-1.5 rounded-lg border bg-background p-3.5 text-left text-xs">
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Total Biaya Servis</span>
                                    <span className="font-mono font-semibold text-foreground">
                                        Rp {formatRupiah(Number(data.final_cost || service.final_cost || 0))}
                                    </span>
                                </div>
                                <div className="flex justify-between">
                                    <span className="text-muted-foreground">Uang Muka (DP)</span>
                                    <span className="font-mono font-medium text-blue-600 dark:text-blue-400">
                                        Rp {formatRupiah(dp)}
                                    </span>
                                </div>
                                {dp > Number(data.final_cost || service.final_cost || 0) ? (
                                    <div className="flex justify-between border-t pt-1.5 font-semibold text-rose-600 dark:text-rose-400">
                                        <span>Kelebihan DP Di-Refund</span>
                                        <span className="font-mono">
                                            Rp{' '}
                                            {formatRupiah(
                                                dp - Number(data.final_cost || service.final_cost || 0),
                                            )}
                                        </span>
                                    </div>
                                ) : (
                                    <div className="flex justify-between border-t pt-1.5 font-semibold text-emerald-600 dark:text-emerald-400">
                                        <span>Pelunasan Terbayar (Lunas)</span>
                                        <span className="font-mono">
                                            Rp{' '}
                                            {formatRupiah(
                                                Math.max(
                                                    0,
                                                    Number(data.final_cost || service.final_cost || 0) - dp,
                                                ),
                                            )}
                                        </span>
                                    </div>
                                )}
                            </div>
                        )}
                    </div>
                </div>
            );
        }

        return null;
    };

    const renderFormActions = () => {
        const status = service.status;

        // Fast-Track Selesai: hanya 2 aksi -> tampilkan langsung 2 tombol tanpa More Options (⋯)
        // Tombol utama = Simpan/Selesai biasa, Kirim WA = tombol sekunder
        if (isFastTrackComplete && FAST_TRACK_ELIGIBLE_STATUSES.includes(status)) {
            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        onClick={() => setIsFastTrackComplete(false)}
                        disabled={processing}
                    >
                        <ArrowLeft className="mr-1.5 h-4 w-4" />
                        Kembali
                    </Button>
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            onClick={() => processAction('completed', true)}
                            disabled={processing}
                        >
                            <Send className="mr-1.5 h-4 w-4" />
                            Selesai &amp; WA
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => processAction('completed', false)}
                            disabled={processing}
                        >
                            <CheckCircle className="mr-1.5 h-4 w-4" />
                            Selesai
                        </Button>
                    </div>
                </div>
            );
        }

        // Menunggu Dicek: 5 aksi (>= 3 -> Rule of 2 + ⋯)
        // Primary = Simpan & Lanjut Konfirmasi (biasa), Secondary = Kirim Penawaran WA
        if (status === 'waiting_checking') {
            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Tutup
                    </Button>
                    <div className="flex items-center gap-2">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="px-2"
                                    disabled={processing}
                                    title="Opsi lainnya"
                                >
                                    <MoreVertical className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-60">
                                <DropdownMenuItem onClick={() => processAction(status, false)}>
                                    <Save className="mr-2 h-4 w-4 text-muted-foreground" />
                                    Simpan Draf
                                </DropdownMenuItem>
                                <DropdownMenuItem onClick={() => processAction('in_progress', false)}>
                                    <Play className="mr-2 h-4 w-4 text-blue-600" />
                                    Langsung Mulai Kerjakan
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => {
                                        if (!data.final_cost && data.estimated_cost) {
                                            setData('final_cost', data.estimated_cost);
                                        }
                                        setIsFastTrackComplete(true);
                                    }}
                                >
                                    <Zap className="mr-2 h-4 w-4 text-emerald-600" />
                                    Langsung Selesai (Fast-Track)
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                    onClick={() =>
                                        setAlertConfig({
                                            open: true,
                                            action: 'cancelled',
                                            isWa: false,
                                            title: 'Batalkan Servis',
                                            desc: 'Yakin membatalkan servis ini? Status nota akan ditandai batal.',
                                        })
                                    }
                                >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Batalkan Servis
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            onClick={() => processAction('waiting_approval', true)}
                            disabled={processing}
                        >
                            <Send className="mr-1.5 h-4 w-4" />
                            Kirim WA
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => processAction('waiting_approval', false)}
                            disabled={processing}
                        >
                            <CheckCircle className="mr-1.5 h-4 w-4" />
                            Lanjut Konfirmasi
                        </Button>
                    </div>
                </div>
            );
        }

        // Menunggu Konfirmasi: 5 aksi (>= 3 -> Rule of 2 + ⋯)
        if (status === 'waiting_approval') {
            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Tutup
                    </Button>
                    <div className="flex items-center gap-2">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="px-2"
                                    disabled={processing}
                                    title="Opsi lainnya"
                                >
                                    <MoreVertical className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-60">
                                <DropdownMenuItem onClick={() => processAction(status, false)}>
                                    <Save className="mr-2 h-4 w-4 text-muted-foreground" />
                                    Simpan Draf
                                </DropdownMenuItem>
                                <DropdownMenuItem
                                    onClick={() => {
                                        if (!data.final_cost && data.estimated_cost) {
                                            setData('final_cost', data.estimated_cost);
                                        }
                                        setIsFastTrackComplete(true);
                                    }}
                                >
                                    <Zap className="mr-2 h-4 w-4 text-emerald-600" />
                                    Langsung Selesai (Fast-Track)
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                    onClick={() =>
                                        setAlertConfig({
                                            open: true,
                                            action: 'cancelled',
                                            isWa: false,
                                            title: 'Batalkan Servis',
                                            desc: 'Yakin membatalkan servis ini?',
                                        })
                                    }
                                >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Batalkan Servis
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => processAction('approved', false)}
                            disabled={processing}
                        >
                            Disetujui Saja
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => processAction('in_progress', false)}
                            disabled={processing}
                        >
                            <Play className="mr-1.5 h-4 w-4 fill-current" />
                            Mulai Kerjakan
                        </Button>
                    </div>
                </div>
            );
        }

        // Disetujui: 3 aksi (>= 3 -> Rule of 2 + ⋯)
        if (status === 'approved') {
            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Tutup
                    </Button>
                    <div className="flex items-center gap-2">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="px-2"
                                    disabled={processing}
                                    title="Opsi lainnya"
                                >
                                    <MoreVertical className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => processAction(status, false)}>
                                    <Save className="mr-2 h-4 w-4 text-muted-foreground" />
                                    Simpan Draf
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                    onClick={() =>
                                        setAlertConfig({
                                            open: true,
                                            action: 'cancelled',
                                            isWa: false,
                                            title: 'Batalkan Servis',
                                            desc: 'Yakin membatalkan servis ini?',
                                        })
                                    }
                                >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Batalkan Servis
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => {
                                if (!data.final_cost && data.estimated_cost) {
                                    setData('final_cost', data.estimated_cost);
                                }
                                setIsFastTrackComplete(true);
                            }}
                            disabled={processing}
                        >
                            <Zap className="mr-1.5 h-4 w-4 text-emerald-600" />
                            Langsung Selesai
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => processAction('in_progress', false)}
                            disabled={processing}
                        >
                            <Play className="mr-1.5 h-4 w-4 fill-current" />
                            Mulai Kerjakan
                        </Button>
                    </div>
                </div>
            );
        }

        // Sedang Diperbaiki: 4 aksi (>= 3 -> Rule of 2 + ⋯)
        // Primary = Selesai (biasa), Secondary = Selesai & WA
        if (status === 'in_progress') {
            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Tutup
                    </Button>
                    <div className="flex items-center gap-2">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="px-2"
                                    disabled={processing}
                                    title="Opsi lainnya"
                                >
                                    <MoreVertical className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => processAction('in_progress', false)}>
                                    <Save className="mr-2 h-4 w-4 text-muted-foreground" />
                                    Simpan Progres
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="text-destructive focus:bg-destructive/10 focus:text-destructive"
                                    onClick={() =>
                                        setAlertConfig({
                                            open: true,
                                            action: 'cancelled',
                                            isWa: false,
                                            title: 'Batalkan Servis',
                                            desc: 'Yakin membatalkan servis ini?',
                                        })
                                    }
                                >
                                    <XCircle className="mr-2 h-4 w-4" />
                                    Batalkan Servis
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            onClick={() => processAction('completed', true)}
                            disabled={processing}
                        >
                            <Send className="mr-1.5 h-4 w-4" />
                            Selesai &amp; WA
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => processAction('completed', false)}
                            disabled={processing}
                        >
                            <CheckCircle className="mr-1.5 h-4 w-4" />
                            Selesai
                        </Button>
                    </div>
                </div>
            );
        }

        // Selesai (Siap Diambil): 4 aksi (>= 3 -> Rule of 2 + ⋯)
        // Primary = Serahkan (Lunas) biasa, Secondary = Serahkan & WA
        if (status === 'completed') {
            const openHandoverAlert = (sendWa: boolean) => {
                const finalNum = Number(data.final_cost || service.final_cost || 0);
                const dpNum = Number(data.down_payment || 0);
                const diff = finalNum - dpNum;
                const waSuffix = sendWa
                    ? ' dan kartu garansi + struk PDF dikirim ke WA pelanggan.'
                    : ' (tanpa mengirim WA).';
                setAlertConfig({
                    open: true,
                    action: 'taken',
                    isWa: sendWa,
                    title: sendWa ? 'Serahkan Unit & Kirim WA (Lunas)' : 'Serahkan Unit (Lunas)',
                    desc:
                        diff > 0
                            ? `Nota akan ditutup permanen, pelunasan sebesar Rp ${formatRupiah(diff)} otomatis dicatat di Buku Kas${waSuffix}`
                            : diff < 0
                              ? `Nota akan ditutup permanen dan kelebihan bayar DP sebesar Rp ${formatRupiah(Math.abs(diff))} dicatat sebagai Kas Keluar (Refund)${waSuffix}`
                              : `Nota akan ditutup permanen sebagai lunas penuh${waSuffix}`,
                });
            };

            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Tutup
                    </Button>
                    <div className="flex items-center gap-2">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="px-2"
                                    disabled={processing}
                                    title="Opsi lainnya"
                                >
                                    <MoreVertical className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => processAction('completed', false)}>
                                    <Save className="mr-2 h-4 w-4 text-muted-foreground" />
                                    Simpan Perubahan DP
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    onClick={() => processAction('in_progress', false)}
                                >
                                    <RotateCcw className="mr-2 h-4 w-4 text-blue-600" />
                                    Kembalikan ke Dikerjakan
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            onClick={() => openHandoverAlert(true)}
                            disabled={processing}
                        >
                            <Send className="mr-1.5 h-4 w-4" />
                            Serahkan &amp; WA
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() => openHandoverAlert(false)}
                            disabled={processing}
                        >
                            <HandCoins className="mr-1.5 h-4 w-4" />
                            Serahkan (Lunas)
                        </Button>
                    </div>
                </div>
            );
        }

        // Dibatalkan: 4 aksi (>= 3 -> Rule of 2 + ⋯)
        // Primary = Kembalikan Unit (biasa), Secondary = Kembalikan & WA
        if (status === 'cancelled') {
            const hasAttachedParts = (service.spare_parts?.length ?? 0) > 0;

            return (
                <div className="flex w-full items-center justify-between gap-2">
                    <Button
                        type="button"
                        size="sm"
                        variant="ghost"
                        className="text-muted-foreground"
                        onClick={onClose}
                        disabled={processing}
                    >
                        Tutup
                    </Button>
                    <div className="flex items-center gap-2">
                        <DropdownMenu>
                            <DropdownMenuTrigger asChild>
                                <Button
                                    type="button"
                                    size="sm"
                                    variant="outline"
                                    className="px-2"
                                    disabled={processing}
                                    title="Opsi lainnya"
                                >
                                    <MoreVertical className="h-4 w-4 text-muted-foreground" />
                                </Button>
                            </DropdownMenuTrigger>
                            <DropdownMenuContent align="end" className="w-56">
                                <DropdownMenuItem onClick={() => processAction('cancelled', false)}>
                                    <Save className="mr-2 h-4 w-4 text-muted-foreground" />
                                    Simpan Rencana Biaya Cek
                                </DropdownMenuItem>
                                <DropdownMenuSeparator />
                                <DropdownMenuItem
                                    className="text-blue-600 focus:bg-blue-50 focus:text-blue-700"
                                    onClick={() =>
                                        setAlertConfig({
                                            open: true,
                                            action: 'in_progress',
                                            isWa: false,
                                            title: 'Buka Kembali Servisan',
                                            desc: 'Pelanggan setuju lanjut servis? Status akan dikembalikan ke Sedang Diperbaiki.',
                                        })
                                    }
                                >
                                    <Play className="mr-2 h-4 w-4 fill-current" />
                                    Lanjut Servis (Buka Kembali)
                                </DropdownMenuItem>
                            </DropdownMenuContent>
                        </DropdownMenu>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            className="border-emerald-200 text-emerald-700 hover:bg-emerald-50 dark:border-emerald-900 dark:text-emerald-400 dark:hover:bg-emerald-950/40"
                            onClick={() =>
                                setAlertConfig({
                                    open: true,
                                    action: 'returned',
                                    isWa: true,
                                    title: 'Kembalikan Unit & Kirim WA',
                                    desc: 'Nota akan ditutup permanen, arus kas (biaya cek / refund DP) dicatat di Buku Kas, dan notifikasi dikirimkan ke WA pelanggan.',
                                })
                            }
                            disabled={processing || hasAttachedParts}
                            title={
                                hasAttachedParts
                                    ? 'Copot semua sparepart terpasang terlebih dahulu'
                                    : undefined
                            }
                        >
                            <Send className="mr-1.5 h-4 w-4" />
                            Kembalikan &amp; WA
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            onClick={() =>
                                setAlertConfig({
                                    open: true,
                                    action: 'returned',
                                    isWa: false,
                                    title: 'Kembalikan Unit (Batal)',
                                    desc: 'Nota akan ditutup permanen sebagai servis batal & arus kas (jika ada biaya cek/refund) akan dicatat di Buku Kas.',
                                })
                            }
                            disabled={processing || hasAttachedParts}
                            title={
                                hasAttachedParts
                                    ? 'Copot semua sparepart terpasang terlebih dahulu'
                                    : undefined
                            }
                        >
                            <HandCoins className="mr-1.5 h-4 w-4" />
                            Kembalikan Unit
                        </Button>
                    </div>
                </div>
            );
        }

        // Sudah Diambil / Dikembalikan: hanya 2 aksi koreksi (<= 2 -> tampilkan langsung tanpa More Options!)
        if (status === 'taken' || status === 'returned') {
            const isReturned = status === 'returned';

            return (
                <div className="flex w-full flex-wrap items-center justify-between gap-2">
                    <div className="flex items-center gap-2">
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => processAction(isReturned ? 'cancelled' : 'completed', false)}
                            disabled={processing}
                            className="text-xs"
                        >
                            <RotateCcw className="mr-1.5 h-3.5 w-3.5" />
                            {isReturned ? 'Kembali ke Batal' : 'Kembali ke Selesai'}
                        </Button>
                        <Button
                            type="button"
                            size="sm"
                            variant="outline"
                            onClick={() => processAction('in_progress', false)}
                            disabled={processing}
                            className="text-xs"
                        >
                            <Play className="mr-1.5 h-3.5 w-3.5" />
                            Buka Dikerjakan
                        </Button>
                    </div>

                    <Button type="button" size="sm" onClick={onClose}>
                        Tutup
                    </Button>
                </div>
            );
        }

        return null;
    };

    return (
        <>
            <Dialog
                open={isOpen}
                onOpenChange={(open) => {
                    if (!open) {
                        setIsFastTrackComplete(false);
                        onClose();
                    }
                }}
            >
                <DialogContent
                    showCloseButton={false}
                    className="flex max-h-[90vh] flex-col overflow-hidden rounded-xl border-border bg-card p-0 shadow-xl sm:max-w-[540px]"
                >
                    {/* Header Standar */}
                    <div className="flex shrink-0 items-center justify-between gap-3 border-b bg-muted/40 px-5 py-4">
                        <div className="flex min-w-0 items-center gap-3">
                            <div className="flex h-9 w-9 shrink-0 items-center justify-center rounded-lg bg-primary/10 text-primary">
                                <Wrench className="h-4 w-4" />
                            </div>
                            <DialogHeader className="space-y-0.5 text-left sm:text-left">
                                <div className="flex flex-wrap items-center gap-2">
                                    <DialogTitle className="font-mono text-sm font-bold text-foreground">
                                        {service.order_number}
                                    </DialogTitle>
                                    <Badge variant="secondary" className="text-xs font-medium">
                                        {isFastTrackComplete ? 'Fast-Track Selesai' : service.status_label}
                                    </Badge>
                                </div>
                                <DialogDescription className="truncate text-xs">
                                    {service.customer_name} • {service.device_name}
                                </DialogDescription>
                            </DialogHeader>
                        </div>

                        {!['taken', 'returned'].includes(service.status) && (
                            <div className="hidden shrink-0 sm:block">
                                {service.is_unit_left_at_store ? (
                                    <Badge
                                        variant="outline"
                                        className="gap-1 border-blue-200 bg-blue-50 text-xs font-medium text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300"
                                    >
                                        <MapPin className="h-3 w-3" /> Di Toko
                                    </Badge>
                                ) : (
                                    <Badge
                                        variant="outline"
                                        className="gap-1 border-amber-200 bg-amber-50 text-xs font-medium text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300"
                                    >
                                        <Home className="h-3 w-3" /> Dibawa Pulang
                                    </Badge>
                                )}
                            </div>
                        )}
                    </div>

                    {/* Body */}
                    <div className="custom-scrollbar flex-1 overflow-y-auto p-5">
                        <form onSubmit={(e) => e.preventDefault()} className="h-full">
                            {renderFormContent()}
                        </form>
                    </div>

                    {/* Footer */}
                    <div className="flex shrink-0 items-center border-t bg-muted/30 px-5 py-3.5">
                        {renderFormActions()}
                    </div>
                </DialogContent>
            </Dialog>

            <AlertDialog
                open={alertConfig.open}
                onOpenChange={(open) => {
                    setAlertConfig((prev) => ({ ...prev, open }));
                    if (!open && alertConfig.action === 'cancelled') {
                        setCancelCheckingFee('');
                    }
                }}
            >
                <AlertDialogContent className="rounded-xl border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle>{alertConfig.title}</AlertDialogTitle>
                        <AlertDialogDescription className="text-sm">
                            {alertConfig.desc}
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    {alertConfig.action === 'cancelled' && (
                        <div className="space-y-1.5 py-2">
                            <Label className="text-xs font-medium">
                                Biaya Pengecekan (Opsional)
                            </Label>
                            <div className="relative">
                                <span className="absolute top-2.5 left-3 font-mono text-xs text-muted-foreground">
                                    Rp
                                </span>
                                <Input
                                    type="number"
                                    min="0"
                                    className="h-9 pl-9 font-mono text-sm"
                                    placeholder="0 (Kosongkan jika gratis)"
                                    value={cancelCheckingFee}
                                    onChange={(e) => setCancelCheckingFee(e.target.value)}
                                />
                            </div>
                            <p className="text-xs text-muted-foreground">
                                Isi jika toko menerapkan tarif pengecekan untuk servis yang dibatalkan.
                            </p>
                        </div>
                    )}
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={handleConfirmAlert}
                            className={
                                alertConfig.action === 'cancelled'
                                    ? 'bg-destructive text-white hover:bg-destructive/90'
                                    : 'bg-emerald-600 text-white hover:bg-emerald-700'
                            }
                        >
                            Ya, Lanjutkan
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}
