import type { InertiaLinkProps } from '@inertiajs/react';
import type { LucideIcon } from 'lucide-react';

export type BreadcrumbItem = {
    title: string;
    href: NonNullable<InertiaLinkProps['href']>;
};

export type NavItem = {
    title: string;
    items?: NavItem[];
    href: NonNullable<InertiaLinkProps['href']>;
    icon?: LucideIcon | null;
    roles?: string[];
    permission?: string | string[];
    isActive?: boolean;
};
