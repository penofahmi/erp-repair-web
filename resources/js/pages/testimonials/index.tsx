import { Head, router, usePage } from '@inertiajs/react';
import {
    CheckCircle2,
    Clock,
    FilterX,
    MessageSquare,
    MoreHorizontal,
    RotateCcw,
    Search,
    Star,
    Trash2,
    XCircle,
} from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';
import { useDebouncedCallback } from 'use-debounce';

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
import { Card, CardContent, CardDescription, CardHeader, CardTitle } from '@/components/ui/card';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuSeparator,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import Heading from '@/components/ui/heading';
import { Input } from '@/components/ui/input';
import Pagination from '@/components/ui/pagination';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import AppLayout from '@/layouts/app-layout';
import type { PaginatedData } from '@/types/global';

interface TestimonialItem {
    id: number;
    name: string;
    role: string;
    rating: number;
    text: string;
    status: 'pending' | 'approved' | 'rejected';
    created_at_formatted: string;
}

interface TestimonialPageProps {
    testimonials: PaginatedData<TestimonialItem>;
    summary: {
        total: number;
        pending: number;
        approved: number;
        rejected: number;
        avg_rating: number;
    };
    filters: {
        search?: string;
        status?: string;
        rating?: string;
        per_page?: string;
    };
}

export default function TestimonialIndex({
    testimonials,
    summary,
    filters,
}: TestimonialPageProps) {
    const { flash } = usePage<any>().props;
    const [deleteTarget, setDeleteTarget] = useState<TestimonialItem | null>(null);

    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        status: filters.status ?? 'all',
        rating: filters.rating ?? 'all',
    });

    useEffect(() => {
        if (flash?.toast) {
            const { type, message } = flash.toast;
            if (type && type in toast && typeof (toast as any)[type] === 'function') {
                (toast as any)[type](message);
            } else {
                toast(message);
            }
        }
    }, [flash]);

    const applyFilters = (next: typeof filterState) => {
        const query: Record<string, string> = {};
        if (next.search) query.search = next.search;
        if (next.status !== 'all') query.status = next.status;
        if (next.rating !== 'all') query.rating = next.rating;
        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }
        router.get('/testimonials', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((val: string) => {
        applyFilters({ ...filterState, search: val });
    }, 350);

    const handleFilterChange = (key: keyof typeof filterState, val: string) => {
        const next = { ...filterState, [key]: val };
        setFilterState(next);
        applyFilters(next);
    };

    const resetFilters = () => {
        const clean = { search: '', status: 'all', rating: 'all' };
        setFilterState(clean);
        router.get('/testimonials', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(
        filterState.search || filterState.status !== 'all' || filterState.rating !== 'all',
    );

    const updateStatus = (id: number, status: 'pending' | 'approved' | 'rejected') => {
        router.patch(
            `/testimonials/${id}/status`,
            { status },
            { preserveScroll: true },
        );
    };

    const confirmDelete = () => {
        if (!deleteTarget) return;
        router.delete(`/testimonials/${deleteTarget.id}`, {
            preserveScroll: true,
            onFinish: () => setDeleteTarget(null),
        });
    };

    return (
        <>
            <Head title="Manajemen Testimoni" />

            <div className="flex flex-col gap-6 p-4 md:p-6">
                <Heading
                    title="Manajemen Testimoni"
                    description="Moderasi ulasan pelanggan yang ditampilkan di halaman depan toko."
                />

                {/* 4 KPI Moderasi */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Ulasan
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <MessageSquare className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">{summary.total}</div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Seluruh ulasan yang masuk
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-amber-300"
                        onClick={() => handleFilterChange('status', 'pending')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Menunggu Moderasi
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <Clock className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                {summary.pending}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Klik untuk meninjau ulasan baru
                            </p>
                        </CardContent>
                    </Card>

                    <Card
                        className="cursor-pointer transition-colors hover:border-emerald-300"
                        onClick={() => handleFilterChange('status', 'approved')}
                    >
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Disetujui (Tayang)
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <CheckCircle2 className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                {summary.approved}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                {summary.rejected > 0
                                    ? `${summary.rejected} ulasan ditolak`
                                    : 'Tampil di landing page publik'}
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Rating Rata-Rata
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-yellow-100 text-yellow-600 dark:bg-yellow-950/50 dark:text-yellow-400">
                                <Star className="h-4 w-4 fill-current" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.avg_rating} / 5
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Dari seluruh ulasan pelanggan
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter Bar */}
                <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
                    <div className="relative w-full sm:w-72">
                        <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Cari nama, profesi, atau isi ulasan..."
                            className="bg-background pl-9"
                            value={filterState.search}
                            onChange={(e) => {
                                setFilterState((prev) => ({ ...prev, search: e.target.value }));
                                handleSearchDebounce(e.target.value);
                            }}
                        />
                    </div>

                    <Select
                        value={filterState.status}
                        onValueChange={(val) => handleFilterChange('status', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[170px]">
                            <SelectValue placeholder="Semua Status" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Status</SelectItem>
                            <SelectItem value="pending">Menunggu ({summary.pending})</SelectItem>
                            <SelectItem value="approved">Disetujui ({summary.approved})</SelectItem>
                            <SelectItem value="rejected">Ditolak ({summary.rejected})</SelectItem>
                        </SelectContent>
                    </Select>

                    <Select
                        value={filterState.rating}
                        onValueChange={(val) => handleFilterChange('rating', val)}
                    >
                        <SelectTrigger className="w-full bg-background sm:w-[155px]">
                            <SelectValue placeholder="Semua Rating" />
                        </SelectTrigger>
                        <SelectContent>
                            <SelectItem value="all">Semua Rating</SelectItem>
                            <SelectItem value="5">★ 5 Bintang</SelectItem>
                            <SelectItem value="4">★ 4 Bintang</SelectItem>
                            <SelectItem value="3">★ 3 Bintang</SelectItem>
                            <SelectItem value="2">★ 2 Bintang</SelectItem>
                            <SelectItem value="1">★ 1 Bintang</SelectItem>
                        </SelectContent>
                    </Select>

                    {isFiltered && (
                        <Button
                            type="button"
                            variant="ghost"
                            size="sm"
                            onClick={resetFilters}
                            className="text-muted-foreground hover:text-foreground"
                        >
                            <FilterX className="mr-1.5 h-4 w-4" />
                            Reset
                        </Button>
                    )}
                </div>

                {/* Cards Grid */}
                <div className="grid gap-4 md:grid-cols-2 lg:grid-cols-3">
                    {testimonials.data.map((testi) => (
                        <Card key={testi.id} className="flex flex-col">
                            <CardHeader className="pb-3">
                                <div className="flex items-start justify-between gap-2">
                                    <div className="min-w-0">
                                        <CardTitle className="truncate text-base">
                                            {testi.name}
                                        </CardTitle>
                                        <CardDescription className="mt-0.5 text-xs">
                                            {testi.role} • {testi.created_at_formatted}
                                        </CardDescription>
                                    </div>
                                    <Badge
                                        variant="outline"
                                        className={`shrink-0 shadow-none ${
                                            testi.status === 'approved'
                                                ? 'border-emerald-200 bg-emerald-50 text-emerald-700 dark:border-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300'
                                                : testi.status === 'rejected'
                                                  ? 'border-rose-200 bg-rose-50 text-rose-700 dark:border-rose-800 dark:bg-rose-950/40 dark:text-rose-300'
                                                  : 'border-amber-200 bg-amber-50 text-amber-700 dark:border-amber-800 dark:bg-amber-950/40 dark:text-amber-300'
                                        }`}
                                    >
                                        {testi.status === 'approved'
                                            ? 'Disetujui'
                                            : testi.status === 'rejected'
                                              ? 'Ditolak'
                                              : 'Menunggu'}
                                    </Badge>
                                </div>
                            </CardHeader>
                            <CardContent className="flex flex-1 flex-col justify-between">
                                <div>
                                    <div className="mb-3 flex items-center gap-1 text-amber-400">
                                        {[...Array(5)].map((_, i) => (
                                            <Star
                                                key={i}
                                                className={`h-4 w-4 ${
                                                    i < testi.rating
                                                        ? 'fill-current'
                                                        : 'text-muted-foreground/30'
                                                }`}
                                            />
                                        ))}
                                        <span className="ml-1.5 font-mono text-xs text-muted-foreground">
                                            {testi.rating}.0
                                        </span>
                                    </div>
                                    <p className="mb-5 text-sm leading-relaxed text-muted-foreground italic">
                                        &ldquo;{testi.text}&rdquo;
                                    </p>
                                </div>

                                <div className="mt-auto flex items-center justify-end gap-1.5 border-t pt-3">
                                    {testi.status !== 'approved' && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => updateStatus(testi.id, 'approved')}
                                            className="h-8 text-emerald-600 hover:bg-emerald-50 hover:text-emerald-700 dark:hover:bg-emerald-950/40"
                                        >
                                            <CheckCircle2 className="mr-1.5 h-3.5 w-3.5" />
                                            Setujui
                                        </Button>
                                    )}
                                    {testi.status !== 'rejected' && (
                                        <Button
                                            type="button"
                                            variant="outline"
                                            size="sm"
                                            onClick={() => updateStatus(testi.id, 'rejected')}
                                            className="h-8 text-amber-600 hover:bg-amber-50 hover:text-amber-700 dark:hover:bg-amber-950/40"
                                        >
                                            <XCircle className="mr-1.5 h-3.5 w-3.5" />
                                            Tolak
                                        </Button>
                                    )}
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <Button
                                                type="button"
                                                variant="ghost"
                                                size="icon"
                                                className="h-8 w-8 text-muted-foreground"
                                            >
                                                <MoreHorizontal className="h-4 w-4" />
                                            </Button>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent align="end" className="w-48">
                                            {testi.status !== 'pending' && (
                                                <>
                                                    <DropdownMenuItem
                                                        className="cursor-pointer"
                                                        onClick={() =>
                                                            updateStatus(testi.id, 'pending')
                                                        }
                                                    >
                                                        <RotateCcw className="mr-2 h-4 w-4 text-muted-foreground" />
                                                        <span>Kembalikan ke Menunggu</span>
                                                    </DropdownMenuItem>
                                                    <DropdownMenuSeparator />
                                                </>
                                            )}
                                            <DropdownMenuItem
                                                onClick={() => setDeleteTarget(testi)}
                                                className="cursor-pointer text-destructive focus:bg-destructive/10 focus:text-destructive"
                                            >
                                                <Trash2 className="mr-2 h-4 w-4" />
                                                <span>Hapus Testimoni</span>
                                            </DropdownMenuItem>
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </div>
                            </CardContent>
                        </Card>
                    ))}

                    {testimonials.data.length === 0 && (
                        <div className="col-span-full rounded-xl border-2 border-dashed py-12 text-center text-sm text-muted-foreground">
                            {isFiltered
                                ? 'Tidak ada testimoni yang cocok dengan filter.'
                                : 'Belum ada ulasan dari pengunjung.'}
                        </div>
                    )}
                </div>

                {/* Global Pagination */}
                <div className="overflow-hidden rounded-xl border bg-card">
                    <Pagination
                        links={testimonials.links}
                        from={testimonials.from}
                        to={testimonials.to}
                        total={testimonials.total}
                    />
                </div>
            </div>

            <AlertDialog
                open={Boolean(deleteTarget)}
                onOpenChange={(open) => !open && setDeleteTarget(null)}
            >
                <AlertDialogContent className="rounded-xl border-border">
                    <AlertDialogHeader>
                        <AlertDialogTitle>Hapus Testimoni?</AlertDialogTitle>
                        <AlertDialogDescription>
                            Testimoni dari <strong>{deleteTarget?.name}</strong> akan dihapus permanen
                            dan tidak lagi tampil di halaman depan.
                        </AlertDialogDescription>
                    </AlertDialogHeader>
                    <AlertDialogFooter>
                        <AlertDialogCancel>Batal</AlertDialogCancel>
                        <AlertDialogAction
                            onClick={confirmDelete}
                            className="bg-destructive text-white hover:bg-destructive/90"
                        >
                            Ya, Hapus
                        </AlertDialogAction>
                    </AlertDialogFooter>
                </AlertDialogContent>
            </AlertDialog>
        </>
    );
}

TestimonialIndex.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Testimoni', href: '/testimonials' }]}>
        {page}
    </AppLayout>
);
