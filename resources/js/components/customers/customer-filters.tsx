import { router } from '@inertiajs/react';
import { FilterX, Search } from 'lucide-react';
import { useState } from 'react';
import { useDebouncedCallback } from 'use-debounce';

import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import type { CustomersPageProps } from '@/types/customer';

interface CustomerFiltersProps {
    filters: CustomersPageProps['filters'];
}

export function CustomerFilters({ filters }: CustomerFiltersProps) {
    const [search, setSearch] = useState(filters.search ?? '');
    const [segment, setSegment] = useState(filters.segment ?? 'all');
    const [sort, setSort] = useState(filters.sort ?? 'latest');

    const applyFilters = (next: { search: string; segment: string; sort: string }) => {
        const query: Record<string, string> = {};

        if (next.search) query.search = next.search;
        if (next.segment && next.segment !== 'all') query.segment = next.segment;
        if (next.sort && next.sort !== 'latest') query.sort = next.sort;

        if (typeof window !== 'undefined') {
            const perPage = new URLSearchParams(window.location.search).get('per_page');
            if (perPage && perPage !== '10') query.per_page = perPage;
        }

        router.get('/customers', query, {
            preserveState: true,
            preserveScroll: true,
            replace: true,
        });
    };

    const handleSearchDebounce = useDebouncedCallback((val: string) => {
        applyFilters({ search: val, segment, sort });
    }, 350);

    const handleSegmentChange = (val: string) => {
        setSegment(val);
        applyFilters({ search, segment: val, sort });
    };

    const handleSortChange = (val: string) => {
        setSort(val);
        applyFilters({ search, segment, sort: val });
    };

    const resetFilters = () => {
        setSearch('');
        setSegment('all');
        setSort('latest');
        router.get('/customers', {}, { preserveState: true, replace: true });
    };

    const isFiltered = Boolean(search || segment !== 'all' || sort !== 'latest');

    return (
        <div className="flex flex-col gap-3 sm:flex-row sm:flex-wrap sm:items-center">
            <div className="relative w-full sm:w-80">
                <Search className="absolute top-2.5 left-3 h-4 w-4 text-muted-foreground" />
                <Input
                    placeholder="Cari nama, nomor HP, atau alamat..."
                    className="bg-background pl-9"
                    value={search}
                    onChange={(e) => {
                        setSearch(e.target.value);
                        handleSearchDebounce(e.target.value);
                    }}
                />
            </div>

            <Select value={segment} onValueChange={handleSegmentChange}>
                <SelectTrigger className="w-full bg-background sm:w-[200px]">
                    <SelectValue placeholder="Segmen Pelanggan" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="all">Semua Segmen</SelectItem>
                    <SelectItem value="loyal">Pelanggan Loyal</SelectItem>
                    <SelectItem value="has_service">Pernah Servis</SelectItem>
                    <SelectItem value="no_service">Belum Pernah Servis</SelectItem>
                    <SelectItem value="has_pos">Pernah Belanja POS</SelectItem>
                </SelectContent>
            </Select>

            <Select value={sort} onValueChange={handleSortChange}>
                <SelectTrigger className="w-full bg-background sm:w-[190px]">
                    <SelectValue placeholder="Urutkan" />
                </SelectTrigger>
                <SelectContent>
                    <SelectItem value="latest">Terbaru Terdaftar</SelectItem>
                    <SelectItem value="most_services">Paling Sering Servis</SelectItem>
                    <SelectItem value="last_visit">Kunjungan Terakhir</SelectItem>
                    <SelectItem value="name_asc">Nama A–Z</SelectItem>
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
