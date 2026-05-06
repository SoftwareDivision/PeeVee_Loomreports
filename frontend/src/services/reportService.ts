import { api } from '@/lib/api';

export interface AverageReportData {
    warpCount: { id: number; sortNo: string; description: string; warpCount: string; loomCount: number }[];
    weftCount: { id: number; sortNo: string; description: string; weftCount: string; loomCount: number }[];
    glm: { id: number; sortNo: string; warpGlm: number; weftGlm: number; totalGlm: number; loomCount: number }[];
    gsm: { id: number; sortNo: string; warpGsm: number; weftGsm: number; totalGsm: number; loomCount: number }[];
}

export const getAverageReports = async (
    date?: string,
    shift?: string,
    startDate?: string,
    endDate?: string
): Promise<AverageReportData> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (shift) params.append('shift', shift);
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    const response = await api.get(`/api/Reports/averages?${params.toString()}`);
    if (!response.ok) {
        throw new Error('Failed to fetch average reports');
    }
    return await response.json();
};

export interface ExternalReportResponse {
    labels: string[];
    series: number[];
}

export const getGLMData = async (fromDate: string, toDate: string): Promise<ExternalReportResponse> => {
    const response = await api.post('/api/Reports/GetDataGLM', { fromDate, toDate });
    if (!response.ok) throw new Error('Failed to fetch GLM data');
    return await response.json();
};

export const getGSMData = async (fromDate: string, toDate: string): Promise<ExternalReportResponse> => {
    const response = await api.post('/api/Reports/GetDataGSM', { fromDate, toDate });
    if (!response.ok) throw new Error('Failed to fetch GSM data');
    return await response.json();
};

export const getAVGCountData = async (fromDate: string, toDate: string): Promise<ExternalReportResponse> => {
    const response = await api.post('/api/Reports/GetAVGCount', { fromDate, toDate });
    if (!response.ok) throw new Error('Failed to fetch AVG Count data');
    return await response.json();
};

export interface ShedWiseSummaryDto {
    sheds: ShedPerformanceDto[];
    overall: PlantPerformanceDto;
}

export interface ShedPerformanceDto {
    shedName: string;
    loomCount: number;
    averageEfficiency: number;
    totalProductionMeters: number;
    averageRPM: number;
    totalDetentionMinutes: number;
    detentionBreakdown: DetentionBreakdownDto;
}

export interface PlantPerformanceDto {
    totalLooms: number;
    overallEfficiency: number;
    totalProductionMeters: number;
    totalDetentionMinutes: number;
}

export interface DetentionBreakdownDto {
    beamKnotting: number;
    beamGaitting: number;
    electrical: number;
    mechanical: number;
    other: number;
    total: number;
}

export const getShedWiseSummaryReport = async (date?: string, shift?: string, startDate?: string, endDate?: string): Promise<ShedWiseSummaryDto> => {
    const params = new URLSearchParams();
    if (date) params.append('date', date);
    if (shift) params.append('shift', shift);
    if (startDate) params.append('startDate', startDate);
    if (endDate) params.append('endDate', endDate);

    const response = await api.get(`/api/Reports/shed-wise-summary?${params.toString()}`);
    if (!response.ok) throw new Error('Failed to fetch Shed Wise Summary Report');
    return await response.json();
};

export interface DashboardResponseDto {
    kpIs: import('@/types/index').DashboardKPI;
    shiftSummary: import('@/types/index').ShiftSummary[];
    dateSummary: import('@/types/index').DateSummary[];
    monthSummary: import('@/types/index').MonthSummary[];
}

export const getDashboardSummaryV2 = async (filters: import('@/types/index').DashboardFilters): Promise<DashboardResponseDto> => {
    const params = new URLSearchParams();
    if (filters.dateFrom) params.append('dateFrom', filters.dateFrom);
    if (filters.dateTo) params.append('dateTo', filters.dateTo);
    if (filters.shifts && filters.shifts.length > 0) params.append('shifts', filters.shifts.join(','));

    const response = await api.get(`/api/Reports/dashboard/v2?${params.toString()}`);
    if (!response.ok) {
        throw new Error('Failed to fetch dashboard summary data');
    }
    return await response.json();
};
