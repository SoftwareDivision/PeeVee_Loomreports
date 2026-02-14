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

const EXPORTER_API_URL = import.meta.env.VITE_EXPORTER_API_URL || "";

export const getGLMData = async (fromDate: string, toDate: string): Promise<ExternalReportResponse> => {
    const response = await api.post(`${EXPORTER_API_URL}/api/Reports/GetDataGLM`, { fromDate, toDate });
    if (!response.ok) throw new Error('Failed to fetch GLM data');
    return await response.json();
};

export const getGSMData = async (fromDate: string, toDate: string): Promise<ExternalReportResponse> => {
    const response = await api.post(`${EXPORTER_API_URL}/api/Reports/GetDataGSM`, { fromDate, toDate });
    if (!response.ok) throw new Error('Failed to fetch GSM data');
    return await response.json();
};

export const getAVGCountData = async (fromDate: string, toDate: string): Promise<ExternalReportResponse> => {
    const response = await api.post(`${EXPORTER_API_URL}/api/Reports/GetAVGCount`, { fromDate, toDate });
    if (!response.ok) throw new Error('Failed to fetch AVG Count data');
    return await response.json();
};
