import { Link } from '@inertiajs/react';
import { ArrowRight, Bookmark, Columns3, PlusCircle, ShoppingCart, Wallet } from 'lucide-react';
import { usePermission } from '@/hooks/use-permission';

export function QuickActions() {
    const { can } = usePermission();

    const actions = [
        {
            label: 'Antrean Servis',
            sub: 'Terima / kelola nota',
            href: '/services',
            icon: PlusCircle,
            iconClass: 'bg-blue-100 text-blue-600 dark:bg-blue-950/60 dark:text-blue-400',
            show: can('services.view'),
        },
        {
            label: 'Kanban Teknisi',
            sub: 'Papan progres bengkel',
            href: '/kanban',
            icon: Columns3,
            iconClass: 'bg-purple-100 text-purple-600 dark:bg-purple-950/60 dark:text-purple-400',
            show: can('services.view'),
        },
        {
            label: 'Penjualan',
            sub: 'Jual laptop & sparepart',
            href: '/sales/pos',
            icon: ShoppingCart,
            iconClass: 'bg-emerald-100 text-emerald-600 dark:bg-emerald-950/60 dark:text-emerald-400',
            show: can('sales.pos'),
        },
        {
            label: 'Arus Kas',
            sub: 'Catat kas & cek laci',
            href: '/finance/cashflow',
            icon: Wallet,
            iconClass: 'bg-amber-100 text-amber-600 dark:bg-amber-950/60 dark:text-amber-400',
            show: can('finance.cashflow.view'),
        },
        {
            label: 'Pesanan Daring',
            sub: 'Cek booking katalog',
            href: '/sales/online',
            icon: Bookmark,
            iconClass: 'bg-rose-100 text-rose-600 dark:bg-rose-950/60 dark:text-rose-400',
            show: can('sales.online_booking'),
        },
    ].filter((item) => item.show);

    if (actions.length === 0) {
        return null;
    }

    return (
        <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 lg:grid-cols-5">
            {actions.map((item) => {
                const Icon = item.icon;
                return (
                    <Link
                        key={item.href}
                        href={item.href}
                        className="group flex items-center justify-between gap-2 rounded-xl border bg-card p-3 shadow-2xs transition-all hover:border-primary/40 hover:bg-muted/30"
                    >
                        <div className="flex min-w-0 items-center gap-2.5">
                            <div
                                className={`flex h-9 w-9 shrink-0 items-center justify-center rounded-lg ${item.iconClass}`}
                            >
                                <Icon className="h-4 w-4" />
                            </div>
                            <div className="min-w-0">
                                <p className="truncate text-xs font-semibold text-foreground sm:text-sm">
                                    {item.label}
                                </p>
                                <p className="truncate text-xs text-muted-foreground">
                                    {item.sub}
                                </p>
                            </div>
                        </div>
                        <ArrowRight className="h-3.5 w-3.5 shrink-0 text-muted-foreground transition-transform group-hover:translate-x-0.5 group-hover:text-primary" />
                    </Link>
                );
            })}
        </div>
    );
}
