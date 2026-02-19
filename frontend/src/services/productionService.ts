import { api } from '@/lib/api';
import { ProductionLog, DailyProduction } from '@/types/index';

export interface ProductionUploadResponse {
    count: number;
    message: string;
}

export const uploadProductionData = async (data: ProductionLog[]): Promise<ProductionUploadResponse> => {
    // Transform ProductionLog to DailyProduction for backend
    const payload: DailyProduction[] = data.map(log => ({
        productionDate: log.date,
        shiftName: log.shift,
        loomNo: log.loomNo.toString(),
        sortNo: log.sortNo,
        beamNo: log.beamNo || '',
        rpm: Math.round(log.rpmCalculated || 0),
        efficiency: log.efficiency * 100, // Convert 0.826 to 82.6 for DB storage
        runMinutes: log.runMinutes || (log.timeRunningHours * 60),
        stopMinutes: log.stopMinutes || 0,
        productionPick: log.pick,
        productionMeters: log.meter
    }));

    const response = await api.post('/api/Production/upload', payload);
    if (!response.ok) {
        throw new Error('Failed to upload production data');
    }
    return await response.json();
};

export const getProductions = async (date?: string, shift?: string): Promise<DailyProduction[]> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (shift) params.append('shift', shift);

    const response = await api.get(`/api/Production?${params.toString()}`);
    if (!response.ok) {
        throw new Error('Failed to fetch production data');
    }
    return await response.json();
};

export const updateProduction = async (id: number, data: DailyProduction): Promise<void> => {
    const response = await api.put(`/api/Production/${id}`, data);
    if (!response.ok) {
        throw new Error('Failed to update production record');
    }
};
