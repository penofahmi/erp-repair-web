import { GlobalChatWidget } from '@/components/services/global-chat-widget';
import { useSyncAppTheme } from '@/hooks/use-app-settings';
import { useFlashToast } from '@/hooks/use-flash-toast';
import { usePermission } from '@/hooks/use-permission';
import AppLayoutTemplate from '@/layouts/app/app-sidebar-layout';
import type { BreadcrumbItem } from '@/types';

export default function AppLayout({
    breadcrumbs = [],
    children,
}: {
    breadcrumbs?: BreadcrumbItem[];
    children: React.ReactNode;
}) {
    useFlashToast();
    useSyncAppTheme();
    const { can } = usePermission();

    return (
        <AppLayoutTemplate breadcrumbs={breadcrumbs}>
            {children}
            {can('chat.manage') && <GlobalChatWidget />}
        </AppLayoutTemplate>
    );
}
