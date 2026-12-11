import { Link } from '@inertiajs/react';
import {
    Activity,
    BadgeCheck,
    CircleDollarSign,
    Clock4,
    LayoutDashboard,
    MessageSquare,
    Package,
    Settings,
    ShoppingCart,
    Trash2,
    UserRoundCog,
    Users,
    Wrench,
} from 'lucide-react';
import AppLogo from '@/components/app-logo';
import { NavMain } from '@/components/dashboard/nav-main';
import { NavUser } from '@/components/dashboard/nav-user';
import {
    Sidebar,
    SidebarContent,
    SidebarFooter,
    SidebarHeader,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarSeparator,
} from '@/components/ui/sidebar';
import { useAppSettings } from '@/hooks/use-app-settings';
import { usePermission } from '@/hooks/use-permission';
import { index as storeSettingsIndex } from '@/routes/settings/store';
import { index as systemSettingsIndex } from '@/routes/settings/system';
import type { NavItem } from '@/types';

interface NavGroupConfig {
    id: string;
    label?: string;
    items: NavItem[];
}

export function AppSidebar() {
    const { canAny } = usePermission();
    const { t } = useAppSettings();

    const navGroups: NavGroupConfig[] = [
        {
            id: 'overview',
            items: [
                {
                    title: t('nav.dashboard', 'Dashboard'),
                    href: '/dashboard',
                    icon: LayoutDashboard,
                    permission: 'dashboard.view',
                },
            ],
        },
        {
            id: 'operations',
            label: t('nav.group.operations', 'Operasional'),
            items: [
                {
                    title: t('nav.transactions', 'Kasir'),
                    href: '#',
                    icon: ShoppingCart,
                    permission: ['sales.pos', 'sales.trade_in', 'sales.online_booking'],
                    items: [
                        {
                            title: t('nav.pos', 'Penjualan'),
                            href: '/sales/pos',
                            permission: 'sales.pos',
                        },
                        {
                            title: t('nav.trade_in', 'Pembelian Bekas'),
                            href: '/sales/trade-in',
                            permission: 'sales.trade_in',
                        },
                        {
                            title: t('nav.online_booking', 'Pesanan Daring'),
                            href: '/sales/online',
                            permission: 'sales.online_booking',
                        },
                    ],
                },
                {
                    title: t('nav.services', 'Layanan Servis'),
                    href: '/services',
                    icon: Wrench,
                    permission: 'services.view',
                    items: [
                        {
                            title: t('nav.service_queue', 'Daftar Antrean'),
                            href: '/services',
                            permission: 'services.view',
                        },
                        {
                            title: t('nav.kanban', 'Kanban Board'),
                            href: '/kanban',
                            permission: 'services.view',
                        },
                    ],
                },
                {
                    title: t('nav.warranties', 'Garansi'),
                    href: '/garansi',
                    icon: BadgeCheck,
                    permission: 'warranties.view',
                },
                {
                    title: t('nav.inventory', 'Stok & Inventaris'),
                    href: '#',
                    icon: Package,
                    permission: [
                        'inventory.products.view',
                        'inventory.spareparts.view',
                        'inventory.procurement',
                    ],
                    items: [
                        {
                            title: t('nav.products', 'Katalog Produk'),
                            href: '/inventory/products',
                            permission: 'inventory.products.view',
                        },
                        {
                            title: t('nav.spareparts', 'Data Sparepart'),
                            href: '/inventory/spareparts',
                            permission: 'inventory.spareparts.view',
                        },
                        {
                            title: t('nav.procurement', 'Pengadaan Barang'),
                            href: '/inventory/procurement',
                            permission: 'inventory.procurement',
                        },
                    ],
                },
                {
                    title: t('nav.customers', 'Pelanggan'),
                    href: '/customers',
                    icon: Users,
                    permission: 'customers.view',
                },
                {
                    title: t('nav.finance', 'Keuangan'),
                    href: '#',
                    icon: CircleDollarSign,
                    permission: ['finance.cashflow.view', 'finance.profit_loss'],
                    items: [
                        {
                            title: t('nav.cashflow', 'Arus Kas Harian'),
                            href: '/finance/cashflow',
                            permission: 'finance.cashflow.view',
                        },
                        {
                            title: t('nav.profit_loss', 'Laporan Laba Rugi'),
                            href: '/finance/profit-loss',
                            permission: 'finance.profit_loss',
                        },
                    ],
                },
            ],
        },
        {
            id: 'team',
            label: t('nav.group.team', 'Tim'),
            items: [
                {
                    title: t('nav.hr_attendance', 'Absensi & Kehadiran'),
                    href: '#',
                    icon: Clock4,
                    permission: ['attendance.self', 'attendance.view_all', 'attendance.settings'],
                    items: [
                        {
                            title: t('nav.my_attendance', 'Absensi Harian'),
                            href: '/attendance',
                            permission: 'attendance.self',
                        },
                        {
                            title: t('nav.attendance_monitor', 'Monitoring Absensi'),
                            href: '/attendance/monitor',
                            permission: 'attendance.view_all',
                        },
                        {
                            title: t('nav.attendance_settings', 'Kebijakan Absensi'),
                            href: '/attendance/settings',
                            permission: 'attendance.settings',
                        },
                    ],
                },
                {
                    title: t('nav.staff', 'Pegawai'),
                    href: '/pegawai',
                    icon: UserRoundCog,
                    permission: 'staff.manage',
                },
            ],
        },
        {
            id: 'system',
            label: t('nav.group.system', 'Sistem'),
            items: [
                {
                    title: t('nav.testimonials', 'Testimoni'),
                    href: '/testimonials',
                    icon: MessageSquare,
                    permission: 'testimonials.manage',
                },
                {
                    title: t('nav.logs', 'Log Sistem'),
                    href: '/logs',
                    icon: Activity,
                    permission: 'logs.view',
                },
                {
                    title: t('nav.trash', 'Arsip Data'),
                    href: '/sampah',
                    icon: Trash2,
                    permission: 'trash.manage',
                },
                {
                    title: t('nav.group.settings', 'Pengaturan'),
                    href: '#',
                    icon: Settings,
                    permission: ['settings.store', 'settings.system', 'roles.manage', 'wa.config'],
                    items: [
                        {
                            title: t('nav.store_settings', 'Pengaturan Toko'),
                            href: storeSettingsIndex(),
                            permission: 'settings.store',
                        },
                        {
                            title: t('nav.system_settings', 'Sistem & Regional'),
                            href: systemSettingsIndex(),
                            permission: 'settings.system',
                        },
                        {
                            title: t('nav.roles', 'Role & Hak Akses'),
                            href: '/roles',
                            permission: 'roles.manage',
                        },
                        {
                            title: t('nav.wa_config', 'Integrasi WhatsApp'),
                            href: '/config/wa',
                            permission: 'wa.config',
                        },
                    ],
                },
            ],
        },
    ];

    const canAccessItem = (item: NavItem) => {
        if (!item.permission) {
            return true;
        }

        return canAny(item.permission);
    };

    const filterNav = (items: NavItem[]) =>
        items
            .filter(canAccessItem)
            .map((item) => ({
                ...item,
                items: item.items ? item.items.filter(canAccessItem) : undefined,
            }))
            .filter((item) => !item.items || item.items.length > 0);

    const filteredGroups = navGroups
        .map((group) => ({
            ...group,
            items: filterNav(group.items),
        }))
        .filter((group) => group.items.length > 0);

    const resolveLogoHref = (): string => {
        if (canAny('dashboard.view')) {
            return '/dashboard';
        }
        const allItems = filteredGroups.flatMap((group) => group.items);
        for (const item of allItems) {
            if (item.items && item.items.length > 0 && typeof item.items[0].href === 'string') {
                return item.items[0].href;
            }
            if (typeof item.href === 'string' && item.href !== '#') {
                return item.href;
            }
        }

        return '/settings/profile';
    };

    const logoHref = resolveLogoHref();

    return (
        <Sidebar collapsible="icon" variant="inset">
            <SidebarHeader>
                <SidebarMenu>
                    <SidebarMenuItem>
                        <SidebarMenuButton size="lg" asChild>
                            <Link href={logoHref} prefetch>
                                <AppLogo />
                            </Link>
                        </SidebarMenuButton>
                    </SidebarMenuItem>
                </SidebarMenu>
            </SidebarHeader>

            <SidebarContent className="gap-1">
                {filteredGroups.map((group) => (
                    <NavMain key={group.id} label={group.label} items={group.items} />
                ))}
            </SidebarContent>

            <SidebarFooter>
                <SidebarSeparator className="mx-0" />
                <NavUser />
            </SidebarFooter>
        </Sidebar>
    );
}
