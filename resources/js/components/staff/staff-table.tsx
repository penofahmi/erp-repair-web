import {
    ClipboardList,
    KeyRound,
    MessageCircle,
    MoreHorizontal,
    Pencil,
    ShieldAlert,
    ShieldCheck,
    ShoppingBag,
    Trash2,
    Wrench,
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
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Pagination from '@/components/ui/pagination';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';
import { formatRoleLabel, usePermission } from '@/hooks/use-permission';
import { formatIndonesianPhone } from '@/lib/utils';
import type { PaginatedPegawai, Pegawai, Role } from '@/types/staff';
import { PegawaiAlert } from './staff-alert';
import { PegawaiForm } from './staff-form';

interface PegawaiTableProps {
    pegawais: PaginatedPegawai;
    roles: Role[];
}

const getRoleBadgeClass = (role: string) => {
    switch (role) {
        case 'administrator':
            return 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300';
        case 'teknisi':
            return 'border-blue-200 bg-blue-50 text-blue-700 dark:border-blue-800 dark:bg-blue-950/40 dark:text-blue-300';
        case 'pegawai':
            return 'border-violet-200 bg-violet-50 text-violet-700 dark:border-violet-800 dark:bg-violet-950/40 dark:text-violet-300';
        default:
            return 'border-teal-200 bg-teal-50 text-teal-700 dark:border-teal-800 dark:bg-teal-950/40 dark:text-teal-300';
    }
};

export function PegawaiTable({ pegawais, roles }: PegawaiTableProps) {
    const { isSuperAdmin } = usePermission();
    const [editPegawai, setEditPegawai] = useState<Pegawai | null>(null);
    const [alertConfig, setAlertConfig] = useState<{
        open: boolean;
        type: 'delete' | 'toggle_status' | 'reset_password' | null;
        pegawai: Pegawai | null;
    }>({ open: false, type: null, pegawai: null });

    const triggerAlert = (type: typeof alertConfig.type, pegawai: Pegawai) => {
        setAlertConfig({ open: true, type, pegawai });
    };

    return (
        <TooltipProvider>
            <Table>
                <TableHeader>
                    <TableRow className="bg-muted/50">
                        <TableHead className="w-[55px] text-center">No</TableHead>
                        <TableHead>Pegawai &amp; Email</TableHead>
                        <TableHead>No. WhatsApp</TableHead>
                        <TableHead>Role</TableHead>
                        <TableHead>Aktivitas Kerja</TableHead>
                        <TableHead>Status</TableHead>
                        <TableHead className="w-[100px] text-right">Aksi</TableHead>
                    </TableRow>
                </TableHeader>
                <TableBody>
                    {pegawais.data.length === 0 ? (
                        <TableRow>
                            <TableCell
                                colSpan={7}
                                className="py-10 text-center text-sm text-muted-foreground"
                            >
                                Tidak ada data pegawai yang sesuai filter.
                            </TableCell>
                        </TableRow>
                    ) : (
                        pegawais.data.map((p, index) => {
                            const rawDigits = (p.phone_number ?? '').replace(/\D/g, '');
                            const normalizedPhone = rawDigits.startsWith('0')
                                ? `62${rawDigits.slice(1)}`
                                : rawDigits;
                            const waUrl = normalizedPhone ? `https://wa.me/${normalizedPhone}` : null;
                            const isSelf = Boolean(p.is_current_user);
                            const canManageRow = isSuperAdmin || p.role !== 'administrator';
                            const handledCount = p.handled_services_count ?? 0;
                            const createdCount = p.created_services_count ?? 0;
                            const posCount = p.pos_transactions_count ?? 0;
                            const hasMoreOptions = Boolean(waUrl || (!isSelf && canManageRow));

                            return (
                                <TableRow key={p.id}>
                                    <TableCell className="text-center text-sm text-muted-foreground">
                                        {(pegawais.current_page - 1) * pegawais.per_page + index + 1}
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex items-center gap-2">
                                            <span className="text-sm font-medium text-foreground">
                                                {p.name}
                                            </span>
                                            {isSelf && (
                                                <Badge
                                                    variant="secondary"
                                                    className="text-xs font-medium"
                                                >
                                                    Anda
                                                </Badge>
                                            )}
                                        </div>
                                        <div className="mt-0.5 text-xs text-muted-foreground">
                                            {p.email}
                                        </div>
                                    </TableCell>
                                    <TableCell className="font-mono text-sm">
                                        {normalizedPhone ? formatIndonesianPhone(normalizedPhone) : '-'}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            variant="outline"
                                            className={`shadow-none ${getRoleBadgeClass(p.role)}`}
                                        >
                                            {formatRoleLabel(p.role)}
                                        </Badge>
                                    </TableCell>
                                    <TableCell>
                                        <div className="flex flex-wrap items-center gap-1.5">
                                            {p.role === 'teknisi' || (handledCount > 0 && createdCount === 0 && posCount === 0) ? (
                                                <Badge variant="secondary" className="text-xs font-normal">
                                                    <Wrench className="mr-1 h-3 w-3 text-blue-600" />
                                                    {handledCount} Servis Ditangani
                                                </Badge>
                                            ) : (
                                                <>
                                                    <Badge variant="secondary" className="text-xs font-normal">
                                                        <ClipboardList className="mr-1 h-3 w-3 text-indigo-600" />
                                                        {createdCount} Terima Servis
                                                    </Badge>
                                                    {handledCount > 0 && (
                                                        <Badge variant="outline" className="text-xs font-normal">
                                                            <Wrench className="mr-1 h-3 w-3 text-blue-600" />
                                                            {handledCount} Ditangani
                                                        </Badge>
                                                    )}
                                                    {posCount > 0 && (
                                                        <Badge variant="outline" className="text-xs font-normal">
                                                            <ShoppingBag className="mr-1 h-3 w-3 text-purple-600" />
                                                            {posCount} POS
                                                        </Badge>
                                                    )}
                                                </>
                                            )}
                                        </div>
                                        {p.created_at_formatted && (
                                            <div className="mt-0.5 text-xs text-muted-foreground">
                                                Gabung: {p.created_at_formatted}
                                            </div>
                                        )}
                                    </TableCell>
                                    <TableCell>
                                        <Badge
                                            variant="outline"
                                            className={`shadow-none ${
                                                p.is_active
                                                    ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                    : 'border-border bg-muted text-muted-foreground'
                                            }`}
                                        >
                                            {p.is_active ? 'Aktif' : 'Nonaktif'}
                                        </Badge>
                                    </TableCell>
                                    <TableCell className="text-right">
                                        <div className="flex items-center justify-end gap-1">
                                            {canManageRow && (
                                            <Tooltip>
                                                <TooltipTrigger asChild>
                                                    <Button
                                                        type="button"
                                                        size="icon"
                                                        variant="ghost"
                                                        className="h-8 w-8 text-blue-600 hover:bg-blue-50 dark:hover:bg-blue-950/50"
                                                        onClick={() => setEditPegawai(p)}
                                                    >
                                                        <Pencil className="h-4 w-4" />
                                                    </Button>
                                                </TooltipTrigger>
                                                <TooltipContent className="text-xs">
                                                    Edit Data
                                                </TooltipContent>
                                            </Tooltip>
                                            )}

                                            {hasMoreOptions && (
                                                <DropdownMenu>
                                                    <DropdownMenuTrigger asChild>
                                                        <Button
                                                            type="button"
                                                            size="icon"
                                                            variant="ghost"
                                                            className="h-8 w-8 text-muted-foreground hover:text-foreground"
                                                        >
                                                            <MoreHorizontal className="h-4 w-4" />
                                                            <span className="sr-only">Aksi Lainnya</span>
                                                        </Button>
                                                    </DropdownMenuTrigger>
                                                    <DropdownMenuContent align="end" className="w-48">
                                                        {waUrl && (
                                                            <DropdownMenuItem asChild>
                                                                <a
                                                                    href={waUrl}
                                                                    target="_blank"
                                                                    rel="noopener noreferrer"
                                                                    className="cursor-pointer"
                                                                >
                                                                    <MessageCircle className="mr-2 h-4 w-4 text-emerald-600" />
                                                                    <span>Chat WhatsApp</span>
                                                                </a>
                                                            </DropdownMenuItem>
                                                        )}

                                                        {!isSelf && canManageRow && (
                                                            <>
                                                                <DropdownMenuItem
                                                                    className="cursor-pointer"
                                                                    onClick={() =>
                                                                        triggerAlert('reset_password', p)
                                                                    }
                                                                >
                                                                    <KeyRound className="mr-2 h-4 w-4 text-muted-foreground" />
                                                                    <span>Reset Password</span>
                                                                </DropdownMenuItem>

                                                                <DropdownMenuItem
                                                                    className="cursor-pointer"
                                                                    onClick={() =>
                                                                        triggerAlert('toggle_status', p)
                                                                    }
                                                                >
                                                                    {p.is_active ? (
                                                                        <>
                                                                            <ShieldAlert className="mr-2 h-4 w-4 text-amber-600" />
                                                                            <span>Nonaktifkan Akun</span>
                                                                        </>
                                                                    ) : (
                                                                        <>
                                                                            <ShieldCheck className="mr-2 h-4 w-4 text-emerald-600" />
                                                                            <span>Aktifkan Akun</span>
                                                                        </>
                                                                    )}
                                                                </DropdownMenuItem>

                                                                <DropdownMenuSeparator />

                                                                <DropdownMenuItem
                                                                    onClick={() => triggerAlert('delete', p)}
                                                                    className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                                                                >
                                                                    <Trash2 className="mr-2 h-4 w-4" />
                                                                    <span>Hapus Akun</span>
                                                                </DropdownMenuItem>
                                                            </>
                                                        )}
                                                    </DropdownMenuContent>
                                                </DropdownMenu>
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
                links={pegawais.links}
                from={pegawais.from}
                to={pegawais.to}
                total={pegawais.total}
            />

            <Dialog
                open={Boolean(editPegawai)}
                onOpenChange={(val) => !val && setEditPegawai(null)}
            >
                <DialogContent className="sm:max-w-[480px]">
                    <DialogHeader>
                        <DialogTitle>Edit Data Pegawai</DialogTitle>
                        <DialogDescription>
                            Perbarui informasi profil, kontak WhatsApp, atau hak akses staf.
                        </DialogDescription>
                    </DialogHeader>
                    {editPegawai && (
                        <PegawaiForm
                            pegawai={editPegawai}
                            roles={roles}
                            onSuccess={() => setEditPegawai(null)}
                        />
                    )}
                </DialogContent>
            </Dialog>

            <PegawaiAlert
                open={alertConfig.open}
                onOpenChange={(val) =>
                    setAlertConfig((prev) => ({ ...prev, open: val }))
                }
                type={alertConfig.type}
                pegawai={alertConfig.pegawai}
            />
        </TooltipProvider>
    );
}
