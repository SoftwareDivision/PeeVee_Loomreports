import { api } from '@/lib/api';
import { LoomStatus, LoomStatusWithDetails } from '@/types/masters';

const API_BASE = '/api/loomstatus';

export const loomStatusService = {
    /**
     * Get all loom statuses with optional filters
     */
    getLoomStatuses: async (date?: string, shift?: string, loomNo?: number, sortNo?: string): Promise<LoomStatus[]> => {
        const params = new URLSearchParams();
        if (date) params.append('date', date);
        if (shift) params.append('shift', shift);  // Added shift parameter
        if (loomNo) params.append('loomNo', loomNo.toString());
        if (sortNo) params.append('sortNo', sortNo);
        
        const response = await api.get(`${API_BASE}?${params.toString()}`);
        const data = await response.json();
        return data;
    },

    /**
     * Get loom status by ID
     */
    getLoomStatusById: async (id: number): Promise<LoomStatusWithDetails> => {
        const response = await api.get(`${API_BASE}/${id}`);
        return response.data;
    },

    /**
     * Get loom status for a specific date
     */
    getLoomStatusByDate: async (date: string): Promise<LoomStatus[]> => {
        const response = await api.get(`${API_BASE}/by-date/${date}`);
        return response.data;
    },

    /**
     * Create a new loom status
     */
    createLoomStatus: async (data: Omit<LoomStatus, 'loomStatusId' | 'createdAt' | 'updatedAt'>): Promise<LoomStatus> => {
        const response = await api.post(API_BASE, data);
        return response.data;
    },

    /**
     * Update an existing loom status
     */
    updateLoomStatus: async (id: number, data: Partial<LoomStatus>): Promise<void> => {
        await api.put(`${API_BASE}/${id}`, data);
    },

    /**
     * Delete a loom status
     */
    deleteLoomStatus: async (id: number): Promise<void> => {
        await api.delete(`${API_BASE}/${id}`);
    },

    /**
     * Bulk import loom statuses
     */
    bulkImportLoomStatus: async (data: any[]): Promise<{ addedCount: number; updatedCount: number; message: string }> => {
        const response = await api.post(`${API_BASE}/bulk`, data);
        return response.data;
    },

    /**
     * Sync EPI/PPI from SortMaster
     */
    syncFromSortMaster: async (): Promise<{ updatedCount: number; message: string }> => {
        const response = await api.post(`${API_BASE}/sync-from-sortmaster`, {});
        return response.data;
    },

    /**
     * Sync LoomStatus from external API
     */
    syncFromExternalApi: async (date?: string, shift?: string): Promise<{ 
        addedCount: number; 
        updatedCount: number; 
        skippedCount: number;
        message: string 
    }> => {
        const params = new URLSearchParams();
        if (date) params.append('date', date);
        if (shift) params.append('shift', shift);  // Added shift parameter
        
        const response = await api.post(`${API_BASE}/sync-from-external-api?${params.toString()}`);
        return response.data;
    }
};
