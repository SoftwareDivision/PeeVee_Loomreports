import { Navigate, Outlet } from "react-router-dom";

export const ProtectedRoute = () => {
    // Check if user is authenticated
    // For now, we'll check properly if the user object exists in localStorage
    // In a real app, you might check token validity or use an AuthContext
    const userString = localStorage.getItem("user");
    const isAuthenticated = !!userString;

    if (!isAuthenticated) {
        // Redirect to sign in if not authenticated
        return <Navigate to="/signin" replace />;
    }

    // If authenticated, render the child routes
    return <Outlet />;
};
