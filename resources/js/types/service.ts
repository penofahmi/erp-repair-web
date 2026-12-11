import type { GlobalPageProps, PaginatedData } from './global';

export type ServiceStatus =
    | 'waiting_checking'
    | 'waiting_approval'
    | 'approved'
    | 'cancelled'
    | 'in_progress'
    | 'completed'
    | 'taken'
    | 'returned';

export interface Device {
    id: number;
    device_type: string;
    brand: string | null;
    model: string | null;
    serial_number: string | null;
}

export interface Customer {
    id: number;
    name: string;
    phone: string;
    devices?: Device[];
}

export interface TechnicianOption {
    id: number;
    name: string;
}

export interface ServiceListItem {
    id: number;
    order_number: string;
    customer_name: string;
    customer_phone: string;
    device_name: string;
    complaint: string;
    send_wa?: boolean;
    status: ServiceStatus | string;
    status_label: string;
    estimated_cost: string | number | null;
    final_cost?: string | number | null;
    down_payment?: string | number | null;
    refund_amount?: string | number | null;
    financials: {
        estimated: string | number | null;
        final: string | number | null;
        dp: string | number | null;
        remaining: number;
        refund?: string | number | null;
        is_paid?: boolean;
    };
    technician_id?: number | null;
    technician_name?: string | null;
    technician_notes?: string | null;
    is_unit_left_at_store: boolean;
    spare_parts?: any[];
    created_at: string;
    created_at_formatted?: string;
    days_in_store?: number;
    device_type?: string | null;
    brand?: string;
    model?: string;
    equipments?: string[];
    payment_method?: string;
    warranty_days?: number;
}

export interface ServiceSummary {
    total_count: number;
    at_store_count: number;
    overdue_count: number;
    counts: {
        all: number;
        waiting_checking: number;
        waiting_approval: number;
        approved: number;
        in_progress: number;
        completed: number;
        taken: number;
        cancelled: number;
        returned: number;
    };
}

export interface ServiceIndexProps extends GlobalPageProps {
    serviceOrders: PaginatedData<ServiceListItem>;
    summary?: ServiceSummary;
    technicians?: TechnicianOption[];
    filters: {
        search: string;
        status: string;
        per_page: string | number;
        date?: string;
        type?: string;
        technician_id?: string;
    };
    available_spare_parts?: any[];
}
