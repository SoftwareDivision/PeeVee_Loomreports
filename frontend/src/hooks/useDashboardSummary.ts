import { useState, useEffect, useCallback } from 'react';
import { getDashboardSummaryV2 } from '@/services/reportService';
import { DashboardFilters, DashboardKPI, ShiftSummary, DateSummary, MonthSummary } from '@/types/index';

export function useDashboardSummary(filters: DashboardFilters) {
    const [kpiData, setKpiData] = useState<DashboardKPI | null>(null);
    const [isKpiLoading, setIsKpiLoading] = useState(false);
    const [kpiError, setKpiError] = useState<Error | null>(null);

    const [shiftSummary, setShiftSummary] = useState<ShiftSummary[]>([]);
    const [isShiftLoading, setIsShiftLoading] = useState(false);
    const [shiftError, setShiftError] = useState<Error | null>(null);

    const [dateSummary, setDateSummary] = useState<DateSummary[]>([]);
    const [isDateLoading, setIsDateLoading] = useState(false);
    const [dateError, setDateError] = useState<Error | null>(null);

    const [monthSummary, setMonthSummary] = useState<MonthSummary[]>([]);
    const [isMonthLoading, setIsMonthLoading] = useState(false);
    const [monthError, setMonthError] = useState<Error | null>(null);

    // Ensure we don't trigger infinite renders by stringifying filters for comparison,
    // or relying on useCallback with JSON.stringify dependency if filters object is created inline.
    const filtersKey = JSON.stringify(filters);

    const fetchAllData = useCallback(async () => {
        setIsKpiLoading(true);
        setIsShiftLoading(true);
        setIsDateLoading(true);
        setIsMonthLoading(true);

        setKpiError(null);
        setShiftError(null);
        setDateError(null);
        setMonthError(null);

        try {
            const data = await getDashboardSummaryV2(filters);
            
            // Backend property is kpIs due to JSON serialization of KPIs
            setKpiData(data.kpIs || null);
            setShiftSummary(data.shiftSummary || []);
            setDateSummary(data.dateSummary || []);
            setMonthSummary(data.monthSummary || []);
        } catch (err) {
            const errorObj = err instanceof Error ? err : new Error('Failed to fetch dashboard data');
            setKpiError(errorObj);
            setShiftError(errorObj);
            setDateError(errorObj);
            setMonthError(errorObj);
        } finally {
            setIsKpiLoading(false);
            setIsShiftLoading(false);
            setIsDateLoading(false);
            setIsMonthLoading(false);
        }
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [filtersKey]);

    useEffect(() => {
        fetchAllData();
    }, [fetchAllData]);

    return {
        kpiData,
        isKpiLoading,
        kpiError,
        shiftSummary,
        isShiftLoading,
        shiftError,
        dateSummary,
        isDateLoading,
        dateError,
        monthSummary,
        isMonthLoading,
        monthError,
        isLoading: isKpiLoading || isShiftLoading || isDateLoading || isMonthLoading,
        refetch: () => {
            fetchAllData();
        }
    };
}
