import { usePage } from '@inertiajs/react';

export function formatRoleLabel(roleName?: string | null): string {
    if (!roleName || roleName === '-') {
        return '-';
    }

    switch (roleName) {
        case 'administrator':
            return 'Administrator';
        case 'kasir':
            return 'Kasir';
        case 'pegawai':
            return 'Pegawai (Kasir)';
        case 'teknisi':
            return 'Teknisi';
        default:
            return roleName
                .replace(/[_-]+/g, ' ')
                .replace(/\b\w/g, (char) => char.toUpperCase());
    }
}

export function usePermission() {
    const { auth } = usePage<any>().props;
    const user = auth?.user;
    const roles: string[] = Array.isArray(user?.roles) ? user.roles : [];
    const permissions: string[] = Array.isArray(user?.permissions) ? user.permissions : [];
    const isSuperAdmin = Boolean(user?.is_super_admin || roles.includes('administrator'));

    const can = (permission: string): boolean => {
        if (isSuperAdmin) {
            return true;
        }

        return permissions.includes(permission);
    };

    const canAny = (required: string | string[]): boolean => {
        if (isSuperAdmin) {
            return true;
        }

        const list = Array.isArray(required) ? required : [required];

        return list.some((perm) => permissions.includes(perm));
    };

    const canAll = (required: string[]): boolean => {
        if (isSuperAdmin) {
            return true;
        }

        return required.every((perm) => permissions.includes(perm));
    };

    const hasRole = (role: string): boolean => roles.includes(role);

    return {
        user,
        roles,
        permissions,
        isSuperAdmin,
        can,
        canAny,
        canAll,
        hasRole,
    };
}
