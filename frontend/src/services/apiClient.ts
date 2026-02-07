import axios from 'axios';

// Base URL configuration - should come from environment or default to local development
export const API_BASE_URL = 'http://localhost:5178/api';

const api = axios.create({
    baseURL: API_BASE_URL,
    headers: {
        'Content-Type': 'application/json',
    },
});

export default api;
