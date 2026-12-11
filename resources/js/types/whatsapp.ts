import type { GlobalPageProps } from './global';

export interface WaStatus {
    serverOnline: boolean;
    isConnected: boolean;
    phoneNumber: string | null;
    qrCode: string | null;
    errorMessage: string | null;
    gatewayUrl: string | null;
    hasToken: boolean;
    checkedAt: string;
}

export interface WaMetrics {
    inbound_today: number;
    outbound_today: number;
    bot_resolved_today: number;
    total_messages: number;
}

export interface ConfigWaPageProps extends GlobalPageProps {
    waStatus: WaStatus;
    waMetrics: WaMetrics;
}

