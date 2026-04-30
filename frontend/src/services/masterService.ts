
import { api } from '@/lib/api';
import { LoomMaster, SortMaster, ShiftMaster } from '@/types/masters';

// --- Loom Master ---
export const getLoomMasters = async () => {
    const response = await api.get('/api/LoomMaster');
    if (!response.ok) throw new Error("Failed to fetch loom masters");
    return await response.json();
};

export const createLoomMaster = async (data: LoomMaster) => {
    const response = await api.post('/api/LoomMaster', data);
    if (!response.ok) throw new Error("Failed to create loom master");
    return await response.json();
};

export const updateLoomMaster = async (id: number, data: LoomMaster) => {
    const response = await api.put(`/api/LoomMaster/${id}`, data);
    if (!response.ok) throw new Error("Failed to update loom master");
    if (response.status === 204) return null;
    return await response.json();
};

export const deleteLoomMaster = async (id: number) => {
    const response = await api.delete(`/api/LoomMaster/${id}`);
    if (!response.ok) throw new Error("Failed to delete loom master");
};

export const bulkCreateLoomMasters = async (data: LoomMaster[]) => {
    const response = await api.post('/api/LoomMaster/bulk', data);
    if (!response.ok) throw new Error("Failed to bulk create loom masters");
    return await response.json();
};

// --- Sort Master ---
export const getSortMasters = async () => {
    const response = await api.get('/api/SortMaster');
    if (!response.ok) throw new Error("Failed to fetch sort masters");
    return await response.json();
};

export const createSortMaster = async (data: SortMaster) => {
    const response = await api.post('/api/SortMaster', data);
    if (!response.ok) throw new Error("Failed to create sort master");
    return await response.json();
};

export const updateSortMaster = async (id: number, data: SortMaster) => {
    const response = await api.put(`/api/SortMaster/${id}`, data);
    if (!response.ok) throw new Error("Failed to update sort master");
    if (response.status === 204) return null;
    return await response.json();
};

export const deleteSortMaster = async (id: number) => {
    const response = await api.delete(`/api/SortMaster/${id}`);
    if (!response.ok) throw new Error("Failed to delete sort master");
};

export const bulkCreateSortMasters = async (data: SortMaster[]) => {
    const response = await api.post('/api/SortMaster/bulk', data);
    if (!response.ok) throw new Error("Failed to bulk create sort masters");
    return await response.json();
};

export const refreshSortMasters = async () => {
    const response = await api.post('/api/SortMaster/refresh', {});
    if (!response.ok) throw new Error("Failed to refresh sort masters from external database");
    return await response.json();
};

// --- Shift Master ---
export const getShiftMasters = async () => {
    const response = await api.get('/api/ShiftMaster');
    if (!response.ok) throw new Error("Failed to fetch shift masters");
    return await response.json();
};

export const createShiftMaster = async (data: ShiftMaster) => {
    const response = await api.post('/api/ShiftMaster', data);
    if (!response.ok) throw new Error("Failed to create shift master");
    return await response.json();
};

export const updateShiftMaster = async (id: number, data: ShiftMaster) => {
    const response = await api.put(`/api/ShiftMaster/${id}`, data);
    if (!response.ok) throw new Error("Failed to update shift master");
    if (response.status === 204) return null;
    return await response.json();
};

export const deleteShiftMaster = async (id: number) => {
    const response = await api.delete(`/api/ShiftMaster/${id}`);
    if (!response.ok) throw new Error("Failed to delete shift master");
};

export const bulkCreateShiftMasters = async (data: ShiftMaster[]) => {
    const response = await api.post('/api/ShiftMaster/bulk', data);
    if (!response.ok) throw new Error("Failed to bulk create shift masters");
    return await response.json();
};

// --- Loom Groups ---
export const getLoomGroups = async () => {
    const response = await api.get('/api/LoomGroups');
    if (!response.ok) throw new Error("Failed to fetch loom groups");
    return await response.json();
};

// --- Production ---
export const uploadProductionData = async (data: any[]) => {
    const response = await api.post('/api/Production/upload', data);
    if (!response.ok) throw new Error("Failed to upload production data");
    return await response.json();
}
