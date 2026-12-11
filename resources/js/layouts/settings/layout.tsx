import { Link } from '@inertiajs/react';
import { Palette, ShieldCheck, User } from 'lucide-react';
import type { PropsWithChildren } from 'react';
import { Button } from '@/components/ui/button';
import Heading from '@/components/ui/heading';
import { Separator } from '@/components/ui/separator';
import { useAppSettings } from '@/hooks/use-app-settings';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { cn, toUrl } from '@/lib/utils';
import { edit as editAppearance } from '@/routes/appearance';
import { edit } from '@/routes/profile';
import { edit as editSecurity } from '@/routes/security';
import type { NavItem } from '@/types';

export default function SettingsLayout({ children }: PropsWithChildren) {
    const { isCurrentOrParentUrl } = useCurrentUrl();
    const { t } = useAppSettings();

    const sidebarNavItems: NavItem[] = [
        {
            title: t('settings.profile', 'Profil'),
            href: edit(),
            icon: User,
        },
        {
            title: t('settings.security', 'Keamanan'),
            href: editSecurity(),
            icon: ShieldCheck,
        },
        {
            title: t('settings.appearance', 'Tampilan & Bahasa'),
            href: editAppearance(),
            icon: Palette,
        },
    ];

    return (
        <div className="px-4 py-6 md:px-6">
            <Heading
                className="mb-6"
                title={t('settings.title', 'Pengaturan Akun')}
                description={t(
                    'settings.description',
                    'Kelola profil, keamanan akun, dan tampilan pribadi.',
                )}
            />

            <div className="flex flex-col lg:flex-row lg:space-x-12">
                <aside className="w-full max-w-xl lg:w-52">
                    <nav className="flex flex-col space-y-1 space-x-0" aria-label="Account Settings">
                        {sidebarNavItems.map((item, index) => (
                            <Button
                                key={`${toUrl(item.href)}-${index}`}
                                size="sm"
                                variant="ghost"
                                asChild
                                className={cn('w-full justify-start gap-2', {
                                    'bg-muted font-medium': isCurrentOrParentUrl(item.href),
                                })}
                            >
                                <Link href={item.href}>
                                    {item.icon && <item.icon className="h-4 w-4 text-muted-foreground" />}
                                    {item.title}
                                </Link>
                            </Button>
                        ))}
                    </nav>
                </aside>

                <Separator className="my-6 lg:hidden" />

                <div className="flex-1 lg:max-w-full">
                    <section className="space-y-12">{children}</section>
                </div>
            </div>
        </div>
    );
}
