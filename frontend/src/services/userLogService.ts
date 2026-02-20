import { api } from '@/lib/api';

export interface UserLogEntry {
    id: number;
    userId: number;
    userName: string;
    action: string;
    details: string | null;
    ipAddress: string | null;
    timestamp: string;
}

export interface UserLogPagedResult {
    items: UserLogEntry[];
    totalCount: number;
    page: number;
    pageSize: number;
    totalPages: number;
}

export interface UserLogParams {
    page?: number;
    pageSize?: number;
    userId?: number;
    action?: string;
    from?: string;
    to?: string;
}

export const getUserLogs = async (params: UserLogParams = {}): Promise<UserLogPagedResult> => {
    const searchParams = new URLSearchParams();
    if (params.page) searchParams.set('page', params.page.toString());
    if (params.pageSize) searchParams.set('pageSize', params.pageSize.toString());
    if (params.userId) searchParams.set('userId', params.userId.toString());
    if (params.action) searchParams.set('action', params.action);
    if (params.from) searchParams.set('from', params.from);
    if (params.to) searchParams.set('to', params.to);

    const query = searchParams.toString();
    const response = await api.get(`/api/UserLogs${query ? `?${query}` : ''}`);
    if (!response.ok) throw new Error('Failed to fetch user logs');
    return await response.json();
};

export const getLogActions = async (): Promise<string[]> => {
    const response = await api.get('/api/UserLogs/actions');
    if (!response.ok) throw new Error('Failed to fetch log actions');
    return await response.json();
};

export const createUserLog = async (action: string, details?: string): Promise<void> => {
    const response = await api.post('/api/UserLogs', { action, details });
    if (!response.ok) throw new Error('Failed to create log entry');
};
