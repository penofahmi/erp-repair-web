import { Link } from '@inertiajs/react';
import { ChevronRight } from 'lucide-react';
import {
    Collapsible,
    CollapsibleContent,
    CollapsibleTrigger,
} from '@/components/ui/collapsible';
import {
    DropdownMenu,
    DropdownMenuContent,
    DropdownMenuItem,
    DropdownMenuLabel,
    DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu';
import {
    SidebarGroup,
    SidebarGroupLabel,
    SidebarMenu,
    SidebarMenuButton,
    SidebarMenuItem,
    SidebarMenuSub,
    SidebarMenuSubButton,
    SidebarMenuSubItem,
    useSidebar,
} from '@/components/ui/sidebar';
import { useCurrentUrl } from '@/hooks/use-current-url';
import { toUrl } from '@/lib/utils';
import type { NavItem } from '@/types';

function matchesNavPath(currentUrl: string, href: NavItem['href']): boolean {
    const target = toUrl(href);
    if (!target || target === '#') {
        return false;
    }

    return currentUrl === target || currentUrl.startsWith(`${target}/`);
}

function getActiveSubHref(currentUrl: string, subItems: NavItem[]): string | null {
    let bestMatch: string | null = null;

    for (const subItem of subItems) {
        const target = toUrl(subItem.href);
        if (!target || target === '#') {
            continue;
        }

        if (currentUrl === target) {
            return target;
        }

        if (
            currentUrl.startsWith(`${target}/`) &&
            (!bestMatch || target.length > bestMatch.length)
        ) {
            bestMatch = target;
        }
    }

    return bestMatch;
}

export function NavMain({
    items = [],
    label,
}: {
    items: NavItem[];
    label?: string;
}) {
    const { currentUrl } = useCurrentUrl();
    const { state, isMobile } = useSidebar();

    if (items.length === 0) {
        return null;
    }

    return (
        <SidebarGroup className="px-2 py-1">
            {label && (
                <SidebarGroupLabel className="text-[11px] font-semibold tracking-wider uppercase text-sidebar-foreground/60">
                    {label}
                </SidebarGroupLabel>
            )}
            <SidebarMenu>
                {items.map((item) => {
                    const hasChildren = item.items && item.items.length > 0;

                    if (hasChildren && item.items) {
                        const activeSubHref = getActiveSubHref(currentUrl, item.items);
                        const hasActiveChild = activeSubHref !== null;

                        if (state === 'collapsed' && !isMobile) {
                            return (
                                <SidebarMenuItem key={item.title}>
                                    <DropdownMenu>
                                        <DropdownMenuTrigger asChild>
                                            <SidebarMenuButton
                                                tooltip={item.title}
                                                isActive={hasActiveChild}
                                            >
                                                {item.icon && <item.icon />}
                                                <span>{item.title}</span>
                                                <ChevronRight className="ml-auto" />
                                            </SidebarMenuButton>
                                        </DropdownMenuTrigger>
                                        <DropdownMenuContent
                                            side="right"
                                            align="start"
                                            sideOffset={16}
                                            className="min-w-48"
                                        >
                                            <DropdownMenuLabel className="text-xs text-muted-foreground">
                                                {item.title}
                                            </DropdownMenuLabel>
                                            {item.items.map((subItem) => {
                                                const isSubActive =
                                                    toUrl(subItem.href) === activeSubHref;

                                                return (
                                                    <DropdownMenuItem
                                                        asChild
                                                        key={subItem.title}
                                                        className={
                                                            isSubActive
                                                                ? 'bg-accent font-medium'
                                                                : ''
                                                        }
                                                    >
                                                        <Link
                                                            href={subItem.href}
                                                            className="w-full cursor-pointer"
                                                        >
                                                            {subItem.title}
                                                        </Link>
                                                    </DropdownMenuItem>
                                                );
                                            })}
                                        </DropdownMenuContent>
                                    </DropdownMenu>
                                </SidebarMenuItem>
                            );
                        }

                        return (
                            <Collapsible
                                key={item.title}
                                asChild
                                defaultOpen={item.isActive || hasActiveChild}
                                className="group/collapsible"
                            >
                                <SidebarMenuItem>
                                    <CollapsibleTrigger asChild>
                                        <SidebarMenuButton
                                            tooltip={item.title}
                                            isActive={hasActiveChild}
                                        >
                                            {item.icon && <item.icon />}
                                            <span>{item.title}</span>
                                            <ChevronRight className="ml-auto transition-transform duration-200 group-data-[state=open]/collapsible:rotate-90" />
                                        </SidebarMenuButton>
                                    </CollapsibleTrigger>
                                    <CollapsibleContent>
                                        <SidebarMenuSub>
                                            {item.items.map((subItem) => (
                                                <SidebarMenuSubItem key={subItem.title}>
                                                    <SidebarMenuSubButton
                                                        asChild
                                                        isActive={
                                                            toUrl(subItem.href) === activeSubHref
                                                        }
                                                    >
                                                        <Link href={subItem.href}>
                                                            <span>{subItem.title}</span>
                                                        </Link>
                                                    </SidebarMenuSubButton>
                                                </SidebarMenuSubItem>
                                            ))}
                                        </SidebarMenuSub>
                                    </CollapsibleContent>
                                </SidebarMenuItem>
                            </Collapsible>
                        );
                    }

                    return (
                        <SidebarMenuItem key={item.title}>
                            <SidebarMenuButton
                                asChild
                                isActive={matchesNavPath(currentUrl, item.href)}
                                tooltip={{ children: item.title }}
                            >
                                <Link href={item.href} prefetch>
                                    {item.icon && <item.icon />}
                                    <span>{item.title}</span>
                                </Link>
                            </SidebarMenuButton>
                        </SidebarMenuItem>
                    );
                })}
            </SidebarMenu>
        </SidebarGroup>
    );
}
