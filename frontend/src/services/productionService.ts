import { api } from '@/lib/api';
import { ProductionLog, DailyProduction } from '@/types/index';

export interface ProductionUploadResponse {
    count: number;
    message: string;
}

export const uploadProductionData = async (fileName: string, data: ProductionLog[]): Promise<ProductionUploadResponse> => {
    // Transform ProductionLog to DailyProduction for backend
    const productions: DailyProduction[] = data.map(log => ({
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
        productionMeters: log.meter,
        warpCmpx: log.warpCmpx,
        weftCmpx: log.weftCmpx,
        totalCmpx: log.totalCmpx
    }));

    const response = await api.post('/api/Production/upload', {
        fileName,
        productions
    });
    if (!response.ok) {
        let errorMessage = 'Failed to upload production data';
        try {
            const errorText = await response.text();
            if (errorText) {
                try {
                    const errorObj = JSON.parse(errorText);
                    errorMessage = errorObj.message || errorObj.title || errorText;
                } catch {
                    errorMessage = errorText; // Use plain text if not JSON
                }
            }
        } catch (e) {
            // Ignore parse errors, stick to default
        }
        throw new Error(errorMessage);
    }
    return await response.json();
};

export interface BulkProductionUploadRequest {
    fileName: string;
    productions: DailyProduction[];
}

export const uploadBulkProductionData = async (files: { fileName: string, data: ProductionLog[] }[]): Promise<ProductionUploadResponse> => {
    const requests: BulkProductionUploadRequest[] = files.map(file => ({
        fileName: file.fileName,
        productions: file.data.map(log => ({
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
            productionMeters: log.meter,
            warpCmpx: log.warpCmpx,
            weftCmpx: log.weftCmpx,
            totalCmpx: log.totalCmpx
        }))
    }));

    const response = await api.post('/api/Production/upload-bulk', requests);

    if (!response.ok) {
        let errorMessage = 'Failed to upload production data in bulk';
        try {
            const errorText = await response.text();
            if (errorText) {
                try {
                    const errorObj = JSON.parse(errorText);
                    errorMessage = errorObj.message || errorObj.title || errorText;
                } catch {
                    errorMessage = errorText; // Use plain text if not JSON
                }
            }
        } catch (e) {
            // Ignore parse errors, stick to default
        }
        throw new Error(errorMessage);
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

export const deleteShiftData = async (date: string, shift: string): Promise<any> => {
    const params = new URLSearchParams();
    params.append('date', date);
    params.append('shift', shift);

    const response = await api.delete(`/api/Production/shift-data?${params.toString()}`);
    if (!response.ok) {
        const errorText = await response.text();
        throw new Error(errorText || 'Failed to delete shift data');
    }
    return await response.json();
};
