import api from './apiClient';
import { LoomMaster, SortMaster, ShiftMaster } from '@/types/masters';

// --- Loom Master ---
export const getLoomMasters = async () => {
    const response = await api.get<LoomMaster[]>('/LoomMaster');
    return response.data;
};

export const createLoomMaster = async (data: LoomMaster) => {
    const response = await api.post<LoomMaster>('/LoomMaster', data);
    return response.data;
};

export const updateLoomMaster = async (id: number, data: LoomMaster) => {
    const response = await api.put(`/LoomMaster/${id}`, data);
    return response.data;
};

export const deleteLoomMaster = async (id: number) => {
    await api.delete(`/LoomMaster/${id}`);
};

export const bulkCreateLoomMasters = async (data: LoomMaster[]) => {
    const response = await api.post('/LoomMaster/bulk', data);
    return response.data;
};

// --- Sort Master ---
export const getSortMasters = async () => {
    const response = await api.get<SortMaster[]>('/SortMaster');
    return response.data;
};

export const createSortMaster = async (data: SortMaster) => {
    const response = await api.post<SortMaster>('/SortMaster', data);
    return response.data;
};

export const updateSortMaster = async (id: number, data: SortMaster) => {
    const response = await api.put(`/SortMaster/${id}`, data);
    return response.data;
};

export const deleteSortMaster = async (id: number) => {
    await api.delete(`/SortMaster/${id}`);
};

export const bulkCreateSortMasters = async (data: SortMaster[]) => {
    const response = await api.post('/SortMaster/bulk', data);
    return response.data;
};

// --- Shift Master ---
export const getShiftMasters = async () => {
    const response = await api.get<ShiftMaster[]>('/ShiftMaster');
    return response.data;
};

export const createShiftMaster = async (data: ShiftMaster) => {
    const response = await api.post<ShiftMaster>('/ShiftMaster', data);
    return response.data;
};

export const updateShiftMaster = async (id: number, data: ShiftMaster) => {
    const response = await api.put(`/ShiftMaster/${id}`, data);
    return response.data;
};

export const deleteShiftMaster = async (id: number) => {
    await api.delete(`/ShiftMaster/${id}`);
};

export const bulkCreateShiftMasters = async (data: ShiftMaster[]) => {
    const response = await api.post('/ShiftMaster/bulk', data);
    return response.data;
};

// --- Production ---
export const uploadProductionData = async (data: any[]) => { // Using any[] temporarily for flexibility, should match API model
    const response = await api.post('/Production/upload', data);
    return response.data;
}
