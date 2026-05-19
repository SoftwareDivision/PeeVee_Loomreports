import { api } from '@/lib/api';
import { formatDateParam } from '@/utils/dateUtils';

export interface CountLoomData {
    data: CountLoomDetail[];
    totalLooms: number;
    message?: string;
}

export interface CountLoomDetail {
    id: number;
    loomNo: string;
    sortNo: string;
    groupKey: string;
    description: string;
    value1: string;
    value1Label: string;
    value2: string;
    value2Label: string;
    value3: string;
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
    groupIds?: number[],
    sheds?: string[]
): Promise<CountLoomData> => {
    const params = new URLSearchParams();
    if (startDate) params.append('startDate', formatDateParam(startDate));
    if (endDate) params.append('endDate', formatDateParam(endDate));
    if (shift && shift !== 'All') params.append('shift', shift);
    if (groupIds && groupIds.length > 0) params.append('groupIds', groupIds.join(','));
    if (sheds && sheds.length > 0) params.append('sheds', sheds.join(','));

    const res = await api.get(`/api/Reports/count-loom/${reportType}?${params.toString()}`);
    if (!res.ok) throw new Error('Failed to fetch count-loom report');
    return await res.json();
};
