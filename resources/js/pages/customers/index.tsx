import { Head, usePage } from '@inertiajs/react';
import { Download, Laptop, Plus, Star, UserPlus, Users } from 'lucide-react';
import { useEffect, useState } from 'react';
import { toast } from 'sonner';

import { CustomerDetailModal } from '@/components/customers/customer-detail-modal';
import { CustomerFilters } from '@/components/customers/customer-filters';
import { CustomerFormModal } from '@/components/customers/customer-form-modal';
import { CustomerTable } from '@/components/customers/customer-table';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import Heading from '@/components/ui/heading';
import { usePermission } from '@/hooks/use-permission';
import AppLayout from '@/layouts/app-layout';
import type { Customer, CustomersPageProps } from '@/types/customer';

export default function CustomersList({
    customers,
    summary,
    filters,
}: CustomersPageProps) {
    const { flash } = usePage<any>().props;
    const { can } = usePermission();
    const canManageCustomers = can('customers.manage');

    const [formOpen, setFormOpen] = useState(false);
    const [editTarget, setEditTarget] = useState<Customer | null>(null);
    const [detailTarget, setDetailTarget] = useState<Customer | null>(null);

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

    const handleCreate = () => {
        setEditTarget(null);
        setFormOpen(true);
    };

    const handleEdit = (customer: Customer) => {
        setEditTarget(customer);
        setFormOpen(true);
    };

    const handleExportExcel = () => {
        const params = new URLSearchParams();
        if (filters.search) params.set('search', filters.search);
        if (filters.segment && filters.segment !== 'all') params.set('segment', filters.segment);
        if (filters.sort && filters.sort !== 'latest') params.set('sort', filters.sort);
        const qs = params.toString();
        window.location.href = qs ? `/customers/export?${qs}` : '/customers/export';
    };

    return (
        <>
            <Head title="Manajemen Pelanggan" />
            <div className="flex flex-col gap-6 p-4 md:p-6">
                {/* Header & Toolbar */}
                <div className="flex flex-col justify-between gap-4 sm:flex-row sm:items-center">
                    <Heading
                        title="Pelanggan"
                        description="Kelola buku kontak, perangkat terdaftar, dan riwayat transaksi pelanggan."
                    />
                    {canManageCustomers && (
                        <div className="flex flex-wrap items-center gap-2">
                            <Button
                                type="button"
                                variant="outline"
                                size="sm"
                                onClick={handleExportExcel}
                            >
                                <Download className="mr-2 h-4 w-4" />
                                Export Excel
                            </Button>
                            <Button type="button" size="sm" onClick={handleCreate}>
                                <Plus className="mr-2 h-4 w-4" />
                                Tambah Pelanggan
                            </Button>
                        </div>
                    )}
                </div>

                {/* 4 KPI Cards */}
                <div className="grid gap-4 sm:grid-cols-2 lg:grid-cols-4">
                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Total Pelanggan
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-blue-100 text-blue-600 dark:bg-blue-950/50 dark:text-blue-400">
                                <Users className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.total_customers.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Pelanggan aktif dalam database
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Baru Bulan Ini
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-emerald-100 text-emerald-600 dark:bg-emerald-950/50 dark:text-emerald-400">
                                <UserPlus className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-emerald-600 dark:text-emerald-400">
                                +{summary.new_this_month.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Pelanggan baru terdaftar bulan ini
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Pelanggan Loyal
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-amber-100 text-amber-600 dark:bg-amber-950/50 dark:text-amber-400">
                                <Star className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold text-amber-600 dark:text-amber-400">
                                {summary.loyal_customers.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Repeat servis minimal 2 kali
                            </p>
                        </CardContent>
                    </Card>

                    <Card>
                        <CardHeader className="flex flex-row items-center justify-between space-y-0 pb-2">
                            <CardTitle className="text-xs font-medium uppercase tracking-wider text-muted-foreground">
                                Perangkat Terdaftar
                            </CardTitle>
                            <div className="flex h-8 w-8 items-center justify-center rounded-lg bg-indigo-100 text-indigo-600 dark:bg-indigo-950/50 dark:text-indigo-400">
                                <Laptop className="h-4 w-4" />
                            </div>
                        </CardHeader>
                        <CardContent>
                            <div className="font-mono text-2xl font-bold">
                                {summary.total_devices.toLocaleString('id-ID')}
                            </div>
                            <p className="mt-1 text-xs text-muted-foreground">
                                Total unit laptop/PC tercatat
                            </p>
                        </CardContent>
                    </Card>
                </div>

                {/* Filter & Sorting Bar */}
                <CustomerFilters filters={filters} />

                {/* Data Table */}
                <div className="overflow-hidden rounded-xl border bg-card shadow-sm">
                    <CustomerTable
                        customers={customers}
                        onViewDetail={(cust) => setDetailTarget(cust)}
                        onEdit={handleEdit}
                    />
                </div>
            </div>

            {/* Modals */}
            <CustomerFormModal
                open={formOpen}
                onOpenChange={setFormOpen}
                customer={editTarget}
            />

            <CustomerDetailModal
                open={Boolean(detailTarget)}
                onOpenChange={(open) => !open && setDetailTarget(null)}
                customer={detailTarget}
                onEdit={handleEdit}
            />
        </>
    );
}

CustomersList.layout = (page: React.ReactNode) => (
    <AppLayout breadcrumbs={[{ title: 'Pelanggan', href: '/customers' }]}>
        {page}
    </AppLayout>
);
