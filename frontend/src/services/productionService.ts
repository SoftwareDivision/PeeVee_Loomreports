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
        loomNo: log.loomNo,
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
