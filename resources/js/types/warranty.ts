import type { GlobalPageProps, PaginatedData } from './global';

export type WarrantySourceType = 'service' | 'pos';
export type WarrantyActionType = 'claim' | 'refund' | 'void' | 'extend' | 'reactivate';

export interface WarrantyPosItem {
    name: string;
    quantity: number;
    subtotal: number;
    type: 'product' | 'sparepart';
}

export interface WarrantyClaimedOrder {
    id: number;
    order_number: string;
    status: string;
    status_label: string;
    created_at: string;
}

export interface WarrantyListItem {
    id: number;
    warranty_code: string;
    source_type: WarrantySourceType;
    service_order_id?: number | null;
    pos_transaction_id?: number | null;
    order_number: string;
    customer_name: string;
    customer_phone: string;
    device_name: string;
    device_serial?: string | null;
    service_complaint?: string | null;
    pos_items?: WarrantyPosItem[];
    start_date: string;
    end_date: string;
    start_date_raw?: string;
    end_date_raw?: string;
    duration_days?: number;
    days_remaining: number;
    status: 'active' | 'expired' | 'claimed' | 'void';
    raw_status?: string;
    claim_count: number;
    notes: string | null;
    refundable_amount?: number;
    claimed_orders?: WarrantyClaimedOrder[];
}

export type PaginatedWarranties = PaginatedData<WarrantyListItem>;

export interface WarrantySummary {
    all_count: number;
    service_count: number;
    pos_count: number;
    active_count: number;
    expiring_soon_count: number;
    claimed_count: number;
    expired_or_void_count: number;
}

export interface WarrantyIndexProps extends GlobalPageProps {
    warranties: PaginatedWarranties;
    summary: WarrantySummary;
    filters: {
        search: string;
        source: 'all' | 'service' | 'pos';
        status: string;
        sort: 'latest' | 'expiring_soon' | 'most_claimed';
        per_page: string | number;
    };
}
