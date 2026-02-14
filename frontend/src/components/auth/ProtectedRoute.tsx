import { Navigate, Outlet, useLocation } from "react-router-dom";
import { useAuth } from "@/hooks/useAuth";

export const ProtectedRoute = () => {
    const location = useLocation();
    const { user, isAuthenticated, isAdmin, canViewPage } = useAuth();

    // Not logged in at all
    if (!isAuthenticated || !user) {
        return <Navigate to="/signin" replace />;
    }

    // Validate JWT token expiry
    if (user.token) {
        try {
            const payload = JSON.parse(atob(user.token.split('.')[1]));
            if (payload.exp && Date.now() >= payload.exp * 1000) {
                localStorage.removeItem("user");
                return <Navigate to="/signin" replace />;
            }
        } catch {
            localStorage.removeItem("user");
            return <Navigate to="/signin" replace />;
        }
    }

    // Admin bypasses all permission checks
    if (isAdmin) {
        return <Outlet />;
    }

    // Dashboard is always accessible
    if (location.pathname === "/") {
        return <Outlet />;
    }

    // Check page-level permission
    if (!canViewPage(location.pathname)) {
        return <Navigate to="/" replace />;
    }

    return <Outlet />;
};
