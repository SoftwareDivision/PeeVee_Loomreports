import { useState, useEffect } from 'react';

// Define the User interface based on what's stored in localStorage
// Adjust this based on your actual user object structure
export interface User {
    id: string;
    name: string;
    email: string;
    role: string;
    permissions?: string[]; // Array of permission strings, e.g., 'view:reports', 'edit:users'
}

export function useAuth() {
    const [user, setUser] = useState<User | null>(null);
    const [isAuthenticated, setIsAuthenticated] = useState(false);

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

        // Custom event for immediate updates within the same window (e.g., after login/logout)
        window.addEventListener('auth-change', checkAuth);

        return () => {
            window.removeEventListener('storage', checkAuth);
            window.removeEventListener('auth-change', checkAuth);
        };
    }, []);

    const hasPermission = (permission: string): boolean => {
        if (!user) return false;
        // If user is Admin, they usually have all permissions
        if (user.role === 'Admin' || user.role === 'SuperAdmin') return true;

        return user.permissions?.includes(permission) || false;
    };

    const hasRole = (role: string): boolean => {
        if (!user) return false;
        return user.role === role;
    };

    // Helper to check if user has access to a specific report
    // If report has no required permission, everyone can access
    const canAccessReport = (requiredPermission?: string): boolean => {
        if (!requiredPermission) return true;
        return hasPermission(requiredPermission);
    };

    return {
        user,
        isAuthenticated,
        hasPermission,
        hasRole,
        canAccessReport,
    };
}
