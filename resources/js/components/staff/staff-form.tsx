import { useForm, usePage } from '@inertiajs/react';
import { Eye, EyeOff, Info, Loader2, Lock } from 'lucide-react';
import { useState, type FormEventHandler } from 'react';

import { Alert, AlertDescription } from '@/components/ui/alert';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import InputError from '@/components/ui/input-error';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { formatRoleLabel, usePermission } from '@/hooks/use-permission';
import { formatIndonesianPhone } from '@/lib/utils';
import type { Pegawai, PegawaiPageProps, Role } from '@/types/staff';

interface Props {
    pegawai?: Pegawai | null;
    roles?: Role[];
    onSuccess?: () => void;
}

const getRoleDisplayLabel = (roleName: string) => {
    switch (roleName) {
        case 'administrator':
            return 'Administrator (Akses Penuh)';
        case 'kasir':
            return 'Kasir (POS & Frontdesk)';
        case 'pegawai':
            return 'Pegawai (Kasir / Frontdesk)';
        case 'teknisi':
            return 'Teknisi (Servis & Kanban)';
        default:
            return formatRoleLabel(roleName);
    }
};

export function PegawaiForm({ pegawai, roles: propRoles, onSuccess }: Props) {
    const isEdit = Boolean(pegawai);
    const isSelf = Boolean(pegawai?.is_current_user);
    const { isSuperAdmin } = usePermission();
    const { roles: pageRoles } = usePage<PegawaiPageProps>().props;
    const rawRoles = propRoles ?? pageRoles ?? [];
    const roleOptions = isSuperAdmin
        ? rawRoles
        : rawRoles.filter((r) => r.name !== 'administrator' || pegawai?.role === 'administrator');

    const [showPassword, setShowPassword] = useState(false);

    const { data, setData, post, put, processing, errors, reset, clearErrors, transform } = useForm({
        name: pegawai?.name ?? '',
        email: pegawai?.email ?? '',
        phone_number: pegawai?.phone_number ? formatIndonesianPhone(pegawai.phone_number) : '',
        role: pegawai?.role && pegawai.role !== '-' ? pegawai.role : '',
        password: '',
    });

    const handlePhoneChange = (val: string) => {
        setData('phone_number', val ? formatIndonesianPhone(val) : '');
    };

    const submit: FormEventHandler = (e) => {
        e.preventDefault();
        clearErrors();

        let cleanPhone = data.phone_number.replace(/\D/g, '');
        if (cleanPhone.startsWith('0')) cleanPhone = '62' + cleanPhone.substring(1);
        else if (cleanPhone.startsWith('8')) cleanPhone = '62' + cleanPhone;

        transform((current) => ({
            ...current,
            phone_number: cleanPhone || '',
        }));

        if (isEdit && pegawai) {
            put(`/pegawai/${pegawai.id}`, {
                preserveScroll: true,
                onSuccess: () => {
                    onSuccess?.();
                },
            });
        } else {
            post('/pegawai', {
                preserveScroll: true,
                onSuccess: () => {
                    reset();
                    onSuccess?.();
                },
            });
        }
    };

    return (
        <form onSubmit={submit} className="space-y-4 py-2">
            <div className="grid gap-2">
                <Label htmlFor="name">
                    Nama Lengkap <span className="text-destructive">*</span>
                </Label>
                <Input
                    id="name"
                    value={data.name}
                    onChange={(e) => setData('name', e.target.value)}
                    placeholder="Contoh: Budi Santoso"
                    disabled={processing}
                    required
                />
                <InputError message={errors.name} />
            </div>

            <div className="grid gap-2">
                <Label htmlFor="email">
                    Alamat Email <span className="text-destructive">*</span>
                </Label>
                <Input
                    id="email"
                    type="email"
                    value={data.email}
                    onChange={(e) => setData('email', e.target.value)}
                    placeholder="budi@anugerah.com"
                    disabled={processing}
                    required
                />
                <InputError message={errors.email} />
            </div>

            <div className="grid gap-2">
                <Label htmlFor="phone_number">Nomor WhatsApp (Opsional)</Label>
                <Input
                    id="phone_number"
                    type="tel"
                    className="font-mono"
                    value={data.phone_number}
                    onChange={(e) => handlePhoneChange(e.target.value)}
                    placeholder="0812-3456-7890"
                    disabled={processing}
                />
                <InputError message={errors.phone_number} />
            </div>

            <div className="grid gap-2">
                <Label htmlFor="role">
                    Peran (Role) <span className="text-destructive">*</span>
                </Label>
                <Select
                    value={data.role}
                    onValueChange={(value) => setData('role', value)}
                    disabled={processing || isSelf}
                    required
                >
                    <SelectTrigger id="role">
                        <SelectValue placeholder="Pilih hak akses..." />
                    </SelectTrigger>
                    <SelectContent>
                        {roleOptions.map((r: Role) => (
                            <SelectItem key={r.id} value={r.name}>
                                {getRoleDisplayLabel(r.name)}
                            </SelectItem>
                        ))}
                    </SelectContent>
                </Select>
                {isSelf && (
                    <p className="flex items-center gap-1.5 text-xs text-muted-foreground">
                        <Lock className="h-3.5 w-3.5" />
                        Role akun Anda sendiri dikunci agar tidak kehilangan akses manajemen.
                    </p>
                )}
                <InputError message={errors.role} />
            </div>

            {!isEdit && (
                <>
                    <div className="grid gap-2">
                        <Label htmlFor="password">Password Awal (Opsional)</Label>
                        <div className="relative">
                            <Input
                                id="password"
                                type={showPassword ? 'text' : 'password'}
                                value={data.password}
                                onChange={(e) => setData('password', e.target.value)}
                                placeholder="Kosongkan untuk default: password"
                                className="pr-10"
                                disabled={processing}
                                autoComplete="new-password"
                            />
                            <button
                                type="button"
                                onClick={() => setShowPassword((prev) => !prev)}
                                className="absolute top-2.5 right-3 text-muted-foreground hover:text-foreground"
                                tabIndex={-1}
                            >
                                {showPassword ? (
                                    <EyeOff className="h-4 w-4" />
                                ) : (
                                    <Eye className="h-4 w-4" />
                                )}
                            </button>
                        </div>
                        <InputError message={errors.password} />
                    </div>

                    <Alert className="border-blue-200 bg-blue-50 text-blue-800 shadow-none dark:border-blue-900/50 dark:bg-blue-950/30 dark:text-blue-300">
                        <Info className="h-4 w-4 text-blue-600 dark:text-blue-400" />
                        <AlertDescription className="text-xs font-medium">
                            Jika kolom password dikosongkan, akun baru otomatis menggunakan password default:{' '}
                            <span className="font-mono font-bold underline">password</span>.
                        </AlertDescription>
                    </Alert>
                </>
            )}

            <div className="flex justify-end gap-2 pt-3">
                <Button
                    type="button"
                    variant="outline"
                    onClick={() => {
                        reset();
                        clearErrors();
                        onSuccess?.();
                    }}
                    disabled={processing}
                >
                    Batal
                </Button>
                <Button type="submit" disabled={processing}>
                    {processing && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                    {isEdit ? 'Simpan Perubahan' : 'Daftarkan Pegawai'}
                </Button>
            </div>
        </form>
    );
}
