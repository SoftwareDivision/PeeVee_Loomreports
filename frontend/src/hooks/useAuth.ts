import { useState, useEffect, useCallback, useMemo } from 'react';

// Permission entry from the login response
export interface UserPermission {
    pageName: string;
    route: string;
    canView: boolean;
    canEdit: boolean;
    canDelete: boolean;
}

export interface User {
    id: number;
    name: string;
    email: string;
    roleId?: number;
    roleName?: string;
    role?: string;
    token?: string;
    permissions?: UserPermission[];
}

export function useAuth() {
    const [user, setUser] = useState<User | null>(() => {
        try {
            const userString = localStorage.getItem('user');
            return userString ? JSON.parse(userString) : null;
        } catch {
            return null;
        }
    });

    const [isAuthenticated, setIsAuthenticated] = useState<boolean>(() => {
        return !!localStorage.getItem('user');
    });

    useEffect(() => {
        const checkAuth = () => {
            const userString = localStorage.getItem('user');
            if (userString) {
                try {
                    const parsedUser = JSON.parse(userString);
                    setUser(parsedUser);
                    setIsAuthenticated(true);
                } catch (error) {
                    console.error('Failed to parse user from localStorage', error);
                    setUser(null);
                    setIsAuthenticated(false);
                }
            } else {
                setUser(null);
                setIsAuthenticated(false);
            }
        };

        checkAuth();

        // Listen for storage events to update auth state across tabs/windows
        window.addEventListener('storage', checkAuth);
        window.addEventListener('auth-change', checkAuth);

        return () => {
            window.removeEventListener('storage', checkAuth);
            window.removeEventListener('auth-change', checkAuth);
        };
    }, []);

    const isAdmin = useMemo(() => {
        if (!user) return false;
        const role = user.roleName || user.role || '';
        return role === 'Administrator' || role === 'Admin' || role === 'SuperAdmin';
    }, [user]);

    // Helper to find permission for a route (exact or parent)
    const getPermissions = useCallback((route: string): UserPermission | undefined => {
        if (!user || !user.permissions) return undefined;

        // Exact match
        const exact = user.permissions.find(p => p.route === route);
        if (exact) return exact;

        // Parent route match (e.g., /reports/monthly-loom → check /reports)
        const parent = user.permissions.find(p => route.startsWith(p.route) && p.route !== '/');
        if (parent) return parent;

        return undefined;
    }, [user]);

    // Check if user has CanView for a specific page by its route
    const canViewPage = useCallback((route: string): boolean => {
        if (!user) return false;
        if (isAdmin) return true;

        const perm = getPermissions(route);
        return perm ? perm.canView : false;
    }, [user, isAdmin, getPermissions]);

    // Check if user has CanEdit for a specific page by its route
    const canEditPage = useCallback((route: string): boolean => {
        if (!user) return false;
        if (isAdmin) return true;

        const perm = getPermissions(route);
        return perm ? perm.canEdit : false;
    }, [user, isAdmin, getPermissions]);

    // Check if user has CanDelete for a specific page by its route
    const canDeletePage = useCallback((route: string): boolean => {
        if (!user) return false;
        if (isAdmin) return true;

        const perm = getPermissions(route);
        return perm ? perm.canDelete : false;
    }, [user, isAdmin, getPermissions]);

    // Check by page name (for reports using requiredPermission field like 'view:group-wise')
    const canAccessReport = useCallback((requiredPermission?: string): boolean => {
        if (!requiredPermission) return true;
        if (!user) return false;
        if (isAdmin) return true;

        const permissions = user.permissions || [];

        // requiredPermission format: 'view:report-id' → extract report name
        // Try matching by page name (case-insensitive partial match)
        const permKey = requiredPermission.replace('view:', '').replace(/-/g, ' ');
        const match = permissions.find(p =>
            p.pageName.toLowerCase().includes(permKey.toLowerCase()) ||
            p.route.toLowerCase().includes(requiredPermission.replace('view:', ''))
        );

        if (match) return match.canView;
        return false;
    }, [user, isAdmin]);

    const hasPermission = useCallback((permission: string): boolean => {
        if (!user) return false;
        if (isAdmin) return true;

        const [action, pageKey] = permission.split(':');
        const permissions = user.permissions || [];

        // Try to find the page by Name or Route
        const match = permissions.find(p =>
            p.pageName.toLowerCase().includes(pageKey.toLowerCase()) ||
            p.route.toLowerCase().includes(pageKey.toLowerCase())
        );

        if (!match) return false;

        switch (action) {
            case 'view': return match.canView;
            case 'write':
            case 'edit': return match.canEdit;
            case 'delete': return match.canDelete;
            default: return false;
        }
    }, [user, isAdmin]);

    const hasRole = useCallback((role: string): boolean => {
        if (!user) return false;
        return (user.roleName || user.role || '') === role;
    }, [user]);

    return {
        user,
        isAuthenticated,
        isAdmin,
        canViewPage,
        canEditPage,
        canDeletePage,
        canAccessReport,
        hasPermission,
        hasRole,
    };
}
