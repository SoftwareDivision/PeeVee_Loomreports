import { api } from '@/lib/api';

export const getAdvicesCount = async (): Promise<number> => {
    const response = await api.get('/api/Ppc/advices');
    if (!response.ok) throw new Error("Failed to fetch advices count");
    const data = await response.json();
    return Array.isArray(data) ? data.length : 0;
};

export const getYarnRequirementsCount = async (): Promise<number> => {
    const response = await api.get('/api/Ppc/yarn-requirements');
    if (!response.ok) throw new Error("Failed to fetch yarn requirements count");
    const data = await response.json();
    return Array.isArray(data) ? data.length : 0;
};

export const getWarpProgramCount = async (): Promise<number> => {
    const response = await api.get('/api/Ppc/warp-programs');
    if (!response.ok) throw new Error("Failed to fetch warp program count");
    const data = await response.json();
    return Array.isArray(data) ? data.length : 0;
};

export const getGLMData = async (): Promise<{ name: string; value: number }[]> => {
    // TODO: Connect to /api/Ppc/glm-data when backend is ready
    return [];
};

export const getGSMData = async (): Promise<{ name: string; value: number }[]> => {
    // TODO: Connect to /api/Ppc/gsm-data when backend is ready
    return [];
};

export const getCountData = async (): Promise<{ name: string; value: number }[]> => {
    // TODO: Connect to /api/Ppc/count-data when backend is ready
    return [];
};

export const getReedSpacePercentage = async (): Promise<{ range: string; pct: number }[]> => {
    const response = await api.get('/api/Ppc/avg-reed-space');
    if (!response.ok) throw new Error("Failed to fetch reed space percentage");
    const data = await response.json();
    
    // response.percentages contains { lessThan65, from65to67, from67to70, greaterThan70 }
    return [
        { range: "< 65",          pct: data.percentages?.lessThan65 ?? 0 },
        { range: "> 65 To < 67",  pct: data.percentages?.from65to67 ?? 0 },
        { range: "> 67 To < 70",  pct: data.percentages?.from67to70 ?? 0 },
        { range: "> 70",          pct: data.percentages?.greaterThan70 ?? 0 }
    ];
};

export const getDailyReport = async (): Promise<any> => {
    const response = await api.get('/api/Ppc/daily-report');
    if (!response.ok) throw new Error("Failed to fetch daily report");
    const data = await response.json();
    console.log("Raw daily report data:", data);
    return Array.isArray(data) && data.length > 0 ? data[0] : null;
};

export const getYarnRequirementList = async (): Promise<{ count: string; material: string; qty: string }[]> => {
    const response = await api.get('/api/Ppc/yarn-requirements');
    if (!response.ok) throw new Error("Failed to fetch yarn requirement list");
    const data = await response.json();
    
    if (!Array.isArray(data)) return [];

    return data.map((item: any) => ({
        count: item.warp_yarn_req_count1,
        material: item.sortno,
        qty: item.req_bal_warp_yarn_qty_count1
    }));
};
