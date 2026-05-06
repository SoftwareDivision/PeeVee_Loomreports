import { useState, useEffect, useMemo } from 'react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { useSearchParams } from 'react-router-dom';
import { DateRange } from 'react-day-picker';
import { motion } from 'framer-motion';
import { Loader2, Ruler, Maximize, Hash, BarChart2, TrendingUp, Layers } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { StatCard } from '@/components/ui/stat-card';
import { ReportContainer } from '@/components/reports/ReportContainer';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LabelList,
  PieChart,
  Pie,
  Cell,
  LineChart,
  Line,
  ComposedChart,
  Area,
  AreaChart as RechartsAreaChart
} from 'recharts';

interface ReedSpaceSummary {
  reedSpace: number;
  loomWidth: string;
  loomNos: string;
  runningLoomNos: string;
  count: number;
  runningCount: number;
  totalProduction: number;
  averageEfficiency: number;
}

interface ReedSpaceRange {
  range: string;
  loomWidth: string;
  loomNos: string;
  loomCount: number;
  runningCount: number;
  avgReedSpace: number;
}

interface LoomGroupReedSpace {
  groupName: string;
  distribution: ReedSpaceSummary[];
  totalLooms: number;
  totalRunning: number;
  avgReedSpace: number;
  totalProduction: number;
  avgEfficiency: number;
}

interface ReedSpaceReport {
  summary190cm: ReedSpaceSummary[];
  summary210cm: ReedSpaceSummary[];
  summaryOverall: ReedSpaceSummary[];
  summaryBelow74: ReedSpaceSummary[];
  ranges: ReedSpaceRange[];
  groupDistribution: LoomGroupReedSpace[];
  grandAvgReedSpace: number;
  grandAvgWidth: number;
  totalLoomCount: number;
  totalRunningLooms: number;
  totalProduction: number;
  overallEfficiency: number;
  allLooms: any[];
}

const TAB_MAP: Record<string, { label: string; dataKey: keyof ReedSpaceReport }> = {
  'overall': { label: 'Overall Summary', dataKey: 'summaryOverall' },
  '190cm': { label: '190 cm Machine', dataKey: 'summary190cm' },
  '210cm': { label: '210 cm Machine', dataKey: 'summary210cm' },
  'below-74': { label: 'Below 74.5" (210cm)', dataKey: 'summaryBelow74' },
  'ranges': { label: 'Range Summary', dataKey: 'ranges' },
  'group-wise': { label: 'Group-wise Analysis', dataKey: 'groupDistribution' },
};

export default function ReedSpaceReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const [data, setData] = useState<ReedSpaceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState(searchParams.get('tab') || 'overall');
  const [searchTerm, setSearchTerm] = useState('');
  const [date, setDate] = useState<Date | undefined>(new Date());
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: new Date()
  });
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [shift, setShift] = useState<string>('');

  useEffect(() => {
    const tab = searchParams.get('tab');
    if (tab && TAB_MAP[tab]) {
      setActiveTab(tab);
    }
  }, [searchParams]);

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    setSearchParams({ tab: val });
  };

  useEffect(() => { fetchData(); }, [date, dateRange, filterMode, shift]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterMode === 'current' && date) {
        params.append('date', format(date, 'yyyy-MM-dd'));
      } else if (filterMode === 'month' && date) {
        params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterMode === 'custom' && dateRange?.from) {
        params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        if (dateRange.to) params.append('endDate', format(dateRange.to, 'yyyy-MM-dd'));
      }

      if (shift && shift !== 'All') {
        params.append('shift', shift);
      }
      
      const res = await api.get(`/api/Reports/reed-space?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch reed space data');
      const d = await res.json();
      setData(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  const currentTabData = useMemo(() => {
    if (!data) return [];
    const key = TAB_MAP[activeTab]?.dataKey || 'summaryOverall';
    return (data[key] as any[]) || [];
  }, [data, activeTab]);

  const filteredData = useMemo(() => {
    if (!searchTerm) return currentTabData;
    const term = searchTerm.toLowerCase();
    return currentTabData.filter((r: any) =>
      String(r.groupName ?? r.loomNos ?? r.range ?? r.reedSpace ?? '').toLowerCase().includes(term)
    );
  }, [currentTabData, searchTerm]);

  // --- Charts Logic ---
  const distributionChartData = useMemo(() => {
    if (!data) return [];
    const total190 = data.summary190cm.reduce((acc, curr) => acc + curr.count, 0);
    const total210 = data.summary210cm.reduce((acc, curr) => acc + curr.count, 0);
    return [
      { name: '190 cm', value: total190 },
      { name: '210 cm', value: total210 },
    ];
  }, [data]);

  const rangeChartData = useMemo(() => {
    if (!data) return [];
    return data.ranges.map(r => ({
      name: r.range,
      count: r.loomCount,
      running: r.runningCount,
      avgRS: r.avgReedSpace
    }));
  }, [data]);

  const efficiencyVsReedSpaceData = useMemo(() => {
    if (!data) return [];
    return data.summaryOverall
      .filter(s => s.averageEfficiency > 0)
      .map(s => ({
        reedSpace: s.reedSpace,
        efficiency: s.averageEfficiency,
        production: s.totalProduction,
        count: s.count
      }))
      .sort((a, b) => a.reedSpace - b.reedSpace);
  }, [data]);

  const groupComparisonData = useMemo(() => {
    if (!data) return [];
    return data.groupDistribution.map(g => ({
      name: g.groupName,
      total: g.totalLooms,
      running: g.totalRunning,
      efficiency: g.avgEfficiency,
      production: g.totalProduction
    }));
  }, [data]);

  const handleExport = () => {
    const tabLabel = TAB_MAP[activeTab]?.label || 'Reed Space';
    const cols = getColumnsForTab(activeTab);
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: cols,
      filename: `reed-space-${activeTab}`,
      sheetName: tabLabel,
    });
  };

  const handlePrint = () => {
    const tabLabel = TAB_MAP[activeTab]?.label || activeTab;
    handlePrintReport({
      title: `${tabLabel} - Reed Space Reports`,
      dateLabel: filterMode === 'current' ? format(date || new Date(), 'dd.MM.yyyy') : 'Range View',
    });
  };

  const summaryCols = [
    { key: 'reedSpace', header: 'Reed Space (inch)', align: 'right' as const, render: (v: any) => Number(v).toFixed(2), sortable: true },
    { key: 'loomWidth', header: 'Loom Width (cm)', align: 'right' as const },
    { key: 'loomNos', header: 'All Loom Numbers', className: 'max-w-md print:max-w-xs' },
    { key: 'count', header: 'Loom Count', align: 'center' as const, sortable: true },
    { key: 'runningCount', header: 'Running Count', align: 'center' as const, sortable: true },
  ];

  const below74Cols = [
    { key: 'reedSpace', header: 'Reed Space (inch)', align: 'right' as const, render: (v: any) => Number(v).toFixed(2), sortable: true },
    { key: 'loomWidth', header: 'Loom Width (cm)', align: 'right' as const },
    { key: 'runningLoomNos', header: 'Running Loom Numbers', className: 'max-w-md' },
    { key: 'count', header: 'Total Loom Count', align: 'center' as const, sortable: true },
  ];

  const rangeCols = [
    { key: 'range', header: 'Range (inch)', sortable: true },
    { key: 'loomWidth', header: 'Loom Width (cm)', align: 'right' as const },
    { key: 'loomCount', header: 'Total Loom Count', align: 'center' as const, sortable: true },
    { key: 'runningCount', header: 'Running Loom Count', align: 'center' as const, sortable: true },
    { key: 'avgReedSpace', header: 'Avg RS', align: 'right' as const, render: (v: any) => Number(v).toFixed(2) },
  ];

  const groupCols = [
    { key: 'groupName', header: 'Loom Group', sortable: true },
    { key: 'totalLooms', header: 'Total Looms', align: 'center' as const, sortable: true },
    { key: 'totalRunning', header: 'Running Count', align: 'center' as const, sortable: true },
    { key: 'totalProduction', header: 'Total Production', align: 'right' as const, render: (v: any) => Number(v).toLocaleString(), sortable: true },
    { key: 'avgEfficiency', header: 'Avg Efficiency', align: 'right' as const, render: (v: any) => Number(v).toFixed(2) + '%', sortable: true },
  ];

  const getColumnsForTab = (tab: string) => {
    if (tab === 'ranges') return rangeCols;
    if (tab === 'group-wise') return groupCols;
    if (tab === 'below-74') return below74Cols;
    return summaryCols;
  };

  const renderFooterRow = (items: any[], cols: any[]) => {
    if (!items.length) return null;
    const totalCount = items.reduce((acc, curr) => acc + (curr.count || curr.loomCount || curr.totalLooms || 0), 0);
    const totalRunning = items.reduce((acc, curr) => acc + (curr.runningCount || curr.totalRunning || curr.runningCount || 0), 0);
    const totalProd = items.reduce((acc, curr) => acc + (curr.totalProduction || 0), 0);
    const avgEff = items.filter(i => (i.averageEfficiency || i.avgEfficiency || 0) > 0).length > 0
      ? items.reduce((acc, curr) => acc + (curr.averageEfficiency || curr.avgEfficiency || 0), 0) / items.filter(i => (i.averageEfficiency || i.avgEfficiency || 0) > 0).length
      : 0;

    return (
      <tr className="print:bg-gray-100">
        {cols.map((col, idx) => {
          let content = '';
          if (idx === 0) content = 'GRAND TOTAL';
          else if (col.header === 'Loom Count' || col.header === 'Total Loom Count' || col.header === 'Total Looms') content = totalCount.toString();
          else if (col.header === 'Running Count' || col.header === 'Running Loom Count') content = totalRunning.toString();
          else if (col.header === 'Total Production') content = totalProd.toFixed(2);
          else if (col.header === 'Avg Efficiency') content = avgEff.toFixed(2) + '%';

          return (
            <td key={idx} className={`px-4 py-3 text-sm font-bold ${col.align === 'right' ? 'text-right' : col.align === 'center' ? 'text-center' : 'text-left'}`}>
              {content}
            </td>
          );
        })}
      </tr>
    );
  };

  if (loading) return (
    <ReportContainer title="Reed Space Reports" onPrint={handlePrint} onExport={handleExport}>
      <div className="flex items-center justify-center py-20">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading reed space reports...</span>
      </div>
    </ReportContainer>
  );

  if (error || !data) return (
    <ReportContainer title="Reed Space Reports" onPrint={handlePrint} onExport={handleExport}>
      <GlassCard className="p-8 text-center border-none shadow-none">
        <p className="text-destructive mb-4">{error || 'No data'}</p>
        <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
      </GlassCard>
    </ReportContainer>
  );

  const chartView = (
    <div className="space-y-6 mb-8 w-full no-print">
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-6 text-center flex items-center justify-center gap-2">
            <Layers className="h-5 w-5 text-primary" /> Machine Category Distribution
          </h3>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={distributionChartData}
                  cx="50%"
                  cy="45%"
                  innerRadius={70}
                  outerRadius={100}
                  paddingAngle={8}
                  dataKey="value"
                  stroke="none"
                >
                  {distributionChartData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? 'hsl(var(--chart-1))' : 'hsl(var(--chart-2))'} />
                  ))}
                  <LabelList dataKey="value" position="outside" offset={15} style={{ fill: 'hsl(var(--foreground))', fontWeight: 600 }} />
                </Pie>
                <Tooltip 
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} 
                  itemStyle={{ fontWeight: 600 }}
                />
                <Legend verticalAlign="bottom" align="center" iconType="circle" wrapperStyle={{ paddingTop: '20px' }} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-6 text-center flex items-center justify-center gap-2">
            <BarChart2 className="h-5 w-5 text-primary" /> Group-wise Production & Efficiency
          </h3>
          <div className="h-[320px]">
            <ResponsiveContainer width="100%" height="100%">
              <ComposedChart data={groupComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} domain={[0, 110]} />
                <Tooltip 
                   contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} 
                />
                <Legend />
                <Bar yAxisId="left" dataKey="production" name="Production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={40} />
                <Line yAxisId="right" type="monotone" dataKey="efficiency" name="Efficiency %" stroke="hsl(var(--chart-3))" strokeWidth={3} dot={{ r: 4, strokeWidth: 2, fill: '#fff' }} />
              </ComposedChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="p-6 lg:col-span-2">
          <h3 className="text-lg font-semibold mb-6 text-center flex items-center justify-center gap-2">
            <Maximize className="h-5 w-5 text-primary" /> Reed Space Range Distribution
          </h3>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={rangeChartData} margin={{ bottom: 20 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
                <Tooltip 
                   contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} 
                />
                <Legend verticalAlign="top" align="right" />
                <Bar dataKey="count" name="Total Looms" fill="hsl(var(--muted))" radius={[4, 4, 0, 0]} barSize={45}>
                  <LabelList dataKey="count" position="top" style={{ fontSize: 10, fill: 'hsl(var(--foreground))' }} />
                </Bar>
                <Bar dataKey="running" name="Running Looms" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={45}>
                  <LabelList dataKey="running" position="top" style={{ fontSize: 10, fill: 'hsl(var(--foreground))' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        <GlassCard className="p-6 lg:col-span-2">
          <h3 className="text-lg font-semibold mb-6 text-center flex items-center justify-center gap-2">
            <TrendingUp className="h-5 w-5 text-primary" /> Performance Profile by Reed Space
          </h3>
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <RechartsAreaChart data={efficiencyVsReedSpaceData}>
                <defs>
                  <linearGradient id="colorEff" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.3}/>
                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="reedSpace" stroke="hsl(var(--muted-foreground))" fontSize={11} label={{ value: 'Reed Space (Inch)', position: 'insideBottom', offset: -10 }} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={11} domain={[0, 110]} label={{ value: 'Efficiency %', angle: -90, position: 'insideLeft' }} />
                <Tooltip 
                   contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} 
                />
                <Area type="monotone" dataKey="efficiency" stroke="hsl(var(--primary))" strokeWidth={3} fillOpacity={1} fill="url(#colorEff)" dot={{ r: 4, fill: 'hsl(var(--primary))' }} />
              </RechartsAreaChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </div>
    </div>
  );

  const tableView = (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="mt-2">
      <div className="overflow-x-auto pb-2 scrollbar-none no-print">
        <TabsList className="flex w-max min-w-full md:grid md:w-full md:grid-cols-3 lg:grid-cols-6 mb-4">
          {Object.entries(TAB_MAP).map(([key, { label }]) => (
            <TabsTrigger key={key} value={key} className="px-4 whitespace-nowrap">{label}</TabsTrigger>
          ))}
        </TabsList>
      </div>
      {Object.entries(TAB_MAP).map(([key, { dataKey }]) => (
        <TabsContent key={key} value={key}>
          {key === 'group-wise' ? (
            <div className="space-y-12">
               {data.groupDistribution.map((group, gIdx) => (
                <div key={gIdx} className="space-y-4">
                   <div className="flex items-center justify-between border-b border-primary/20 pb-2">
                    <h3 className="text-xl font-bold text-primary flex items-center gap-2">
                      <Layers className="h-6 w-6" /> {group.groupName}
                    </h3>
                    <div className="flex gap-4 text-sm font-medium bg-muted/30 px-3 py-1 rounded-full">
                      <span>Total: <span className="text-primary">{group.totalLooms}</span></span>
                      <span>Running: <span className="text-success">{group.totalRunning}</span></span>
                      <span>Avg RS: <span className="text-primary">{group.avgReedSpace}"</span></span>
                    </div>
                  </div>
                  <DataTable
                    data={group.distribution}
                    columns={summaryCols}
                    keyField="reedSpace"
                    renderFooter={() => renderFooterRow(group.distribution, summaryCols)}
                    message={data.message}
                  />
                </div>
              ))}
            </div>
          ) : (
            <DataTable
              data={key === activeTab ? filteredData : (data as any)[dataKey]}
              columns={getColumnsForTab(key)}
              keyField={key === 'ranges' ? 'range' : 'reedSpace'}
              renderFooter={() => renderFooterRow(key === activeTab ? filteredData : (data as any)[dataKey], getColumnsForTab(key))}
              message={data.message}
            />
          )}
        </TabsContent>
      ))}
    </Tabs>
  );

  return (
    <ReportContainer
      title="Reed Space Analysis Report"
      description={`Dimensional distribution & operational performance • ${TAB_MAP[activeTab]?.label || activeTab}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={chartView}
      tableView={tableView}
    >
      <style dangerouslySetInnerHTML={{
        __html: `
        @media print {
          @page { size: landscape; margin: 10mm; }
          .no-print { display: none !important; }
          .print-only { display: block !important; }
        }
      `}} />

      <div className="mb-4">
        <ReportFilterBar
          showDate={true}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          showShift={true}
          shift={shift}
          onShiftChange={setShift}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search loom or group..."
          onRefresh={fetchData}
          loading={loading}
          className="print:hidden"
        />
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 mb-6 print:hidden">
        <StatCard title="Total Looms" value={data.totalLoomCount} icon={Hash} />
        <StatCard title="Running Looms" value={data.totalRunningLooms} icon={TrendingUp} />
        <StatCard title="Avg Reed Space" value={`${data.grandAvgReedSpace}"`} icon={Maximize} />
        <StatCard title="Overall Efficiency" value={`${data.overallEfficiency}%`} icon={BarChart2} />
      </div>

    </ReportContainer>
  );
}
