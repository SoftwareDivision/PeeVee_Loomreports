import { useEffect, useRef } from 'react';
import { useLocation } from 'react-router-dom';
import { createUserLog } from '@/services/userLogService';
import { APP_ROUTES } from '@/config/routes';

/**
 * Hook that automatically logs page visits on route changes.
 * Uses a debounce to avoid duplicate logs from rapid navigation.
 */
export function usePageTracker() {
    const location = useLocation();
    const lastPath = useRef<string>('');

    useEffect(() => {
        const path = location.pathname;

        // Skip signin page and avoid duplicate logs for same path
        if (path === '/signin' || path === lastPath.current) return;

        // Check if user is logged in
        const userString = localStorage.getItem('user');
        if (!userString) return;

        lastPath.current = path;

        // Find a friendly page name from APP_ROUTES if available
        const route = APP_ROUTES.find(r => r.route === path);
        const pageName = route?.name || path;

        // Fire-and-forget log call — don't block navigation
        createUserLog('PageVisit', `Visited "${pageName}" (${path})`).catch(() => {
            // Silently ignore logging failures — don't disrupt the user
        });
    }, [location.pathname]);
}
