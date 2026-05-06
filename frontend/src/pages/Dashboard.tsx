import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Factory,
  Activity,
  Ruler,
  Layers,
  Settings,
  AlertTriangle,
  FileText,
  Trash2,
  List,
  RefreshCw
} from 'lucide-react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { DateRange } from 'react-day-picker';

import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { StatCard } from '@/components/dashboard/StatCard';
import { ShiftCard } from '@/components/dashboard/ShiftCard';
import { ChartWidget } from '@/components/dashboard/ChartWidget';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/reports/DataTable';
import { Skeleton } from '@/components/ui/skeleton';

import { useDashboardSummary } from '@/hooks/useDashboardSummary';
import { getShiftMasters } from '@/services/masterService';

export default function Dashboard() {
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  });
  const [shifts, setShifts] = useState<string[]>(['A', 'B', 'C']);
  const [availableShifts, setAvailableShifts] = useState<string[]>(['A', 'B', 'C']);
  
  const [appliedFilters, setAppliedFilters] = useState({
    dateFrom: format(startOfMonth(new Date()), 'yyyy-MM-dd'),
    dateTo: format(endOfMonth(new Date()), 'yyyy-MM-dd'),
    shifts: ['A', 'B', 'C']
  });

  useEffect(() => {
    const fetchShifts = async () => {
      try {
        const data = await getShiftMasters();
        if (data && data.length > 0) {
          const shiftNames = data.map((s: any) => s.shiftName);
          setAvailableShifts(shiftNames);
          setShifts(shiftNames);
          setAppliedFilters(prev => ({ ...prev, shifts: shiftNames }));
        }
      } catch (e) {
        console.error('Failed to fetch shifts', e);
      }
    };
    fetchShifts();
  }, []);

  const {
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
    isLoading
  } = useDashboardSummary(appliedFilters);

  const handleApplyFilters = () => {
    setAppliedFilters({
      dateFrom: dateRange?.from ? format(dateRange.from, 'yyyy-MM-dd') : '',
      dateTo: dateRange?.to ? format(dateRange.to, 'yyyy-MM-dd') : (dateRange?.from ? format(dateRange.from, 'yyyy-MM-dd') : ''),
      shifts
    });
  };

  const commonColumns = [
    { key: 'glm', header: 'Avg GLM', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) ?? '-' },
    { key: 'efficiency', header: 'Efficiency (%)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) ?? '-' },
    { key: 'rpm', header: 'RPM', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) ?? '-' },
    { key: 'warpWaste', header: 'Warp Waste (%)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) ?? '-' },
    { key: 'weftWaste', header: 'Weft Waste (%)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) ?? '-' },
  ];

  const shiftColumns = [{ key: 'shift', header: 'Shift Name', align: 'left' as const }, ...commonColumns];
  const dateColumns = [{ key: 'date', header: 'Date', align: 'left' as const }, ...commonColumns];
  const monthColumns = [{ key: 'month', header: 'Month', align: 'left' as const }, ...commonColumns];

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8 pb-10">
      <div className="flex flex-col xl:flex-row xl:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
            Operations Dashboard
          </h1>
          <p className="text-muted-foreground mt-1">
            Comprehensive production and KPI overview
          </p>
        </div>

        <div className="flex flex-wrap items-center gap-3">
          <ReportFilterBar
            filterMode="custom"
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            showMultiShift={true}
            shifts={shifts}
            onShiftsChange={setShifts}
            availableShifts={availableShifts}
            className="flex-1"
          />
          <Button onClick={handleApplyFilters} disabled={isLoading}>
            {isLoading ? (
              <>
                <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
                Loading...
              </>
            ) : (
              'Apply Filters'
            )}
          </Button>
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-4">
        <StatCard title="Avg GLM" value={kpiData?.avgGLM != null ? kpiData.avgGLM.toFixed(2) : undefined} icon={FileText} trend={kpiData?.trends?.avgGLM} delay={0.05} isLoading={isKpiLoading} isError={!!kpiError} />
        <StatCard title="Avg GSM" value={kpiData?.avgGSM != null ? kpiData.avgGSM.toFixed(2) : undefined} icon={Layers} trend={kpiData?.trends?.avgGSM} delay={0.1} isLoading={isKpiLoading} isError={!!kpiError} />
        <StatCard title="Avg Count" value={kpiData?.avgCount != null ? kpiData.avgCount.toFixed(2) : undefined} icon={Activity} trend={kpiData?.trends?.avgCount} delay={0.15} isLoading={isKpiLoading} isError={!!kpiError} />
        <StatCard title="Avg EPI" value={kpiData?.avgEPI != null ? kpiData.avgEPI.toFixed(2) : undefined} icon={Activity} trend={kpiData?.trends?.avgEPI} delay={0.2} isLoading={isKpiLoading} isError={!!kpiError} warningTooltip="Pending PPC validation" />
        <StatCard title="Avg PPI" value={kpiData?.avgPPI != null ? kpiData.avgPPI.toFixed(2) : undefined} icon={Activity} trend={kpiData?.trends?.avgPPI} delay={0.25} isLoading={isKpiLoading} isError={!!kpiError} warningTooltip="Pending PPC validation" />
        <StatCard title="RPM" value={kpiData?.rpm != null ? kpiData.rpm.toFixed(2) : undefined} icon={Settings} trend={kpiData?.trends?.rpm} delay={0.3} isLoading={isKpiLoading} isError={!!kpiError} />
        <StatCard title="Warp Waste" value={kpiData?.warpWaste != null ? `${kpiData.warpWaste.toFixed(2)}%` : undefined} icon={Trash2} delay={0.35} isLoading={isKpiLoading} isError={!!kpiError} warningTooltip="Pending API integration" />
        <StatCard title="Weft Waste" value={kpiData?.weftWaste != null ? `${kpiData.weftWaste.toFixed(2)}%` : undefined} icon={Trash2} delay={0.4} isLoading={isKpiLoading} isError={!!kpiError} warningTooltip="Pending API integration" />
        <StatCard title="No. of Sorts" value={kpiData?.noOfSorts != null ? kpiData.noOfSorts : undefined} icon={List} trend={kpiData?.trends?.noOfSorts} delay={0.45} isLoading={isKpiLoading} isError={!!kpiError} />
        <StatCard title="No. of Wefts" value={kpiData?.noOfWefts != null ? kpiData.noOfWefts : undefined} icon={Layers} trend={kpiData?.trends?.noOfWefts} delay={0.5} isLoading={isKpiLoading} isError={!!kpiError} />
        <StatCard title="Avg Reed Space" value={kpiData?.avgReedSpace != null ? `${kpiData.avgReedSpace.toFixed(2)}"` : undefined} icon={Ruler} trend={kpiData?.trends?.avgReedSpace} delay={0.55} isLoading={isKpiLoading} isError={!!kpiError} />
      </div>

      <Tabs defaultValue="shift" className="mt-8">
        <TabsList className="grid w-full grid-cols-3 max-w-[600px] mb-6">
          <TabsTrigger value="shift">Shift-wise Summary</TabsTrigger>
          <TabsTrigger value="date">Date-wise Summary</TabsTrigger>
          <TabsTrigger value="month">Month-wise Summary</TabsTrigger>
        </TabsList>

        <TabsContent value="shift" className="space-y-6">
          {isShiftLoading ? (
            <div className="space-y-4">
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
                <Skeleton className="h-24 w-full" />
              </div>
              <Skeleton className="h-[300px] w-full" />
            </div>
          ) : shiftError ? (
            <div className="text-center py-10 text-destructive border rounded-lg border-dashed border-destructive/50 bg-destructive/5">
              Failed to load shift data
            </div>
          ) : shiftSummary && shiftSummary.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
                {shiftSummary.map((s, idx) => (
                  <ShiftCard 
                    key={s.shift} 
                    data={{
                      shift: s.shift,
                      todayProduction: s.glm,
                      todayEfficiency: s.efficiency,
                      mtdProduction: s.glm,
                      mtdEfficiency: s.efficiency,
                      trend: 'stable'
                    }} 
                    delay={idx * 0.1} 
                  />
                ))}
              </div>
              <DataTable data={shiftSummary} columns={shiftColumns} keyField="shift" />
            </>
          ) : (
            <div className="text-center py-10 text-muted-foreground border rounded-lg border-dashed">No shift data available</div>
          )}
        </TabsContent>

        <TabsContent value="date" className="space-y-6">
          {isDateLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-[300px] w-full" />
              <Skeleton className="h-[300px] w-full" />
            </div>
          ) : dateError ? (
            <div className="text-center py-10 text-destructive border rounded-lg border-dashed border-destructive/50 bg-destructive/5">
              Failed to load date summary data
            </div>
          ) : dateSummary && dateSummary.length > 0 ? (
            <>
              <DataTable data={dateSummary} columns={dateColumns} keyField="date" />
              <ChartWidget
                title="Date-wise Efficiency & RPM Trend"
                type="area"
                data={dateSummary as unknown as Record<string, unknown>[]}
                dataKeys={{ x: 'date', y: ['efficiency', 'rpm'], colors: ['hsl(var(--primary))', 'hsl(36, 100%, 50%)'] }}
              />
            </>
          ) : (
            <div className="text-center py-10 text-muted-foreground border rounded-lg border-dashed">No date data available</div>
          )}
        </TabsContent>

        <TabsContent value="month" className="space-y-6">
          {isMonthLoading ? (
            <div className="space-y-4">
              <Skeleton className="h-[300px] w-full" />
              <Skeleton className="h-[300px] w-full" />
            </div>
          ) : monthError ? (
            <div className="text-center py-10 text-destructive border rounded-lg border-dashed border-destructive/50 bg-destructive/5">
              Failed to load month summary data
            </div>
          ) : monthSummary && monthSummary.length > 0 ? (
            <>
              <DataTable data={monthSummary} columns={monthColumns} keyField="month" />
              <ChartWidget
                title="Month-wise GLM Production"
                type="bar"
                data={monthSummary as unknown as Record<string, unknown>[]}
                dataKeys={{ x: 'month', y: 'glm', colors: ['hsl(var(--primary))'] }}
              />
            </>
          ) : (
            <div className="text-center py-10 text-muted-foreground border rounded-lg border-dashed">No monthly data available</div>
          )}
        </TabsContent>
      </Tabs>
    </div>
  );
}
