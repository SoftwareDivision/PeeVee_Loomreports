import api from './apiClient';
import type { ProductionLog } from '@/types';

// Interface matching the backend DailyProduction model
export interface DailyProductionDTO {
    productionDate: string; // ISO date string
    shiftName: string; // 'A', 'B', or 'C'
    loomNo: number;
    sortNo?: string;
    beamNo?: string;
    rpm?: number;
    efficiency?: number;
    runMinutes?: number;
    stopMinutes?: number;
    productionPick?: number;
    productionMeters?: number;
}

/**
 * Convert frontend ProductionLog to backend DailyProductionDTO
 */
export function convertToProductionDTO(log: ProductionLog): DailyProductionDTO {
    return {
        productionDate: log.date, // Already in YYYY-MM-DD format
        shiftName: log.shift,
        loomNo: log.loomNo,
        sortNo: log.sortNo,
        beamNo: log.beamNo,
        rpm: Math.round(log.rpmCalculated),
        efficiency: log.efficiency, // Already normalized (0-1)
        runMinutes: log.runMinutes ?? (log.timeRunningHours * 60), // Use runMinutes if available, else convert hours
        stopMinutes: log.stopMinutes,
        productionPick: log.pick,
        productionMeters: log.meter,
    };
}

/**
 * Upload production data to the backend
 */
export async function uploadProductionData(productions: ProductionLog[]): Promise<{
    success: boolean;
    count: number;
    message: string;
}> {
    try {
        const dtos = productions.map(convertToProductionDTO);
        const response = await api.post('/Production/upload', dtos);
        return {
            success: true,
            count: response.data.count,
            message: response.data.message,
        };
    } catch (error: any) {
        console.error('Failed to upload production data:', error);
        throw new Error(
            error.response?.data?.message ||
            error.message ||
            'Failed to upload production data'
        );
    }
}

/**
 * Get production data with optional filters
 */
export async function getProductionData(
    date?: string,
    shift?: string
): Promise<DailyProductionDTO[]> {
    try {
        const params = new URLSearchParams();
        if (date) params.append('date', date);
        if (shift) params.append('shift', shift);

        const response = await api.get(`/Production?${params.toString()}`);
        return response.data;
    } catch (error: any) {
        console.error('Failed to fetch production data:', error);
        throw new Error(
            error.response?.data?.message ||
            error.message ||
            'Failed to fetch production data'
        );
    }
}
