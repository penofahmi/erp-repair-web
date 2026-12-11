import type { GlobalPageProps, PaginatedData } from './global';

export type TrashCategoryType = 'pegawai' | 'servis' | 'customer' | 'product' | 'sparepart';

export interface TrashItem {
    id: number;
    type: TrashCategoryType;
    category_label: string;
    data_info: string;
    deleted_at: string;
}

export interface TrashSummary {
    total: number;
    pegawai: number;
    customer: number;
    servis: number;
    product: number;
    sparepart: number;
}

export interface TrashPageProps extends GlobalPageProps {
    trashItems: PaginatedData<TrashItem>;
    summary: TrashSummary;
    filters: {
        search: string | null;
        type: string | null;
        per_page: string | null;
    };
}
