import { router } from '@inertiajs/react';
import { FilterX, Search } from 'lucide-react';
import { useEffect, useState } from 'react';
import { useDebouncedCallback } from 'use-debounce';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from '@/components/ui/select';
import type { TrashPageProps } from '@/types/trash';

export function TrashFilters({
    filters,
}: {
    filters: TrashPageProps['filters'];
}) {
    const [filterState, setFilterState] = useState({
        search: filters.search ?? '',
        type: filters.type ?? 'all',
    });

    // Sinkronkan state ketika filter berubah dari klik kartu KPI
    useEffect(() => {
        setFilterState({
            search: filters.search ?? '',
            type: filters.type ?? 'all',
        });
    }, [filters.search, filters.type]);

    const applyFilters = (newFilters: typeof filterState) => {
        const query: Record<string, string> = {};

        if (newFilters.search) query.search = newFilters.search;
        if (newFilters.type !== 'all') query.type = newFilters.type;
        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }

        router.get('/sampah', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((value: string) => {
        applyFilters({ ...filterState, search: value });
    }, 350);

    const handleFilterChange = (
        key: keyof typeof filterState,
        value: string,
    ) => {
        const newFilters = { ...filterState, [key]: value };
        setFilterState(newFilters);
        applyFilters(newFilters);
    };

    const resetFilters = () => {
        const defaultFilters = { search: '', type: 'all' };
        setFilterState(defaultFilters);
        router.get('/sampah', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(filterState.search || filterState.type !== 'all');

    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-80">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <Input
                    placeholder="Cari nama, no. nota, SKU, atau no. HP..."
                    className="bg-background pl-9"
                    value={filterState.search}
                    onChange={(e) => {
                        setFilterState((prev) => ({
                            ...prev,
                            search: e.target.value,
                        }));
                        handleSearchDebounce(e.target.value);
                    }}
                />
            </div>

            <Select
                value={filterState.type}
                onValueChange={(val) => handleFilterChange('type', val)}
            >
                <SelectTrigger className="w-full bg-background sm:w-[190px]">
                    <SelectValue placeholder="Semua Kategori" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Semua Kategori</SelectItem>
                    <SelectItem value="pegawai">Pegawai</SelectItem>
                    <SelectItem value="customer">Pelanggan</SelectItem>
                    <SelectItem value="servis">Pesanan Servis</SelectItem>
                    <SelectItem value="product">Produk Laptop</SelectItem>
                    <SelectItem value="sparepart">Sparepart</SelectItem>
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
    );
}
