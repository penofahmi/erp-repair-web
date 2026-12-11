import type { GlobalPageProps, PaginatedData } from './global';
import type { Product } from './product';

export type TradeInDispositionValue = 'catalog_ready' | 'inspection' | 'cannibal';

export interface TradeInCatalogVariantOption {
    id: number;
    label: string;
    specs: string;
    selling_price: number;
    stock_qty: number;
}

export interface TradeInCatalogOption {
    id: number;
    name: string;
    brand: string | null;
    warranty_days: number;
    variants: TradeInCatalogVariantOption[];
}

export interface TradeIn {
    id: number;
    purchase_number: string;
    customer_id: number | null;
    item_name: string;
    brand?: string | null;
    serial_number?: string | null;
    specification_summary: string | null;
    condition_notes?: string | null;
    purchase_price: number;
    disposition: TradeInDispositionValue;
    disposition_label: string;
    is_promoted: boolean;
    catalog_product?: {
        id: number;
        name: string;
        slug: string;
        status: string;
        is_deleted?: boolean;
    } | null;
    catalog_variant?: {
        id: number;
        label: string;
        specs: string;
        selling_price: number;
        stock_qty: number;
    } | null;
    payment_method?: 'cash' | 'transfer' | 'qris' | string;
    user_name?: string;
    created_at: string;
    customer?: {
        id: number;
        name: string;
        phone: string | null;
    } | null;
}

export interface TradeInSummary {
    total_count: number;
    month_expense: number;
    filtered_expense: number;
    catalog_count: number;
    inspection_count: number;
    cannibal_count: number;
}

export interface TradeInPageProps extends GlobalPageProps {
    tradeIns: PaginatedData<TradeIn>;
    catalogOptions: TradeInCatalogOption[];
    summary: TradeInSummary;
    filters: {
        search: string | null;
        payment_method?: string | null;
        disposition?: string | null;
        date_from?: string | null;
        date_to?: string | null;
        per_page?: string | null;
    };
}

export interface OnlineBooking {
    id: number;
    booking_number: string;
    customer_name: string;
    customer_phone: string;
    product_id: number | null;
    status: 'pending' | 'confirmed' | 'success' | 'cancelled';
    status_label?: string;
    is_expired?: boolean;
    expires_at: string | null;
    expires_at_formatted?: string;
    created_at: string;
    created_at_formatted?: string;
    product?: Pick<Product, 'id' | 'name' | 'brand' | 'selling_price' | 'status' | 'image_path'> | null;
}

export interface OnlineBookingSummary {
    pending_count: number;
    confirmed_count: number;
    success_count: number;
    cancelled_count: number;
}

export interface OnlineBookingPageProps extends GlobalPageProps {
    bookings: PaginatedData<OnlineBooking>;
    summary: OnlineBookingSummary;
    filters: {
        search: string | null;
        status?: string | null;
        per_page?: string | null;
    };
}
