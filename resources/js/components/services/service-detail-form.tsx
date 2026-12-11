import { useForm } from '@inertiajs/react';
import { Calendar, Loader2, Save, UserCheck } from 'lucide-react';

import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import { Textarea } from '@/components/ui/textarea';
import { cn, formatIndonesianPhone } from '@/lib/utils';
import type { ServiceListItem, TechnicianOption } from '@/types/service';

interface ExtendedService extends ServiceListItem {
    customer?: any;
    device?: any;
}

interface ServiceDetailFormProps {
    service: ExtendedService;
    technicians?: TechnicianOption[];
}

const COMMON_EQUIPMENTS = ['Charger', 'Tas', 'Mouse', 'Keyboard', 'Box'];
const DEVICE_TYPES = [
    'Laptop',
    'PC Desktop',
    'Printer',
    'Proyektor',
    'All-in-One PC',
    'Handphone',
    'Lainnya',
];

export function ServiceDetailForm({ service, technicians = [] }: ServiceDetailFormProps) {
    const toLocalDateTimeInput = (isoOrDate?: string | null) => {
        if (!isoOrDate) return '';
        const d = new Date(isoOrDate);
        if (Number.isNaN(d.getTime())) return '';
        const pad = (n: number) => String(n).padStart(2, '0');
        return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
    };

    const { data, setData, put, processing, errors, transform } = useForm({
        name: service.customer?.name || '',
        phone: service.customer?.phone ? formatIndonesianPhone(service.customer.phone) : '',
        device_type: service.device?.device_type || 'Laptop',
        brand: service.device?.brand || '',
        model: service.device?.model || '',
        complaint: service.complaint || '',
        equipments: service.equipments
            ? typeof service.equipments === 'string'
                ? JSON.parse(service.equipments)
                : service.equipments
            : [],
        service_date: toLocalDateTimeInput(service.created_at),
        status: service.status || '',
        technician_id: service.technician_id ? String(service.technician_id) : 'unassigned',
        estimated_cost: service.estimated_cost
            ? Math.round(Number(service.estimated_cost)).toString()
            : '',
        final_cost: service.final_cost ? Math.round(Number(service.final_cost)).toString() : '',
        down_payment: service.down_payment
            ? Math.round(Number(service.down_payment)).toString()
            : '',
        refund_amount: service.refund_amount
            ? Math.round(Number(service.refund_amount)).toString()
            : '',
        payment_method: service.payment_method || 'cash',
        warranty_days: service.warranty_days?.toString() || '0',
        technician_notes: service.technician_notes || '',
        is_unit_left_at_store:
            service.is_unit_left_at_store === undefined
                ? true
                : Boolean(Number(service.is_unit_left_at_store)),
        is_full_update: true,
        send_wa: false,
    });

    const formatRupiah = (angka: string | number | null | undefined) => {
        if (angka === null || angka === undefined || angka === '') return '0';
        return new Intl.NumberFormat('id-ID').format(Number(angka));
    };

    const handleEquipmentToggle = (item: string) => {
        const current = [...data.equipments];
        if (current.includes(item)) {
            setData(
                'equipments',
                current.filter((i: string) => i !== item),
            );
        } else {
            setData('equipments', [...current, item]);
        }
    };

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();

        let finalPhone = data.phone.replace(/\D/g, '');
        if (finalPhone.startsWith('0')) finalPhone = '62' + finalPhone.substring(1);
        else if (finalPhone.startsWith('8') && finalPhone.length >= 1) finalPhone = '62' + finalPhone;

        transform((currentData) => ({
            ...currentData,
            phone: finalPhone,
            technician_id:
                currentData.technician_id && currentData.technician_id !== 'unassigned'
                    ? Number(currentData.technician_id)
                    : null,
            estimated_cost: currentData.estimated_cost ? Number(currentData.estimated_cost) : null,
            final_cost: currentData.final_cost ? Number(currentData.final_cost) : null,
            down_payment: currentData.down_payment ? Number(currentData.down_payment) : null,
            refund_amount: currentData.refund_amount ? Number(currentData.refund_amount) : 0,
            warranty_days: currentData.warranty_days ? Number(currentData.warranty_days) : 0,
        }));

        put(`/services/${service.id}`, {
            preserveScroll: true,
        });
    };

    const isWarrantyClaim = Boolean(service.complaint?.startsWith('KLAIM GARANSI'));

    return (
        <form onSubmit={handleSubmit} className="flex flex-col">
            <div className="p-4 sm:p-6">
                <div className="grid grid-cols-1 gap-6 md:grid-cols-2">
                    {/* --- KOLOM 1: PELANGGAN & PERANGKAT --- */}
                    <div className="space-y-6">
                        <div className="space-y-4">
                            <h3 className="border-b pb-2 text-xs font-semibold tracking-wider text-foreground uppercase">
                                Info Pelanggan &amp; Waktu Masuk
                            </h3>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        Nama Lengkap
                                    </Label>
                                    <Input
                                        className="h-9 bg-background text-sm"
                                        value={data.name}
                                        onChange={(e) => setData('name', e.target.value)}
                                    />
                                    {errors.name && (
                                        <p className="text-xs text-destructive">{errors.name}</p>
                                    )}
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        Nomor WhatsApp
                                    </Label>
                                    <Input
                                        className="h-9 bg-background font-mono text-sm"
                                        value={data.phone}
                                        onChange={(e) =>
                                            setData('phone', formatIndonesianPhone(e.target.value))
                                        }
                                    />
                                    {errors.phone && (
                                        <p className="text-xs text-destructive">{errors.phone}</p>
                                    )}
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                    <Calendar className="h-3.5 w-3.5" />
                                    Tanggal &amp; Jam Masuk Servis (Backdate)
                                </Label>
                                <Input
                                    type="datetime-local"
                                    className="h-9 bg-background font-mono text-sm"
                                    value={data.service_date}
                                    onChange={(e) => setData('service_date', e.target.value)}
                                />
                                <p className="text-xs text-muted-foreground">
                                    Koreksi tanggal masuk jika sebelumnya telat/salah input (transaksi DP ikut disinkronkan).
                                </p>
                                {errors.service_date && (
                                    <p className="text-xs text-destructive">{errors.service_date}</p>
                                )}
                            </div>
                        </div>

                        <div className="space-y-4">
                            <h3 className="border-b pb-2 text-xs font-semibold tracking-wider text-foreground uppercase">
                                Detail Perangkat
                            </h3>
                            <div className="grid grid-cols-1 gap-3 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Kategori</Label>
                                    <Select
                                        value={data.device_type}
                                        onValueChange={(val) => setData('device_type', val)}
                                    >
                                        <SelectTrigger className="h-9 bg-background text-sm">
                                            <SelectValue placeholder="Pilih kategori..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            {DEVICE_TYPES.map((type) => (
                                                <SelectItem key={type} value={type}>
                                                    {type}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">Merek</Label>
                                    <Input
                                        className="h-9 bg-background text-sm"
                                        value={data.brand}
                                        onChange={(e) => setData('brand', e.target.value)}
                                    />
                                </div>
                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-xs text-muted-foreground">
                                        Tipe / Model
                                    </Label>
                                    <Input
                                        className="h-9 bg-background text-sm"
                                        value={data.model}
                                        onChange={(e) => setData('model', e.target.value)}
                                    />
                                </div>
                            </div>

                            <div className="space-y-1.5">
                                <Label className="text-xs text-muted-foreground">Keluhan Awal</Label>
                                <Textarea
                                    className="min-h-[76px] resize-none bg-background text-sm"
                                    value={data.complaint}
                                    onChange={(e) => setData('complaint', e.target.value)}
                                />
                                {errors.complaint && (
                                    <p className="text-xs text-destructive">{errors.complaint}</p>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs text-muted-foreground">
                                    Kelengkapan Unit
                                </Label>
                                <div className="flex flex-wrap gap-2">
                                    {COMMON_EQUIPMENTS.map((item) => (
                                        <button
                                            key={item}
                                            type="button"
                                            onClick={() => handleEquipmentToggle(item)}
                                            className={cn(
                                                'rounded-lg border px-3 py-1.5 text-xs font-medium transition-colors',
                                                data.equipments.includes(item)
                                                    ? 'border-primary bg-primary/10 text-primary'
                                                    : 'border-input bg-background text-muted-foreground hover:bg-muted',
                                            )}
                                        >
                                            {item}
                                        </button>
                                    ))}
                                </div>
                            </div>

                            <div className="rounded-xl border border-amber-200/80 bg-amber-50/50 p-3.5 dark:border-amber-900/50 dark:bg-amber-950/20">
                                <div className="flex items-start gap-3">
                                    <Checkbox
                                        id="take_home"
                                        checked={!data.is_unit_left_at_store}
                                        onCheckedChange={(checked) =>
                                            setData('is_unit_left_at_store', !checked)
                                        }
                                        className="mt-0.5"
                                    />
                                    <div
                                        className="cursor-pointer space-y-1"
                                        onClick={() =>
                                            setData(
                                                'is_unit_left_at_store',
                                                !data.is_unit_left_at_store,
                                            )
                                        }
                                    >
                                        <label className="cursor-pointer text-xs font-semibold text-amber-800 dark:text-amber-300">
                                            Unit Fisik Dibawa Pulang Pelanggan (Inden)
                                        </label>
                                        <p className="text-xs leading-relaxed text-amber-700/80 dark:text-amber-400/80">
                                            Centang jika pelanggan membawa pulang perangkat sementara sparepart dipesan.
                                        </p>
                                    </div>
                                </div>
                            </div>
                        </div>
                    </div>

                    {/* --- KOLOM 2: STATUS, TEKNISI & KEUANGAN --- */}
                    <div className="flex flex-col space-y-4">
                        <div className="space-y-4 rounded-xl border bg-muted/30 p-4">
                            <h3 className="border-b pb-2 text-xs font-semibold tracking-wider text-foreground uppercase">
                                Status, Teknisi &amp; Keuangan
                            </h3>

                            <div className="grid grid-cols-1 gap-3.5 sm:grid-cols-2">
                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        Status Kerja
                                    </Label>
                                    <Select
                                        value={data.status}
                                        onValueChange={(val) => setData('status', val)}
                                    >
                                        <SelectTrigger className="h-9 bg-background text-sm">
                                            <SelectValue placeholder="Pilih status..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="waiting_checking">
                                                Menunggu Dicek
                                            </SelectItem>
                                            <SelectItem value="waiting_approval">
                                                Menunggu Konfirmasi
                                            </SelectItem>
                                            <SelectItem value="approved">Disetujui</SelectItem>
                                            <SelectItem value="in_progress">
                                                Sedang Diperbaiki
                                            </SelectItem>
                                            <SelectItem value="completed">
                                                Selesai (Siap Diambil)
                                            </SelectItem>
                                            <SelectItem value="taken">
                                                Sudah Diambil (Sukses)
                                            </SelectItem>
                                            <SelectItem value="cancelled">Dibatalkan</SelectItem>
                                            <SelectItem value="returned">
                                                Dikembalikan (Batal)
                                            </SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="flex items-center gap-1.5 text-xs text-muted-foreground">
                                        <UserCheck className="h-3.5 w-3.5" />
                                        Teknisi Pengerja
                                    </Label>
                                    <Select
                                        value={data.technician_id}
                                        onValueChange={(val) => setData('technician_id', val)}
                                    >
                                        <SelectTrigger className="h-9 bg-background text-sm">
                                            <SelectValue placeholder="Pilih teknisi..." />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="unassigned">
                                                Belum ditugaskan
                                            </SelectItem>
                                            {technicians.map((tech) => (
                                                <SelectItem key={tech.id} value={String(tech.id)}>
                                                    {tech.name}
                                                </SelectItem>
                                            ))}
                                        </SelectContent>
                                    </Select>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        Estimasi Awal
                                    </Label>
                                    <div className="relative">
                                        <span className="absolute top-2.5 left-3 font-mono text-xs text-muted-foreground">
                                            Rp
                                        </span>
                                        <Input
                                            type="text"
                                            value={
                                                data.estimated_cost
                                                    ? formatRupiah(data.estimated_cost)
                                                    : ''
                                            }
                                            onChange={(e) =>
                                                setData(
                                                    'estimated_cost',
                                                    e.target.value.replace(/\D/g, ''),
                                                )
                                            }
                                            className="h-9 bg-background pl-9 font-mono text-sm"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs font-semibold text-primary">
                                        {data.status === 'cancelled' || data.status === 'returned'
                                            ? 'Biaya Pengecekan'
                                            : 'Biaya Akhir'}
                                    </Label>
                                    <div className="relative">
                                        <span className="absolute top-2.5 left-3 font-mono text-xs text-muted-foreground">
                                            Rp
                                        </span>
                                        <Input
                                            type="text"
                                            value={
                                                data.final_cost ? formatRupiah(data.final_cost) : ''
                                            }
                                            onChange={(e) =>
                                                setData(
                                                    'final_cost',
                                                    e.target.value.replace(/\D/g, ''),
                                                )
                                            }
                                            className="h-9 border-primary/40 bg-background pl-9 font-mono text-sm font-bold text-primary"
                                        />
                                    </div>
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        Uang Muka (DP) Awal
                                    </Label>
                                    <div className="relative">
                                        <span className="absolute top-2.5 left-3 font-mono text-xs text-muted-foreground">
                                            Rp
                                        </span>
                                        <Input
                                            type="text"
                                            value={
                                                data.down_payment
                                                    ? formatRupiah(data.down_payment)
                                                    : ''
                                            }
                                            onChange={(e) =>
                                                setData(
                                                    'down_payment',
                                                    e.target.value.replace(/\D/g, ''),
                                                )
                                            }
                                            className="h-9 bg-background pl-9 font-mono text-sm"
                                        />
                                    </div>
                                    {data.status === 'taken' && (
                                        <p className="text-xs font-medium text-emerald-600 dark:text-emerald-400">
                                            Pelunasan: Rp{' '}
                                            {formatRupiah(
                                                Math.max(
                                                    0,
                                                    Number(data.final_cost || 0) -
                                                        Number(data.down_payment || 0),
                                                ),
                                            )}
                                        </p>
                                    )}
                                    <InputError message={errors.down_payment || errors.status || errors.refund_amount || errors.final_cost || errors.estimated_cost} />
                                </div>

                                <div className="space-y-1.5">
                                    <Label className="text-xs text-muted-foreground">
                                        Garansi (Hari)
                                    </Label>
                                    <Input
                                        type="number"
                                        min="0"
                                        max="365"
                                        className="h-9 bg-background font-mono text-sm"
                                        value={isWarrantyClaim ? '0' : data.warranty_days}
                                        onChange={(e) => setData('warranty_days', e.target.value)}
                                        disabled={isWarrantyClaim}
                                    />
                                </div>

                                <div className="space-y-1.5 sm:col-span-2">
                                    <Label className="text-xs text-muted-foreground">
                                        Metode Pembayaran
                                    </Label>
                                    <Select
                                        value={data.payment_method}
                                        onValueChange={(val) => setData('payment_method', val)}
                                    >
                                        <SelectTrigger className="h-9 bg-background text-sm">
                                            <SelectValue />
                                        </SelectTrigger>
                                        <SelectContent>
                                            <SelectItem value="cash">Tunai (Cash)</SelectItem>
                                            <SelectItem value="transfer">Transfer Bank</SelectItem>
                                            <SelectItem value="qris">QRIS</SelectItem>
                                        </SelectContent>
                                    </Select>
                                </div>

                                {(data.status === 'cancelled' || data.status === 'returned') && (
                                    <div className="space-y-1.5 rounded-lg border border-rose-200 bg-rose-50/60 p-3 sm:col-span-2 dark:border-rose-900/60 dark:bg-rose-950/20">
                                        <div className="flex items-center justify-between">
                                            <Label className="text-xs font-semibold text-rose-700 dark:text-rose-300">
                                                Pengembalian Dana (Refund DP)
                                            </Label>
                                            {Number(data.down_payment || 0) > 0 && (
                                                <span className="font-mono text-xs text-muted-foreground">
                                                    DP: Rp {formatRupiah(data.down_payment)}
                                                </span>
                                            )}
                                        </div>
                                        <div className="relative">
                                            <span className="absolute top-2.5 left-3 font-mono text-xs text-rose-600">
                                                Rp
                                            </span>
                                            <Input
                                                type="text"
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
                                                placeholder="0"
                                                className="h-9 bg-background pl-9 font-mono text-sm font-semibold text-rose-600 dark:text-rose-400"
                                            />
                                        </div>
                                        <p className="text-xs text-rose-700/80 dark:text-rose-400/80">
                                            Nominal DP yang dikembalikan ke pelanggan saat pembatalan.
                                        </p>
                                    </div>
                                )}
                            </div>
                        </div>

                        <div className="flex min-h-[130px] flex-1 flex-col space-y-2 rounded-xl border bg-muted/30 p-4">
                            <Label className="text-xs font-semibold text-foreground">
                                Catatan Teknisi / Tindakan
                            </Label>
                            <Textarea
                                className="custom-scrollbar flex-1 resize-none bg-background text-sm"
                                value={data.technician_notes}
                                onChange={(e) => setData('technician_notes', e.target.value)}
                                placeholder="Jelaskan perbaikan atau pengecekan yang dilakukan..."
                            />
                        </div>
                    </div>
                </div>
            </div>

            <div className="flex shrink-0 items-center justify-end border-t bg-muted/30 px-6 py-4">
                <Button type="submit" size="sm" disabled={processing}>
                    {processing ? (
                        <Loader2 className="mr-2 h-4 w-4 animate-spin" />
                    ) : (
                        <Save className="mr-2 h-4 w-4" />
                    )}
                    Simpan Perubahan Lengkap
                </Button>
            </div>
        </form>
    );
}
