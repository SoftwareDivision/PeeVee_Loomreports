const API_BASE_URL = "http://localhost:5178";

export const api = {
    async request(endpoint: string, options: RequestInit = {}) {
        const storedUser = localStorage.getItem("user");
        let token = "";

        if (storedUser) {
            try {
                const user = JSON.parse(storedUser);
                // Ensure we handle case sensitivity and existence
                const rawToken = user.token || user.Token;
                if (rawToken && typeof rawToken === 'string') {
                    token = rawToken;
                }
            } catch (e) {
                console.error("Failed to parse user from local storage", e);
                // Optionally clear invalid data
                localStorage.removeItem("user");
            }
        }

        const headers: HeadersInit = {
            "Content-Type": "application/json",
            ...options.headers,
        };

        if (token) {
            (headers as any)["Authorization"] = `Bearer ${token}`;
        }

        const response = await fetch(`${API_BASE_URL}${endpoint}`, {
            ...options,
            headers,
        });

        if (response.status === 401) {
            // Token expired or invalid
            localStorage.removeItem("user");
            window.location.href = "/signin"; // Force redirect
            throw new Error("Unauthorized");
        }

        return response;
    },

    async get(endpoint: string) {
        return this.request(endpoint, { method: "GET" });
    },

    async post(endpoint: string, body: any) {
        return this.request(endpoint, {
            method: "POST",
            body: JSON.stringify(body),
        });
    },

    async put(endpoint: string, body: any) {
        return this.request(endpoint, {
            method: "PUT",
            body: JSON.stringify(body),
        });
    },

    async delete(endpoint: string) {
        return this.request(endpoint, { method: "DELETE" });
    }
};
