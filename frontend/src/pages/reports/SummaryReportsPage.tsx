import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Loader2, Filter } from 'lucide-react';
import { exportToExcel } from '@/utils/excelExport';
import {
  BarChart, Bar, LineChart, Line, ComposedChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList
} from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { format, subDays, startOfMonth, endOfMonth, parse } from 'date-fns';
import { getUtcNow } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { handlePrintReport } from '@/utils/printUtils';

interface DailyTrend { date: string; production: number; efficiency: number; }
interface TwoDayComparison { day1Label: string; day1Production: number; day1Efficiency: number; day2Label: string; day2Production: number; day2Efficiency: number; }
interface ShiftData { shift: string; production: number; efficiency: number; }

interface DetentionCategory {
  category: string;
  minutes: number;
  remarks?: string;
}

interface ProductionVarianceReason {
  loomNo: string;
  type: string;
  yesterdayValue: number;
  todayValue: number;
  change: number;
  description: string;
  factors?: string[];
  downtimeLossMeters?: number;
  speedLossMeters?: number;
  efficiencyLossMeters?: number;
  densityLossMeters?: number;
  detentionBreakdown?: DetentionCategory[];
  knottingHours?: number;
  gaittingHours?: number;
  knottingRemarks?: string;
  gaittingRemarks?: string;
  dailyTrend?: { date: string; production: number; efficiency: number; }[];
}

interface SummaryReport {
  availableSheds: string[];
  rpm: { shed: string; avgRPM: number; targetRPM: number; variance: number; loomCount: number }[];
  production: { shed: string; today: number; mtd: number; ytd: number; avgDaily: number }[];
  epiPpi: { shed: string; avgEPI: number; avgPPI: number; avgReedCount: number }[];
  efficiency: { shed: string; today: number; mtd: number; target: number; trend: string }[];
  ktgGtg: { shed: string; knotting: number; gaitting: number; reedChange: number; totalHours: number }[];
  overall: { metric: string; value: number; unit: string }[];
  last7DaysTrend: DailyTrend[];
  twoDayComparison: TwoDayComparison;
  shiftWiseData: ShiftData[];
  loomComparison: {
    loomNo: string;
    date: string;
    avgPick: number;
    avgEPI: number;
    avgRPM: number;
    totalPick: number;
    totalProduction: number;
    avgEfficiency: number;
  }[];
  dailyComparison: {
    date: string;
    totalProduction: number;
    avgEfficiency: number;
    avgRPM: number;
    avgPick: number;
    avgEPI: number;
    totalPick: number;
  }[];
  varianceReasons: ProductionVarianceReason[];
  varianceReasons7Days: ProductionVarianceReason[];
}

export default function SummaryReportsPage() {
  const [data, setData] = useState<SummaryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedShed, setSelectedShed] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [date, setDate] = useState<Date>(subDays(getUtcNow(), 1));
  const [varianceTimeframe, setVarianceTimeframe] = useState<'daily' | 'weekly'>('daily');
  const [expandedTrends, setExpandedTrends] = useState<Record<string, boolean>>({});
  const toggleLoomTrend = (loomNo: string) => {
    setExpandedTrends(prev => ({
      ...prev,
      [loomNo]: !prev[loomNo]
    }));
  };
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
  });

  const [searchParams, setSearchParams] = useSearchParams();
  const tabs = ['production', 'rpm', 'efficiency', 'epi-ppi', 'ktg-gtg', 'overall', 'comparison'];
  
  const [activeTab, setActiveTab] = useState(() => {
    const tab = searchParams.get('tab') || searchParams.get('view');
    return tabs.includes(tab || '') ? tab! : 'production';
  });

  // Sync state if URL changes externally
  useEffect(() => {
    const tab = searchParams.get('tab') || searchParams.get('view');
    if (tab && tabs.includes(tab) && tab !== activeTab) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    setSearchParams(prev => {
      prev.set('tab', val);
      return prev;
    });
  };

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterMode === 'current') {
        params.append('date', format(date, 'yyyy-MM-dd'));
      } else if (filterMode === 'month') {
        params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterMode === 'custom' && dateRange?.from) {
        params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        if (dateRange.to) params.append('endDate', format(dateRange.to, 'yyyy-MM-dd'));
      }
      if (selectedShed && selectedShed !== 'All') {
        params.append('shed', selectedShed);
      }

      const res = await api.get(`/api/Reports/summary?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch summary');
      const d = await res.json();
      setData(d);
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [date, filterMode, dateRange, selectedShed]);

  // Helper to find efficiency for a shed
  const getEfficiency = (shed: string) => {
    return data?.efficiency.find(e => e.shed === shed);
  };

  const rpmCols = [
    { key: 'shed' as const, header: 'Shed', render: (v: any) => v === 'TOTAL' ? <span className="font-bold text-primary">TOTAL</span> : v },
    { key: 'avgRPM' as const, header: 'Avg RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'loomCount' as const, header: 'Looms', align: 'right' as const },
  ];

  const prodCols = [
    { key: 'shed' as const, header: 'Shed', render: (v: any) => v === 'TOTAL' ? <span className="font-bold text-primary">TOTAL</span> : v },
    { key: 'today' as const, header: 'Today (m)', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    { key: 'mtd' as const, header: 'MTD (m)', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    { key: 'ytd' as const, header: 'YTD (m)', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 }) },
    { key: 'avgDaily' as const, header: 'Avg Daily', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(2) },
    {
      key: 'shed' as const, header: 'Efficiency (Today%)', align: 'right' as const,
      render: (_v: unknown, row: { shed: string }) => {
        const eff = getEfficiency(row.shed);
        if (!eff) return '-';
        const color = eff.today >= 90 ? 'text-green-400' : eff.today >= 75 ? 'text-yellow-400' : 'text-red-400';
        return <span className={`font-semibold ${color}`}>{Number(eff.today).toFixed(1)}%</span>;
      }
    },
  ];

  const epiCols = [
    { key: 'shed' as const, header: 'Shed' },
    { key: 'avgEPI' as const, header: 'Avg EPI', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'avgPPI' as const, header: 'Avg PPI', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'avgReedCount' as const, header: 'Avg Reed Count', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
  ];

  const effCols = [
    { key: 'shed' as const, header: 'Shed', render: (v: any) => v === 'TOTAL' ? <span className="font-bold text-primary">TOTAL</span> : v },
    {
      key: 'today' as const, header: 'Today %', align: 'right' as const, render: (v: unknown) => {
        const n = Number(v);
        const color = n >= 90 ? 'text-green-400' : n >= 75 ? 'text-yellow-400' : 'text-red-400';
        return <span className={`font-semibold ${color}`}>{n.toFixed(1)}%</span>;
      }
    },
    { key: 'mtd' as const, header: 'MTD %', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
    { key: 'target' as const, header: 'Target %', align: 'right' as const, render: (v: unknown) => `${Number(v)}%` },
    {
      key: 'trend' as const, header: 'Trend', align: 'center' as const, render: (v: unknown) => (
        <span className={`text-sm font-medium ${v === 'up' ? 'text-green-400' : v === 'down' ? 'text-red-400' : 'text-muted-foreground'}`}>
          {v === 'up' ? '↗ Up' : v === 'down' ? '↘ Down' : '→ Stable'}
        </span>
      )
    },
  ];

  const ktgCols = [
    { key: 'shed' as const, header: 'Shed', render: (v: any) => v === 'TOTAL' ? <span className="font-bold text-primary">TOTAL</span> : v },
    { key: 'knotting' as const, header: 'Knotting (hrs)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'knottingCount' as const, header: 'Knotting Count', align: 'right' as const },
    { key: 'gaitting' as const, header: 'Gaitting (hrs)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'gaittingCount' as const, header: 'Gaitting Count', align: 'right' as const },
    { key: 'reedChange' as const, header: 'Reed Changes', align: 'right' as const },
    { key: 'totalHours' as const, header: 'Total (hrs)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
  ];

  const overallCols = [
    { key: 'metric' as const, header: 'Metric' },
    { key: 'value' as const, header: 'Value', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'unit' as const, header: 'Unit' },
  ];

  const tooltipStyle = { backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 };

  // Merge production + efficiency for combined chart
  const combinedProdData = data?.production.filter(p => p.shed !== 'TOTAL').map(p => ({
    ...p,
    efficiency: data.efficiency.find(e => e.shed === p.shed)?.today ?? 0
  })) ?? [];

  const comparisonChartData = data?.twoDayComparison ? [
    { name: data.twoDayComparison.day1Label, production: data.twoDayComparison.day1Production, efficiency: data.twoDayComparison.day1Efficiency },
    { name: data.twoDayComparison.day2Label, production: data.twoDayComparison.day2Production, efficiency: data.twoDayComparison.day2Efficiency }
  ] : [];

  const handlePrint = () => {
    const tabLabel = activeTab.charAt(0).toUpperCase() + activeTab.slice(1);
    handlePrintReport({
      title: `${tabLabel} - Summary Reports`,
      dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
    });
  };

  const handleExport = () => {
    if (!data) return;
    let exportData: Record<string, unknown>[] = [];
    let filename = `summary-report-${format(date, 'yyyy-MM-dd')}`;
    switch (activeTab) {
      case 'production': exportData = data.production.map(p => ({ Shed: p.shed, 'Today (m)': p.today, 'MTD (m)': p.mtd, 'YTD (m)': p.ytd, 'Avg Daily': p.avgDaily })); break;
      case 'rpm': exportData = data.rpm.map(r => ({ Shed: r.shed, 'Avg RPM': r.avgRPM, 'Loom Count': r.loomCount })); break;
      case 'efficiency': exportData = data.efficiency.map(e => ({ Shed: e.shed, 'Today %': e.today, 'MTD %': e.mtd, 'Target %': e.target, Trend: e.trend })); break;
      case 'epi-ppi': exportData = data.epiPpi.map(e => ({ Shed: e.shed, 'Avg EPI': e.avgEPI, 'Avg PPI': e.avgPPI, 'Avg Reed Count': e.avgReedCount })); break;
      case 'ktg-gtg': exportData = data.ktgGtg.map(k => ({ Shed: k.shed, 'Knotting (hrs)': k.knotting, 'Gaitting (hrs)': k.gaitting, 'Reed Changes': k.reedChange, 'Total (hrs)': k.totalHours })); break;
      case 'overall': exportData = data.overall.map(o => ({ Metric: o.metric, Value: o.value, Unit: o.unit })); break;
    }
    exportToExcel({ data: exportData, columns: Object.keys(exportData[0] || {}).map(key => ({ key, header: key })), filename: `${filename}-${activeTab}` });
  };

  const filterData = <T extends { shed: string }>(items: T[]): T[] => {
    if (!searchTerm) return items;
    const lower = searchTerm.toLowerCase();
    return items.filter(item => item.shed.toLowerCase().includes(lower));
  };

  // Process comparison data for daily breakdown
  // Process comparison data for daily breakdown
  const processedComparisonData = useMemo(() => {
    const comparisonData = data?.dailyComparison || [];
    
    // Sort chronologically just in case, using parse from date-fns
    const chartData = [...comparisonData].sort((a, b) => {
      const dateA = parse(a.date, 'dd MMM', new Date());
      const dateB = parse(b.date, 'dd MMM', new Date());
      return dateA.getTime() - dateB.getTime();
    });

    return { 
      chartData, 
      dates: chartData.map(d => d.date)
    };
  }, [data?.dailyComparison]);

  const { chartData, dates } = processedComparisonData;
  const colors = ['#3b82f6', '#10b981', '#f59e0b', '#8b5cf6', '#ef4444', '#06b6d4', '#f43f5e'];

  return (
    <ReportContainer
      title="Summary Reports"
      description={`Shed-wise aggregated performance metrics • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onPrint={handlePrint}
      onExport={handleExport}
    >
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          @page { size: landscape; margin: 10mm; }
          * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
          .print-table { border-collapse: collapse; width: 100%; border: 1px solid black !important; }
          .print-table th, .print-table td { border: 1px solid black !important; padding: 4px 8px; font-size: 10pt; }
          .print-text { font-size: 10pt; color: black !important; }
          .print\\:hidden { display: none !important; }
          .print\\:block { display: block !important; }
        }
        .row-total { background-color: hsl(var(--primary) / 0.1) !important; font-weight: bold; }
      `}} />
      <div className="mb-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          showSearch={true}
          searchPlaceholder="Search shed..."
          onRefresh={fetchData}
          loading={loading}
          className="print:hidden"
        />
      </div>

      <div className="mb-6 flex items-center gap-3 print:hidden">
        <Filter className="h-4 w-4 text-muted-foreground" />
        <span className="text-sm font-medium text-muted-foreground">Filter by Shed:</span>
        <select
          id="shed-filter"
          value={selectedShed}
          onChange={e => setSelectedShed(e.target.value)}
          className="px-3 py-1.5 text-sm rounded-md border border-border bg-background focus:outline-none focus:ring-2 focus:ring-primary"
        >
          <option value="All">All Sheds</option>
          {data?.availableSheds.map(s => (
            <option key={s} value={s}>{s}</option>
          ))}
        </select>
        {selectedShed !== 'All' && <button onClick={() => setSelectedShed('All')} className="text-xs text-primary hover:underline">Clear</button>}
      </div>

      {loading ? (
        <div className="flex flex-col items-center justify-center py-20 border border-dashed rounded-lg bg-muted/5">
          <Loader2 className="h-8 w-8 animate-spin text-primary mb-4" />
          <p className="text-muted-foreground font-medium">Loading summary reports...</p>
        </div>
      ) : error || !data ? (
        <div className="p-20 text-center border border-dashed rounded-lg bg-muted/20">
          <p className="text-destructive font-medium text-lg mb-4">{error || 'No data available'}</p>
          <button onClick={fetchData} className="px-6 py-2 bg-primary text-primary-foreground rounded-full hover:opacity-90 transition-opacity">Retry</button>
        </div>
      ) : (
        <div className="space-y-6">
          {/* Top Metrics Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 print:hidden">
            {data.overall.slice(0, 4).map((item, i) => (
              <GlassCard key={i} className="p-4 border-l-4 border-l-primary">
                <div className="text-xs font-semibold text-muted-foreground uppercase tracking-wider mb-1">{item.metric}</div>
                <div className="text-2xl font-bold flex items-baseline gap-1 text-primary">
                  {item.value.toLocaleString()}
                  <span className="text-sm font-normal text-muted-foreground">{item.unit}</span>
                </div>
              </GlassCard>
            ))}
          </div>

          <GlassCard className="p-3 sm:p-4 lg:p-6">
            <Tabs value={activeTab} onValueChange={handleTabChange}>
              <div className="overflow-x-auto pb-2 scrollbar-none print:hidden">
                <TabsList className="flex w-max min-w-full md:grid md:w-full md:grid-cols-3 lg:grid-cols-7 mb-4">
                  <TabsTrigger value="production">Production</TabsTrigger>
                  <TabsTrigger value="rpm">RPM</TabsTrigger>
                  <TabsTrigger value="efficiency">Efficiency</TabsTrigger>
                  <TabsTrigger value="epi-ppi">EPI/PPI</TabsTrigger>
                  <TabsTrigger value="ktg-gtg">KTG/GTG</TabsTrigger>
                  <TabsTrigger value="overall">Overall</TabsTrigger>
                  <TabsTrigger value="comparison">Comparison (7D)</TabsTrigger>
                </TabsList>
              </div>

              <TabsContent value="production" className="space-y-8">
                {/* 7 Days Trend Graph */}
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:hidden">
                   <div className="space-y-2">
                     <h4 className="text-sm font-bold text-center text-muted-foreground uppercase">Last 7 Days Trend</h4>
                     <div className="h-[250px] bg-muted/5 p-4 rounded-xl border">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.last7DaysTrend}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Bar dataKey="production" fill="hsl(var(--primary))" radius={[4,4,0,0]} name="Meters">
                              <LabelList dataKey="production" position="top" fontSize={10} style={{ fill: 'hsl(var(--foreground))' }} formatter={(v: number) => v > 0 ? v.toLocaleString() : ''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                     </div>
                   </div>

                   <div className="space-y-2">
                     <h4 className="text-sm font-bold text-center text-muted-foreground uppercase">Selected 2 Days Comparison</h4>
                     <div className="h-[250px] bg-muted/5 p-4 rounded-xl border">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={comparisonChartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Bar dataKey="production" fill="hsl(var(--secondary))" radius={[4,4,0,0]} name="Production">
                              <LabelList dataKey="production" position="top" fontSize={10} style={{ fill: 'hsl(var(--foreground))' }} formatter={(v: number) => v > 0 ? v.toLocaleString() : ''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                     </div>
                   </div>
                </div>

                {/* ── Production Variance & RPM Analysis ── */}
                {((data.varianceReasons && data.varianceReasons.length > 0) || (data.varianceReasons7Days && data.varianceReasons7Days.length > 0)) && (
                  <GlassCard className="p-5 border-l-4 border-l-amber-500 shadow-sm print:hidden">
                    <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 mb-3">
                      <h4 className="text-sm font-bold uppercase tracking-wider text-amber-500 flex items-center gap-2">
                        <span className="h-2 w-2 bg-amber-500 rounded-full animate-pulse" />
                        Loom Production Variance & RPM Analysis
                      </h4>
                      
                      {/* Timeframe Selector Switch */}
                      <div className="flex items-center bg-muted/65 p-0.5 rounded-lg border text-xs">
                        <button
                          onClick={() => setVarianceTimeframe('daily')}
                          className={`px-3 py-1 rounded-md font-semibold transition-all duration-200 ${varianceTimeframe === 'daily' ? 'bg-amber-500 text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          Daily (24h)
                        </button>
                        <button
                          onClick={() => setVarianceTimeframe('weekly')}
                          className={`px-3 py-1 rounded-md font-semibold transition-all duration-200 ${varianceTimeframe === 'weekly' ? 'bg-amber-500 text-white shadow-sm' : 'text-muted-foreground hover:text-foreground'}`}
                        >
                          Weekly (7D)
                        </button>
                      </div>
                    </div>
                    
                    <p className="text-xs text-muted-foreground mb-4">
                      {varianceTimeframe === 'daily' 
                        ? "The most significant loom events and RPM changes that impacted today's production compared to yesterday:"
                        : "The most significant loom events and RPM changes that impacted today's production compared to 7 days ago:"}
                    </p>
                    
                    {(() => {
                      const activeReasons = varianceTimeframe === 'daily' 
                        ? data.varianceReasons 
                        : (data.varianceReasons7Days || []);
                      
                      if (activeReasons.length === 0) {
                        return (
                          <div className="text-center py-6 border rounded-xl bg-muted/5">
                            <p className="text-xs text-muted-foreground">No significant production deviations detected over this timeframe.</p>
                          </div>
                        );
                      }

                      return (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4 max-h-[600px] overflow-y-auto pr-2 scrollbar-thin">
                          {activeReasons.slice(0, 10).map((reason, idx) => {
                            const isNegative = reason.change < 0;
                            const isRpm = reason.type.toLowerCase().includes('rpm');
                            const badgeColor = isNegative 
                              ? 'bg-red-500/10 text-red-500 border-red-500/20' 
                              : 'bg-green-500/10 text-green-500 border-green-500/20';
                            const isTrendExpanded = !!expandedTrends[reason.loomNo];

                            return (
                              <div key={idx} className="p-4 rounded-xl border bg-card hover:bg-muted/15 hover:shadow-md transition-all duration-200 flex flex-col gap-3">
                                <div className="flex items-start justify-between gap-3">
                                  <div className="space-y-1">
                                    <div className="flex items-center gap-2">
                                      <span className="font-bold text-sm text-foreground">Loom {reason.loomNo}</span>
                                      <span className={`text-[10px] px-2.5 py-0.5 rounded-full border font-bold uppercase tracking-wider ${badgeColor}`}>
                                        {reason.type}
                                      </span>
                                    </div>
                                    <p className="text-xs text-foreground/90 font-medium leading-relaxed mt-1">{reason.description}</p>
                                  </div>
                                  <div className="text-right whitespace-nowrap">
                                    <span className={`text-sm font-extrabold ${isNegative ? 'text-red-500' : 'text-green-500'}`}>
                                      {isNegative ? '' : '+'}{reason.change.toFixed(1)} {isRpm ? 'RPM' : 'm'}
                                    </span>
                                  </div>
                                </div>

                                {/* ── Contributory Factor Pills ── */}
                                {reason.factors && reason.factors.length > 0 && (
                                  <div className="flex flex-wrap gap-1.5 border-t border-muted/50 pt-2">
                                    {reason.factors.map((factor, fIdx) => (
                                      <span 
                                        key={fIdx} 
                                        className="text-[9px] font-bold uppercase tracking-wider px-2 py-0.5 rounded bg-muted/80 border text-muted-foreground shadow-sm"
                                      >
                                        {factor}
                                      </span>
                                    ))}
                                  </div>
                                )}

                                {/* ── Loss/Gain Attribution Meters ── */}
                                {(() => {
                                  const attFactors = [
                                    { label: 'Downtime Loss', val: reason.downtimeLossMeters, color: 'bg-rose-500' },
                                    { label: 'Speed Loss', val: reason.speedLossMeters, color: 'bg-amber-500' },
                                    { label: 'Efficiency Loss', val: reason.efficiencyLossMeters, color: 'bg-orange-500' },
                                    { label: 'Density/Sort Factor', val: reason.densityLossMeters, color: 'bg-indigo-500' }
                                  ].filter(f => f.val !== undefined && f.val !== null && Math.abs(f.val) > 0.05);

                                  if (attFactors.length === 0) return null;

                                  return (
                                    <div className="space-y-2 bg-muted/30 p-2.5 rounded-lg border border-muted/40 mt-1">
                                      <div className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-widest flex justify-between">
                                        <span>Attributed Variance Factors</span>
                                        <span>Impact (Meters)</span>
                                      </div>
                                      <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-3 gap-y-2 pt-1">
                                        {attFactors.map((f, fIdx) => {
                                          const val = f.val!;
                                          const isNeg = val < 0;
                                          return (
                                            <div key={fIdx} className="space-y-1">
                                              <div className="flex items-center justify-between text-[10px]">
                                                <span className="text-muted-foreground flex items-center gap-1.5 font-medium">
                                                  <span className={`w-1.5 h-1.5 rounded-full ${f.color}`} />
                                                  {f.label}
                                                </span>
                                                <span className={`font-bold ${isNeg ? 'text-red-500' : 'text-green-500'}`}>
                                                  {isNeg ? '' : '+'}{val.toFixed(1)} m
                                                </span>
                                              </div>
                                              <div className="h-1 w-full bg-muted rounded-full overflow-hidden">
                                                <div 
                                                  className={`h-full ${f.color} rounded-full`}
                                                  style={{ width: `${Math.min(100, Math.abs(val) * 2)}%` }}
                                                />
                                              </div>
                                            </div>
                                          );
                                        })}
                                      </div>
                                    </div>
                                  );
                                })()}

                                {/* ── Detention Breakdown Pills ── */}
                                {reason.detentionBreakdown && reason.detentionBreakdown.length > 0 && (
                                  <div className="flex flex-col gap-1.5 mt-1 border-t border-muted/50 pt-2">
                                    <span className="text-[9px] font-extrabold text-muted-foreground uppercase tracking-widest">Downtime Detention Breakdown</span>
                                    <div className="flex flex-wrap gap-1.5">
                                      {reason.detentionBreakdown.map((det, dIdx) => (
                                        <div 
                                          key={dIdx}
                                          title={det.remarks || undefined}
                                          className="group relative flex items-center gap-1 text-[10px] font-medium bg-rose-500/5 text-foreground border border-rose-500/10 rounded-full px-2.5 py-0.5 hover:bg-rose-500/10 transition-colors"
                                        >
                                          <span className="h-1.5 w-1.5 rounded-full bg-rose-500" />
                                          <span className="font-bold text-rose-500">{det.category}:</span> {det.minutes.toFixed(0)}m
                                          {det.remarks && (
                                            <span className="text-[9px] text-muted-foreground italic max-w-[120px] truncate ml-1 group-hover:max-w-none group-hover:whitespace-normal transition-all">
                                              ({det.remarks})
                                            </span>
                                          )}
                                        </div>
                                      ))}
                                    </div>
                                  </div>
                                )}

                                {/* ── Knotting & Gaitting Activity context ── */}
                                {((reason.knottingHours && reason.knottingHours > 0) || (reason.gaittingHours && reason.gaittingHours > 0)) && (
                                  <div className="flex flex-col gap-1.5 mt-1 border-t border-muted/50 pt-2">
                                    <span className="text-[9px] font-extrabold text-muted-foreground uppercase tracking-widest">Knotting / Gaitting Activities</span>
                                    <div className="flex flex-wrap gap-2">
                                      {reason.knottingHours && reason.knottingHours > 0 && (
                                        <div 
                                          title={reason.knottingRemarks || undefined}
                                          className="flex items-center gap-1.5 text-[10px] font-semibold bg-blue-500/5 text-blue-500 border border-blue-500/10 rounded px-2.5 py-0.5 hover:bg-blue-500/10 transition-colors"
                                        >
                                          <span className="w-1.5 h-1.5 bg-blue-500 rounded-full" />
                                          Knotting: {reason.knottingHours.toFixed(1)}h
                                          {reason.knottingRemarks && <span className="text-[9px] font-normal text-muted-foreground italic ml-1">({reason.knottingRemarks})</span>}
                                        </div>
                                      )}
                                      {reason.gaittingHours && reason.gaittingHours > 0 && (
                                        <div 
                                          title={reason.gaittingRemarks || undefined}
                                          className="flex items-center gap-1.5 text-[10px] font-semibold bg-purple-500/5 text-purple-500 border border-purple-500/10 rounded px-2.5 py-0.5 hover:bg-purple-500/10 transition-colors"
                                        >
                                          <span className="w-1.5 h-1.5 bg-purple-500 rounded-full" />
                                          Gaitting: {reason.gaittingHours.toFixed(1)}h
                                          {reason.gaittingRemarks && <span className="text-[9px] font-normal text-muted-foreground italic ml-1">({reason.gaittingRemarks})</span>}
                                        </div>
                                      )}
                                    </div>
                                  </div>
                                )}

                                {/* ── 7-Day Performance Trend Graph ── */}
                                <button 
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    toggleLoomTrend(reason.loomNo);
                                  }}
                                  className={`mt-2 flex items-center justify-center gap-1.5 w-full py-1.5 text-[10px] font-bold uppercase tracking-wider rounded-lg border transition-all duration-200 ${
                                    isTrendExpanded 
                                      ? 'text-amber-600 bg-amber-500/10 border-amber-500/20 hover:bg-amber-500/20' 
                                      : 'text-amber-500 bg-amber-500/5 hover:bg-amber-500/10 border-amber-500/10'
                                  }`}
                                >
                                  {isTrendExpanded ? 'Hide 7D Trend Graph' : 'View 7D Trend Graph'}
                                  <span className={`transition-transform duration-200 ${isTrendExpanded ? 'rotate-180' : ''}`}>▼</span>
                                </button>

                                {isTrendExpanded && reason.dailyTrend && reason.dailyTrend.length > 0 && (
                                  <div className="mt-2 p-2 bg-muted/20 border border-muted/50 rounded-lg space-y-2">
                                    <div className="text-[10px] font-extrabold text-muted-foreground uppercase tracking-widest text-center">
                                      7-Day Loom Performance History (Meters & Eff%)
                                    </div>
                                    <div className="h-[150px] w-full">
                                      <ResponsiveContainer width="100%" height="100%">
                                        <ComposedChart data={reason.dailyTrend} margin={{ top: 10, right: -5, left: -15, bottom: 0 }}>
                                          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                                          <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={9} tickLine={false} />
                                          <YAxis yAxisId="left" stroke="#f59e0b" fontSize={9} tickLine={false} axisLine={false} />
                                          <YAxis yAxisId="right" orientation="right" domain={[0, 100]} stroke="#10b981" fontSize={9} tickLine={false} axisLine={false} />
                                          <Tooltip 
                                            contentStyle={{ 
                                              backgroundColor: 'hsl(var(--card))', 
                                              border: '1px solid hsl(var(--border))', 
                                              borderRadius: 8,
                                              fontSize: 10
                                            }} 
                                          />
                                          <Area yAxisId="left" type="monotone" dataKey="production" fill={`url(#colorProd-${reason.loomNo})`} stroke="#f59e0b" strokeWidth={1.5} name="Production (m)" />
                                          <Line yAxisId="right" type="monotone" dataKey="efficiency" stroke="#10b981" strokeWidth={2} dot={{ r: 2 }} name="Efficiency (%)" />
                                          <defs>
                                            <linearGradient id={`colorProd-${reason.loomNo}`} x1="0" y1="0" x2="0" y2="1">
                                              <stop offset="5%" stopColor="#f59e0b" stopOpacity={0.2}/>
                                              <stop offset="95%" stopColor="#f59e0b" stopOpacity={0}/>
                                            </linearGradient>
                                          </defs>
                                        </ComposedChart>
                                      </ResponsiveContainer>
                                    </div>
                                  </div>
                                )}
                              </div>
                            );
                          })}
                        </div>
                      );
                    })()}
                  </GlassCard>
                )}

                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 print:hidden">
                   <div className="space-y-2">
                     <h4 className="text-sm font-bold text-center text-muted-foreground uppercase">Shift-wise Production</h4>
                     <div className="h-[250px] bg-muted/5 p-4 rounded-xl border">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={data.shiftWiseData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="shift" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Bar dataKey="production" fill="#8b5cf6" radius={[4,4,0,0]} name="Meters">
                              <LabelList dataKey="production" position="top" fontSize={10} style={{ fill: 'hsl(var(--foreground))' }} formatter={(v: number) => v > 0 ? v.toLocaleString() : ''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                     </div>
                   </div>

                   <div className="space-y-2">
                     <h4 className="text-sm font-bold text-center text-muted-foreground uppercase">Shed-wise Production</h4>
                     <div className="h-[250px] bg-muted/5 p-4 rounded-xl border">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={combinedProdData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                            <Tooltip contentStyle={tooltipStyle} />
                            <Bar dataKey="today" fill="#10b981" radius={[4,4,0,0]} name="Meters">
                              <LabelList dataKey="today" position="top" fontSize={10} angle={-90} offset={12} style={{ fill: 'hsl(var(--foreground))' }} formatter={(v: number) => v > 0 ? v.toLocaleString() : ''} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                     </div>
                   </div>
                </div>

                <DataTable 
                  data={filterData(data.production)} 
                  columns={prodCols} 
                  keyField="shed" 
                  rowClassName={(row) => row.shed === 'TOTAL' ? 'row-total' : ''}
                />
              </TabsContent>

              <TabsContent value="rpm" className="space-y-4">
                <div className="h-[250px] bg-muted/5 p-4 rounded-xl border print:hidden">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.rpm.filter(r => r.shed !== 'TOTAL')}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="avgRPM" fill="hsl(var(--primary))" radius={[4,4,0,0]} name="Avg RPM">
                        <LabelList dataKey="avgRPM" position="top" fontSize={10} angle={-90} offset={12} style={{ fill: 'hsl(var(--foreground))' }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <DataTable 
                  data={filterData(data.rpm)} 
                  columns={rpmCols} 
                  keyField="shed" 
                  rowClassName={(row) => row.shed === 'TOTAL' ? 'row-total' : ''}
                />
              </TabsContent>

              <TabsContent value="efficiency" className="space-y-4">
                <div className="h-[250px] bg-muted/5 p-4 rounded-xl border print:hidden">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.efficiency.filter(e => e.shed !== 'TOTAL')}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} domain={[0, 100]} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Bar dataKey="today" fill="#10b981" radius={[4,4,0,0]} name="Today %">
                        <LabelList dataKey="today" position="top" fontSize={10} angle={-90} offset={12} style={{ fill: 'hsl(var(--foreground))' }} formatter={(v: number) => `${v.toFixed(1)}%`} />
                      </Bar>
                      <Bar dataKey="mtd" fill="#3b82f6" radius={[4,4,0,0]} name="MTD %">
                        <LabelList dataKey="mtd" position="top" fontSize={10} angle={-90} offset={12} style={{ fill: 'hsl(var(--foreground))' }} formatter={(v: number) => `${v.toFixed(1)}%`} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <DataTable 
                  data={filterData(data.efficiency)} 
                  columns={effCols} 
                  keyField="shed" 
                  rowClassName={(row) => row.shed === 'TOTAL' ? 'row-total' : ''}
                />
              </TabsContent>

              <TabsContent value="epi-ppi" className="space-y-4">
                <DataTable data={filterData(data.epiPpi)} columns={epiCols} keyField="shed" />
              </TabsContent>

              <TabsContent value="ktg-gtg" className="space-y-4">
                <div className="h-[250px] bg-muted/5 p-4 rounded-xl border print:hidden">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.ktgGtg.filter(k => k.shed !== 'TOTAL')}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Bar dataKey="knottingCount" stackId="a" fill="#3b82f6" name="Knotting (Count)">
                        <LabelList dataKey="knottingCount" position="center" fill="white" fontSize={10} formatter={(v: number) => v > 0 ? v.toString() : ''} />
                      </Bar>
                      <Bar dataKey="gaittingCount" stackId="a" fill="#f59e0b" radius={[4,4,0,0]} name="Gaitting (Count)">
                        <LabelList dataKey="gaittingCount" position="center" fill="white" fontSize={10} formatter={(v: number) => v > 0 ? v.toString() : ''} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
                <DataTable data={filterData(data.ktgGtg)} columns={ktgCols} keyField="shed" />
              </TabsContent>

              <TabsContent value="overall" className="space-y-4">
                <DataTable data={data.overall} columns={overallCols} keyField="metric" />
              </TabsContent>

              <TabsContent value="comparison" className="space-y-12">
                 <div className="flex flex-col gap-2 mb-6">
                    <h2 className="text-xl font-bold text-primary">Plant Performance Comparison (Last 7 Days)</h2>
                    <p className="text-sm text-muted-foreground">Graphical representation of daily plant-wide performance trends over the last week.</p>
                 </div>

                 <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
                    {/* 1. Avg Pick */}
                    <GlassCard className="p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="h-4 w-1.5 bg-blue-500 rounded-full" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Average Pick (Trend)</h3>
                      </div>
                      <div className="h-[320px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(var(--muted)/0.2)' }} />
                            <Bar dataKey="avgPick" fill="#3b82f6" radius={[4, 4, 0, 0]} name="Avg Pick">
                               <LabelList dataKey="avgPick" position="top" fontSize={10} fill="hsl(var(--foreground))" />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </GlassCard>

                    {/* 2. Avg EPI */}
                    <GlassCard className="p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="h-4 w-1.5 bg-emerald-500 rounded-full" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Average EPI (Trend)</h3>
                      </div>
                      <div className="h-[320px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(var(--muted)/0.2)' }} />
                            <Bar dataKey="avgEPI" fill="#10b981" radius={[4, 4, 0, 0]} name="Avg EPI">
                               <LabelList dataKey="avgEPI" position="top" fontSize={10} fill="hsl(var(--foreground))" />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </GlassCard>

                    {/* 3. Avg RPM */}
                    <GlassCard className="p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="h-4 w-1.5 bg-amber-500 rounded-full" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Average RPM (Trend)</h3>
                      </div>
                      <div className="h-[320px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(var(--muted)/0.2)' }} />
                            <Bar dataKey="avgRPM" fill="#f59e0b" radius={[4, 4, 0, 0]} name="Avg RPM">
                               <LabelList dataKey="avgRPM" position="top" fontSize={10} fill="hsl(var(--foreground))" />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </GlassCard>

                    {/* 4. Total Production */}
                    <GlassCard className="p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="h-4 w-1.5 bg-indigo-500 rounded-full" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Total Production (Mtrs)</h3>
                      </div>
                      <div className="h-[320px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(var(--muted)/0.2)' }} />
                            <Bar dataKey="totalProduction" fill="#6366f1" radius={[4, 4, 0, 0]} name="Production">
                               <LabelList dataKey="totalProduction" position="top" fontSize={10} fill="hsl(var(--foreground))" />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </GlassCard>

                    {/* 5. Total Pick */}
                    <GlassCard className="p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="h-4 w-1.5 bg-purple-500 rounded-full" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Total Pick (Trend)</h3>
                      </div>
                      <div className="h-[320px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} tickFormatter={(v: number) => `${(v / 10000000).toFixed(2)} Cr`} />
                            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(var(--muted)/0.2)' }} formatter={(value: number, name: string) => name === "Total Pick" ? [`${(value / 10000000).toFixed(3)} Cr`, name] : [value, name]} />
                            <Bar dataKey="totalPick" fill="#a855f7" radius={[4, 4, 0, 0]} name="Total Pick">
                               <LabelList dataKey="totalPick" position="top" fontSize={10} fill="hsl(var(--foreground))" formatter={(v: number) => `${(v / 10000000).toFixed(2)} Cr`} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </GlassCard>

                    {/* 6. Daily Efficiency */}
                    <GlassCard className="p-6 space-y-4">
                      <div className="flex items-center gap-2 mb-4">
                        <div className="h-4 w-1.5 bg-rose-500 rounded-full" />
                        <h3 className="text-sm font-bold uppercase tracking-wider text-foreground">Daily Efficiency (%)</h3>
                      </div>
                      <div className="h-[320px]">
                        <ResponsiveContainer width="100%" height="100%">
                          <BarChart data={chartData}>
                            <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                            <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <YAxis domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={11} axisLine={false} tickLine={false} />
                            <Tooltip contentStyle={tooltipStyle} cursor={{ fill: 'hsl(var(--muted)/0.2)' }} />
                            <Bar dataKey="avgEfficiency" fill="#f43f5e" radius={[4, 4, 0, 0]} name="Efficiency">
                               <LabelList dataKey="avgEfficiency" position="top" fontSize={10} fill="hsl(var(--foreground))" formatter={(v: number) => `${v}%`} />
                            </Bar>
                          </BarChart>
                        </ResponsiveContainer>
                      </div>
                    </GlassCard>
                 </div>
              </TabsContent>
            </Tabs>
          </GlassCard>
        </div>
      )}
    </ReportContainer>
  );
}
