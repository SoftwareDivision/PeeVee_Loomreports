import { api } from '@/lib/api';

type DashboardCounts = {
    advices: number;
    yarnReqNo: number;
    warpNo: number;
};

type DashboardYarnRequirement = {
    count: string;
    material: string;
    qty: string;
};

type DashboardSummary = {
    counts: DashboardCounts;
    yarnRequirements: DashboardYarnRequirement[];
    reedSpacePercentages: {
        lessThan65?: number;
        from65to67?: number;
        from67to70?: number;
        greaterThan70?: number;
    };
    dailyReport: any;
    glmChart: any;
    gsmChart: any;
    countChart: any;
};

const toChartData = (data: any): { name: string; value: number }[] => {
    const labels = Array.isArray(data?.labels) ? data.labels : [];
    const series = Array.isArray(data?.series) ? data.series : [];

    return labels.map((label: string, index: number) => ({
        name: label,
        value: Number(series[index] ?? 0)
    }));
};

let dashboardSummaryPromise: Promise<DashboardSummary> | null = null;

const getDashboardSummary = async (): Promise<DashboardSummary> => {
    if (!dashboardSummaryPromise) {
        dashboardSummaryPromise = (async () => {
            const response = await api.get('/api/Ppc/dashboard');
            if (!response.ok) throw new Error("Failed to fetch dashboard summary");
            return response.json();
        })().catch((error) => {
            dashboardSummaryPromise = null;
            throw error;
        });
    }

    return dashboardSummaryPromise;
};

const getCounts = async (): Promise<DashboardCounts> => {
    const data = await getDashboardSummary();
    if (!data?.counts) throw new Error("Dashboard counts are missing");
    return data.counts;
};

export const clearDashboardSummaryCache = () => {
    dashboardSummaryPromise = null;
};

export const getAdvicesCount = async (): Promise<number> => {
    const data = await getCounts();
    return data.advices ?? 0;
};

export const getYarnRequirementsCount = async (): Promise<number> => {
    const data = await getCounts();
    return data.yarnReqNo ?? 0;
};

export const getWarpProgramCount = async (): Promise<number> => {
    const data = await getCounts();
    return data.warpNo ?? 0;
};

export const getGLMData = async (): Promise<{ name: string; value: number }[]> => {
    const data = await getDashboardSummary();
    return toChartData(data?.glmChart);
};

export const getGSMData = async (): Promise<{ name: string; value: number }[]> => {
    const data = await getDashboardSummary();
    return toChartData(data?.gsmChart);
};

export const getCountData = async (): Promise<{ name: string; value: number }[]> => {
    const data = await getDashboardSummary();
    return toChartData(data?.countChart);
};

export const getReedSpacePercentage = async (): Promise<{ range: string; pct: number }[]> => {
    const data = await getDashboardSummary();
    const percentages = data?.reedSpacePercentages ?? {};

    return [
        { range: "< 65",          pct: percentages.lessThan65 ?? 0 },
        { range: "> 65 To < 67",  pct: percentages.from65to67 ?? 0 },
        { range: "> 67 To < 70",  pct: percentages.from67to70 ?? 0 },
        { range: "> 70",          pct: percentages.greaterThan70 ?? 0 }
    ];
};

export const getDailyReport = async (): Promise<any> => {
    const data = await getDashboardSummary();
    return data?.dailyReport ?? null;
};

export const getYarnRequirementList = async (): Promise<DashboardYarnRequirement[]> => {
    const data = await getDashboardSummary();
    return Array.isArray(data?.yarnRequirements) ? data.yarnRequirements : [];
};
