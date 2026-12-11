import { router } from '@inertiajs/react';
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
import { destroy, toggleStatus } from '@/routes/pegawai';
import type { Pegawai } from '@/types/staff';

interface Props {
    open: boolean;
    onOpenChange: (open: boolean) => void;
    type: 'delete' | 'toggle_status' | 'reset_password' | null;
    pegawai: Pegawai | null;
}

export function PegawaiAlert({ open, onOpenChange, type, pegawai }: Props) {
    if (!pegawai) {
        return null;
    }

    const handleConfirm = () => {
        if (type === 'delete') {
            router.delete(destroy.url(pegawai.id), {
                preserveScroll: true,
                onSuccess: () => onOpenChange(false),
            });
        } else if (type === 'toggle_status') {
            router.patch(
                toggleStatus.url(pegawai.id),
                {},
                {
                    preserveScroll: true,
                    onSuccess: () => onOpenChange(false),
                },
            );
        } else if (type === 'reset_password') {
            router.patch(
                `/pegawai/${pegawai.id}/reset-password`,
                {},
                {
                    preserveScroll: true,
                    onSuccess: () => onOpenChange(false),
                },
            );
        }
    };

    const getTitle = () => {
        if (type === 'delete') return 'Hapus Akun Pegawai?';
        if (type === 'reset_password') return 'Reset Password Pegawai?';
        return pegawai.is_active ? 'Nonaktifkan Akun Pegawai?' : 'Aktifkan Kembali Akun?';
    };

    const getDescription = () => {
        if (type === 'delete') {
            return `Akun "${pegawai.name}" akan dipindahkan ke Arsip Data (Tempat Sampah) dan seluruh sesi login aktifnya akan dicabut. Data transaksi serta riwayat servis sebelumnya tetap aman.`;
        }
        if (type === 'reset_password') {
            return `Password akun "${pegawai.name}" akan dikembalikan menjadi "password" dan token login mobile akan di-reset. Pastikan pegawai segera mengganti password setelah masuk.`;
        }
        if (pegawai.is_active) {
            return `Akun "${pegawai.name}" akan dinonaktifkan sehingga tidak dapat masuk ke web maupun aplikasi mobile sampai diaktifkan kembali.`;
        }
        return `Akun "${pegawai.name}" akan diaktifkan kembali sehingga pegawai dapat mengakses sistem sesuai perannya.`;
    };

    const getActionLabel = () => {
        if (type === 'delete') return 'Ya, Hapus Akun';
        if (type === 'reset_password') return 'Ya, Reset Password';
        return pegawai.is_active ? 'Ya, Nonaktifkan' : 'Ya, Aktifkan';
    };

    const getActionClass = () => {
        if (type === 'delete') {
            return 'bg-destructive text-destructive-foreground hover:bg-destructive/90';
        }
        if (type === 'toggle_status' && pegawai.is_active) {
            return 'bg-amber-600 text-white hover:bg-amber-700';
        }
        if (type === 'toggle_status' && !pegawai.is_active) {
            return 'bg-emerald-600 text-white hover:bg-emerald-700';
        }
        return '';
    };

    return (
        <AlertDialog open={open} onOpenChange={onOpenChange}>
            <AlertDialogContent>
                <AlertDialogHeader>
                    <AlertDialogTitle>{getTitle()}</AlertDialogTitle>
                    <AlertDialogDescription>{getDescription()}</AlertDialogDescription>
                </AlertDialogHeader>
                <AlertDialogFooter>
                    <AlertDialogCancel>Batal</AlertDialogCancel>
                    <AlertDialogAction onClick={handleConfirm} className={getActionClass()}>
                        {getActionLabel()}
                    </AlertDialogAction>
                </AlertDialogFooter>
            </AlertDialogContent>
        </AlertDialog>
    );
}
