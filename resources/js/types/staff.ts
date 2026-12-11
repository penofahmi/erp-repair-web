import type { GlobalPageProps, PaginatedData } from './global';

export interface Role {
    id: number;
    name: string;
}

export interface Pegawai {
    id: number;
    name: string;
    email: string;
    phone_number: string | null;
    is_active: boolean;
    role: string;
    is_current_user?: boolean;
    handled_services_count?: number;
    created_services_count?: number;
    pos_transactions_count?: number;
    created_at_formatted?: string;
}

export type PaginatedPegawai = PaginatedData<Pegawai>;

export interface PegawaiSummary {
    total_staff: number;
    active_staff: number;
    inactive_staff: number;
    teknisi_count: number;
    pegawai_count: number;
    admin_count: number;
}

export interface PegawaiPageProps extends GlobalPageProps {
    pegawais: PaginatedPegawai;
    roles: Role[];
    summary: PegawaiSummary;
    filters: {
        search: string | null;
        status: string | null;
        role: string | null;
        per_page: string | null;
    };
}
