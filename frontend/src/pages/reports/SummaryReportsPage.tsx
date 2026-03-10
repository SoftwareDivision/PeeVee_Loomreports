import { useState, useEffect, useMemo } from 'react';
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
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcNow } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { handlePrintReport } from '@/utils/printUtils';

interface SummaryReport {
  availableSheds: string[];
  rpm: { shed: string; avgRPM: number; targetRPM: number; variance: number; loomCount: number }[];
  production: { shed: string; today: number; mtd: number; ytd: number; avgDaily: number }[];
  epiPpi: { shed: string; avgEPI: number; avgPPI: number; avgReedCount: number }[];
  efficiency: { shed: string; today: number; mtd: number; target: number; trend: string }[];
  ktgGtg: { shed: string; knotting: number; gaitting: number; reedChange: number; totalHours: number }[];
  overall: { metric: string; value: number; unit: string }[];
}

export default function SummaryReportsPage() {
  const [data, setData] = useState<SummaryReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedShed, setSelectedShed] = useState<string>('All');
  const [searchTerm, setSearchTerm] = useState('');
  const [date, setDate] = useState<Date>(subDays(getUtcNow(), 1));
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
  });

  // Sync activeTab with URL
  const tabs = ['production', 'rpm', 'efficiency', 'epi-ppi', 'ktg-gtg', 'overall'];
  const [activeTab, setActiveTab] = useState(() => {
    const params = new URLSearchParams(window.location.search);
    const tab = params.get('view');
    return tabs.includes(tab || '') ? tab! : 'production';
  });

  const handleTabChange = (val: string) => {
    setActiveTab(val);
    const params = new URLSearchParams(window.location.search);
    params.set('view', val);
    window.history.replaceState(null, '', `${window.location.pathname}?${params.toString()}`);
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
    { key: 'shed' as const, header: 'Shed' },
    { key: 'avgRPM' as const, header: 'Avg RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'targetRPM' as const, header: 'Target RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(0) },
    {
      key: 'variance' as const, header: 'Variance', align: 'right' as const, render: (v: unknown) => {
        const n = Number(v);
        return <span className={n >= 0 ? 'text-green-400' : 'text-red-400'}>{n >= 0 ? '+' : ''}{n.toFixed(1)}</span>;
      }
    },
    { key: 'loomCount' as const, header: 'Looms', align: 'right' as const },
  ];

  const prodCols = [
    { key: 'shed' as const, header: 'Shed' },
    { key: 'today' as const, header: 'Today (m)', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'mtd' as const, header: 'MTD (m)', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'ytd' as const, header: 'YTD (m)', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'avgDaily' as const, header: 'Avg Daily', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(0) },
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
    { key: 'shed' as const, header: 'Shed' },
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
    { key: 'shed' as const, header: 'Shed' },
    { key: 'knotting' as const, header: 'Knotting (hrs)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'gaitting' as const, header: 'Gaitting (hrs)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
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
  const combinedProdData = data?.production.map(p => ({
    ...p,
    efficiency: data.efficiency.find(e => e.shed === p.shed)?.today ?? 0
  })) ?? [];

  const handlePrint = () => {
    const tabLabel = activeTab.charAt(0).toUpperCase() + activeTab.slice(1);
    handlePrintReport({
      title: `${tabLabel} - Summary Reports`,
      dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
    });
  };

  // Export handler
  const handleExport = () => {
    if (!data) return;

    let exportData: Record<string, unknown>[] = [];
    let filename = `summary-report-${format(date, 'yyyy-MM-dd')}`;

    switch (activeTab) {
      case 'production':
        exportData = data.production.map(p => ({
          Shed: p.shed,
          'Today (m)': p.today,
          'MTD (m)': p.mtd,
          'YTD (m)': p.ytd,
          'Avg Daily': p.avgDaily,
        }));
        break;
      case 'rpm':
        exportData = data.rpm.map(r => ({
          Shed: r.shed,
          'Avg RPM': r.avgRPM,
          'Target RPM': r.targetRPM,
          Variance: r.variance,
          'Loom Count': r.loomCount,
        }));
        break;
      case 'efficiency':
        exportData = data.efficiency.map(e => ({
          Shed: e.shed,
          'Today %': e.today,
          'MTD %': e.mtd,
          'Target %': e.target,
          Trend: e.trend,
        }));
        break;
      case 'epi-ppi':
        exportData = data.epiPpi.map(e => ({
          Shed: e.shed,
          'Avg EPI': e.avgEPI,
          'Avg PPI': e.avgPPI,
          'Avg Reed Count': e.avgReedCount,
        }));
        break;
      case 'ktg-gtg':
        exportData = data.ktgGtg.map(k => ({
          Shed: k.shed,
          'Knotting (hrs)': k.knotting,
          'Gaitting (hrs)': k.gaitting,
          'Reed Changes': k.reedChange,
          'Total (hrs)': k.totalHours,
        }));
        break;
      case 'overall':
        exportData = data.overall.map(o => ({
          Metric: o.metric,
          Value: o.value,
          Unit: o.unit,
        }));
        break;
    }

    exportToExcel({
      data: exportData,
      columns: Object.keys(exportData[0] || {}).map(key => ({ key, header: key })),
      filename: `${filename}-${activeTab}`,
    });
  };

  // Client-side filtering for each tab
  const filterData = <T extends { shed: string }>(items: T[]): T[] => {
    if (!searchTerm) return items;
    const lower = searchTerm.toLowerCase();
    return items.filter(item => item.shed.toLowerCase().includes(lower));
  };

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

      {/* Shed Filter */}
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
        {selectedShed !== 'All' && (
          <button
            onClick={() => setSelectedShed('All')}
            className="text-xs text-primary hover:underline"
          >
            Clear
          </button>
        )}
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
        <GlassCard className="p-3 sm:p-4 lg:p-6">
          <Tabs value={activeTab} onValueChange={handleTabChange}>
            <div className="overflow-x-auto pb-2 scrollbar-none print:hidden">
              <TabsList className="flex w-max min-w-full md:grid md:w-full md:grid-cols-3 lg:grid-cols-6 mb-4">
                <TabsTrigger value="production" className="px-4 whitespace-nowrap">Production</TabsTrigger>
                <TabsTrigger value="rpm" className="px-4 whitespace-nowrap">RPM</TabsTrigger>
                <TabsTrigger value="efficiency" className="px-4 whitespace-nowrap">Efficiency</TabsTrigger>
                <TabsTrigger value="epi-ppi" className="px-4 whitespace-nowrap">EPI/PPI</TabsTrigger>
                <TabsTrigger value="ktg-gtg" className="px-4 whitespace-nowrap">KTG/GTG</TabsTrigger>
                <TabsTrigger value="overall" className="px-4 whitespace-nowrap">Overall</TabsTrigger>
              </TabsList>
            </div>

            {/* PRODUCTION TAB — with efficiency column embedded */}
            <TabsContent value="production">
              <div className="h-[250px] sm:h-[300px] lg:h-[320px] mb-4 overflow-x-auto print:hidden">
                <div style={{ minWidth: Math.max(600, combinedProdData.length * 80) }} className="h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={combinedProdData}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={11} angle={-45} textAnchor="end" height={60} interval={0} />
                      <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Meters', angle: -90, position: 'insideLeft' }} />
                      <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={12} domain={[0, 100]} label={{ value: 'Efficiency %', angle: 90, position: 'insideRight' }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend verticalAlign="top" height={36} />
                      <Bar yAxisId="left" dataKey="today" fill="hsl(142, 71%, 45%)" radius={[4, 4, 0, 0]} name="Today (m)">
                        <LabelList dataKey="today" position="top" formatter={(val: number) => val > 0 ? val.toLocaleString() : ''} fontSize={10} angle={-90} offset={12} style={{ fill: 'hsl(var(--foreground))' }} />
                      </Bar>
                      <Bar yAxisId="left" dataKey="avgDaily" fill="hsl(262, 83%, 58%)" radius={[4, 4, 0, 0]} name="Avg Daily (m)" />
                      <Line yAxisId="right" type="monotone" dataKey="efficiency" stroke="#f59e0b" strokeWidth={2} dot={{ r: 4 }} name="Efficiency %" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <DataTable data={filterData(data.production)} columns={prodCols} keyField="shed" />
            </TabsContent>

            <TabsContent value="rpm">
              <div className="h-[250px] sm:h-[300px] mb-4 overflow-x-auto print:hidden">
                <div style={{ minWidth: Math.max(600, data.rpm.length * 60) }} className="h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.rpm}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'RPM', angle: -90, position: 'insideLeft' }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Bar dataKey="avgRPM" fill="hsl(201, 68%, 51%)" radius={[4, 4, 0, 0]} name="Avg RPM">
                        <LabelList dataKey="avgRPM" position="top" formatter={(val: number) => val.toFixed(1)} angle={-90} offset={12} style={{ fontSize: '10px' }} />
                      </Bar>
                      <Bar dataKey="targetRPM" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Target RPM" />
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <DataTable data={filterData(data.rpm)} columns={rpmCols} keyField="shed" />
            </TabsContent>

            <TabsContent value="efficiency">
              <div className="h-[250px] sm:h-[300px] mb-4 overflow-x-auto print:hidden">
                <div style={{ minWidth: Math.max(600, data.efficiency.length * 60) }} className="h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.efficiency}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} domain={[0, 100]} label={{ value: 'Efficiency %', angle: -90, position: 'insideLeft' }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Bar dataKey="today" fill="hsl(262, 83%, 58%)" radius={[4, 4, 0, 0]} name="Today %">
                        <LabelList dataKey="today" position="top" formatter={(val: number) => `${val.toFixed(1)}%`} angle={-90} offset={12} style={{ fontSize: '10px' }} />
                      </Bar>
                      <Bar dataKey="mtd" fill="hsl(217, 91%, 60%)" radius={[4, 4, 0, 0]} name="MTD %">
                        <LabelList dataKey="mtd" position="top" formatter={(val: number) => `${val.toFixed(1)}%`} angle={-90} offset={12} style={{ fontSize: '10px' }} />
                      </Bar>
                      <Line type="monotone" dataKey="target" stroke="#ef4444" strokeWidth={2} dot={false} name="Target %" strokeDasharray="5 5" />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <DataTable data={filterData(data.efficiency)} columns={effCols} keyField="shed" />
            </TabsContent>

            <TabsContent value="epi-ppi">
              <div className="h-[250px] sm:h-[300px] mb-4 overflow-x-auto print:hidden">
                <div style={{ minWidth: Math.max(600, data.epiPpi.length * 60) }} className="h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.epiPpi}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Count', angle: -90, position: 'insideLeft' }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Bar dataKey="avgEPI" fill="hsl(142, 71%, 45%)" radius={[4, 4, 0, 0]} name="Avg EPI">
                        <LabelList dataKey="avgEPI" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                      </Bar>
                      <Bar dataKey="avgPPI" fill="hsl(217, 91%, 60%)" radius={[4, 4, 0, 0]} name="Avg PPI">
                        <LabelList dataKey="avgPPI" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                      </Bar>
                      <Bar dataKey="avgReedCount" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Avg Reed Count">
                        <LabelList dataKey="avgReedCount" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <DataTable data={filterData(data.epiPpi)} columns={epiCols} keyField="shed" />
            </TabsContent>

            <TabsContent value="ktg-gtg">
              <div className="h-[250px] sm:h-[300px] mb-4 overflow-x-auto print:hidden">
                <div style={{ minWidth: Math.max(600, data.ktgGtg.length * 60) }} className="h-full">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.ktgGtg}>
                      <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                      <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                      <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Hours', angle: -90, position: 'insideLeft' }} />
                      <Tooltip contentStyle={tooltipStyle} />
                      <Legend />
                      <Bar dataKey="knotting" stackId="a" fill="hsl(201, 68%, 51%)" radius={[0, 0, 4, 4]} name="Knotting (hrs)">
                        <LabelList dataKey="knotting" position="center" fill="white" formatter={(val: number) => val > 0 ? val.toFixed(1) : ''} />
                      </Bar>
                      <Bar dataKey="gaitting" stackId="a" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Gaitting (hrs)">
                        <LabelList dataKey="gaitting" position="center" fill="white" formatter={(val: number) => val > 0 ? val.toFixed(1) : ''} />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </div>
              <DataTable data={filterData(data.ktgGtg)} columns={ktgCols} keyField="shed" />
            </TabsContent>

            <TabsContent value="overall">
              <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6 print:hidden">
                {data.overall.map((item, index) => (
                  <Card key={index} className="bg-card/50">
                    <CardHeader className="pb-2">
                      <CardTitle className="text-sm font-medium text-muted-foreground">
                        {item.metric}
                      </CardTitle>
                    </CardHeader>
                    <CardContent>
                      <div className="text-2xl font-bold flex items-baseline gap-1">
                        {item.value.toLocaleString()}
                        <span className="text-sm font-normal text-muted-foreground">{item.unit}</span>
                      </div>
                    </CardContent>
                  </Card>
                ))}
              </div>
              <DataTable data={data.overall} columns={overallCols} keyField="metric" />
            </TabsContent>
          </Tabs>
        </GlassCard>
      )}
    </ReportContainer>
  );
}
