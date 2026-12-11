import type { GlobalPageProps } from './global';

export interface PosProduct {
    id: number;
    variant_id?: number | null;
    variant_label?: string | null;
    slug: string;
    name: string;
    brand?: string | null;
    selling_price: string;
    stock?: number;
    image_path: string | null;
    ram: string | null;
    storage: string | null;
    processor?: string | null;
    vga?: string | null;
    type: 'product';
}

export interface PosSparepart {
    id: number;
    sku: string | null;
    name: string;
    selling_price: string;
    stock: number;
    is_always_indent?: boolean;
    type: 'sparepart';
}

export interface CartItem {
    id: number;
    variant_id?: number | null;
    type: 'product' | 'sparepart';
    name: string;
    price: number;
    quantity: number;
    maxStock: number;
}

export interface PosReceiptItem {
    name: string;
    quantity: number;
    price: number;
    subtotal: number;
}

export interface PosReceiptWarranty {
    warranty_code: string;
    end_date: string;
}

export interface PosInvoiceData {
    id?: number;
    invoice_number: string;
    date?: string;
    cashier_name?: string;
    customer_name?: string;
    payment_method?: 'cash' | 'transfer' | 'qris' | string;
    total_amount: number;
    discount: number;
    final_amount: number;
    paid_amount: number;
    change: number;
    items: PosReceiptItem[];
    warranties?: PosReceiptWarranty[];
}

export interface PosStoreInfo {
    name: string;
    address: string;
    phone: string;
    logo_path?: string | null;
}

export interface PosPageProps extends GlobalPageProps {
    todayTransactions?: PosInvoiceData[];
    storeInfo?: PosStoreInfo;
}
