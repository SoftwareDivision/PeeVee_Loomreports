import { api } from '@/lib/api';

export interface CountLoomData {
    data: CountLoomDetail[];
    totalLooms: number;
}

export interface CountLoomDetail {
    id: number;
    loomNo: number;
    sortNo: string;
    groupKey: string;
    description: string;
    value1: number;
    value1Label: string;
    value2: number;
    value2Label: string;
    value3: number;
    value3Label: string;
    WeftMaterial: string;
    WeftYarnType: string;
    WeftBlend: string;
}

export const getCountLoomReport = async (
    reportType: string,
    startDate?: Date,
    endDate?: Date,
    shift?: string,
    groupId?: number
): Promise<CountLoomData> => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', startDate.toISOString().split('T')[0]);
    if (endDate) params.append('endDate', endDate.toISOString().split('T')[0]);
    if (shift && shift !== 'All') params.append('shift', shift);
    if (groupId) params.append('groupId', groupId.toString());

    const res = await api.get(`/api/Reports/count-loom/${reportType}?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch count-loom report');
    return await res.json();
};
