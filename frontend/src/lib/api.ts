import { toast } from "sonner";

const API_BASE_URL = import.meta.env.VITE_API_BASE_URL || "";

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

        const url = endpoint.startsWith('http') ? endpoint : `${API_BASE_URL}${endpoint}`;

        const response = await fetch(url, {
            ...options,
            headers,
        });

        if (response.status === 401) {
            // Token expired or invalid
            localStorage.removeItem("user");
            window.location.href = "/signin"; // Force redirect
            throw new Error("Unauthorized");
        }

        if (response.status === 403) {
            const reason = await response.text();
            console.error(`403 Forbidden: ${reason}`);
            throw new Error(`Forbidden: ${reason}`);
        }

        if (!response.ok && response.status >= 400 && response.status < 600) {
            try {
                const clonedResponse = response.clone();
                const errorText = await clonedResponse.text();
                // Avoid parsing HTML error pages (e.g. 404 or IIS yellow screen)
                if (errorText && !errorText.trim().startsWith('<')) {
                    let errMsg = '';
                    try {
                        const parsed = JSON.parse(errorText);
                        if (parsed.errors && typeof parsed.errors === 'object') {
                            // Extract structured validation errors e.g. {"Email": ["Required"]}
                            errMsg = Object.values(parsed.errors).flat().join(', ');
                        } else {
                            errMsg = parsed.message || parsed.detail || parsed.title || (typeof parsed === 'string' ? parsed : errorText);
                        }
                    } catch {
                        // Plain text response from BadRequest("string")
                        errMsg = errorText;
                    }

                    if (errMsg) {
                        if (errMsg.length > 250) errMsg = errMsg.substring(0, 250) + "...";
                        toast.error(response.status < 500 ? 'Validation Error' : 'Server Error', { description: errMsg });
                    }
                }
            } catch (e) {
                console.error("Failed to parse error response", e);
            }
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
