import type { Customer } from './customer';
import type { PaginatedData } from './global';

export interface ChatLog {
    id: number;
    sender_name: string;
    phone: string;
    message: string;
    final_intent: string | null;
    handling_status: string | null;
    svm_confidence_score: number | null;
    is_svm_successful: boolean;
    direction: 'inbound' | 'outbound';
    resolved_by: 'system' | 'nlp_model' | 'llm_model' | 'human' | string | null;
    llm_prompt_tokens?: number | null;
    llm_completion_tokens?: number | null;
    created_at: string;
    updated_at: string;
    customer?: Customer;
    service_order?: {
        id: number;
        order_number: string;
        status?: string;
    } | null;
}

export interface ActivityLogItem {
    id: number;
    user_id: number | null;
    user_name: string;
    user_role: string | null;
    module: string;
    module_label: string;
    action: string;
    severity: 'info' | 'warning' | 'danger' | string;
    description: string;
    subject_type: string | null;
    subject_id: number | null;
    properties: Record<string, unknown> | null;
    ip_address: string | null;
    user_agent: string | null;
    created_at: string | null;
    created_at_formatted: string;
}

export interface LogsPageProps {
    activeTab: 'ai' | 'activity';
    logs: PaginatedData<ChatLog>;
    filters: {
        search?: string;
        intent?: string;
        status?: string;
        direction?: string;
        resolver?: string;
        date_from?: string;
        date_to?: string;
        per_page?: string;
    };
    intentStats: Array<{ name: string; value: number }>;
    sourceStats: Array<{ name: string; value: number }>;
    academicMetrics: {
        avgConfidence: number;
        savedTokens: number;
        autonomyRate: number;
        totalInbound: number;
    };
    activityLogs: PaginatedData<ActivityLogItem>;
    activitySummary: {
        total_today: number;
        total_7d: number;
        sensitive_count: number;
        active_users_today: number;
    };
    activityFilters: {
        activity_search?: string;
        activity_module?: string;
        activity_severity?: string;
        activity_user?: string;
        activity_date_from?: string;
        activity_date_to?: string;
    };
    activityOptions: {
        modules: Array<{ value: string; label: string }>;
        users: Array<{ id: number; name: string }>;
    };
}
