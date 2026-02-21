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
    extra: string;
}

export const getCountLoomReport = async (reportType: string): Promise<CountLoomData> => {
    const res = await api.get(`/api/Reports/count-loom/${reportType}`);
    if (!res.ok) throw new Error('Failed to fetch count-loom report');
    return await res.json();
};
