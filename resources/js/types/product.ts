import type { GlobalPageProps, PaginatedData } from './global';

export interface ProductImageItem {
    id: number;
    image_path: string;
    url: string;
    caption: string | null;
    sort_order: number;
    is_primary: boolean;
}

export interface ProductVariantItem {
    id: number;
    label: string | null;
    display_label: string;
    specs: string;
    processor: string | null;
    ram: string | null;
    storage: string | null;
    vga: string | null;
    condition_notes: string | null;
    purchase_price: string | null;
    selling_price: string;
    stock_qty: number;
    booked_qty: number;
    sold_qty: number;
    status: 'ready' | 'booked' | 'sold';
    sort_order: number;
}

export interface Product {
    id: number;
    slug: string;
    name: string;
    brand: string | null;
    processor: string | null;
    ram: string | null;
    storage: string | null;
    vga: string | null;
    condition_notes: string | null;
    purchase_price: string | null;
    selling_price: string;
    min_selling_price?: number;
    max_selling_price?: number;
    min_purchase_price?: number | null;
    max_purchase_price?: number | null;
    image_path: string | null;
    images?: ProductImageItem[];
    warranty_days: number;
    stock_qty?: number;
    booked_qty?: number;
    sold_qty?: number;
    variants_count?: number;
    variants?: ProductVariantItem[];
    status: 'ready' | 'booked' | 'sold';
}

export interface ProductSummary {
    total_models?: number;
    total_units: number;
    ready_count: number;
    booked_count: number;
    sold_count: number;
    ready_asset_value: number | null;
}

export interface ProductPageProps extends GlobalPageProps {
    products: PaginatedData<Product>;
    summary: ProductSummary;
    filters: {
        search: string | null;
        filter_status: string | null;
        per_page: string | null;
    };
}
