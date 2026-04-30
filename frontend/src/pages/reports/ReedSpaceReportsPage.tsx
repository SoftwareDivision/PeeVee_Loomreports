import { useState, useEffect, useMemo } from 'react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { useSearchParams } from 'react-router-dom';
import { DateRange } from 'react-day-picker';
import { motion } from 'framer-motion';
import { Loader2, Ruler, Maximize, Hash } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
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
  Cell
} from 'recharts';

interface ReedSpaceLoom {
  id: number;
  loomNo: number;
  reedSpace: number;
  widthInch: number;
}

interface ReedSpaceSummary {
  reedSpace: number;
  loomWidth: string;
  loomNos: string;
  runningLoomNos: string;
  count: number;
}

interface ReedSpaceRange {
  range: string;
  loomWidth: string;
  loomNos: string;
  loomCount: number;
  runningCount: number;
}

interface ReedSpaceReport {
  summary190cm: ReedSpaceSummary[];
  summary210cm: ReedSpaceSummary[];
  summaryOverall: ReedSpaceSummary[];
  summaryBelow74: ReedSpaceSummary[];
  ranges: ReedSpaceRange[];
  grandAvgReedSpace: number;
  grandAvgWidth: number;
  totalLoomCount: number;
  allLooms: any[];
}

const TAB_MAP: Record<string, { label: string; dataKey: keyof ReedSpaceReport }> = {
  '190cm': { label: '190 cm Summary', dataKey: 'summary190cm' },
  '210cm': { label: '210 cm Summary', dataKey: 'summary210cm' },
  'overall': { label: 'Overall Reed Space', dataKey: 'summaryOverall' },
  'below-74': { label: 'Below 74.5" (210cm)', dataKey: 'summaryBelow74' },
  'ranges': { label: 'Range Summary', dataKey: 'ranges' },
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
  const [filterType, setFilterType] = useState<'date' | 'month' | 'custom'>('date');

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

  useEffect(() => { fetchData(); }, [date, dateRange, filterType]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams();
      if (filterType === 'date' && date) {
        params.append('date', format(date, 'yyyy-MM-dd'));
      } else if (filterType === 'month' && date) {
        params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterType === 'custom' && dateRange?.from) {
        params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        if (dateRange.to) params.append('endDate', format(dateRange.to, 'yyyy-MM-dd'));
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
    const key = TAB_MAP[activeTab]?.dataKey || 'allLooms';
    return (data[key] as any[]) || [];
  }, [data, activeTab]);

  const filteredData = useMemo(() => {
    if (!searchTerm) return currentTabData;
    const term = searchTerm.toLowerCase();
    return currentTabData.filter((r: any) =>
      String(r.loomNos ?? r.runningLoomNos ?? r.range ?? r.reedSpace ?? '').toLowerCase().includes(term)
    );
  }, [currentTabData, searchTerm]);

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
      running: r.runningCount
    }));
  }, [data]);

  const topReedSpacesData = useMemo(() => {
    if (!data) return [];
    return [...data.summaryOverall]
      .sort((a, b) => b.count - a.count)
      .slice(0, 10)
      .map(s => ({
        name: `${s.reedSpace}" RS`,
        count: s.count
      }));
  }, [data]);

  const categoryComparisonData = useMemo(() => {
    if (!data) return [];

    const getStats = (items: ReedSpaceSummary[]) => {
      const total = items.reduce((acc, curr) => acc + curr.count, 0);
      const running = items.reduce((acc, curr) => {
        return acc + curr.runningLoomNos.split(',').filter(x => x.trim()).length;
      }, 0);
      return { total, running };
    };

    const s190 = getStats(data.summary190cm);
    const s210 = getStats(data.summary210cm);
    const b74 = getStats(data.summaryBelow74);
    const overall = getStats(data.summaryOverall);

    return [
      { name: '190 cm', total: s190.total, running: s190.running },
      { name: '210 cm', total: s210.total, running: s210.running },
      { name: 'Below 74.5"', total: b74.total, running: b74.running },
      { name: 'Overall', total: overall.total, running: overall.running },
    ];
  }, [data]);


  const handleExport = () => {
    const tabLabel = TAB_MAP[activeTab]?.label || 'Reed Space';
    const cols = activeTab === 'ranges' ? rangeCols : (activeTab === 'below-74' ? below74Cols : summaryCols);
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
      dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
    });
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

  const summaryCols = [
    { key: 'reedSpace' as const, header: 'Reed Space (inch)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(2) },
    { key: 'loomWidth' as const, header: 'Loom Width (cm)', align: 'right' as const },
    { key: 'loomNos' as const, header: 'All Loom Numbers', className: 'max-w-md' },
    { key: 'count' as const, header: 'Loom Count', align: 'center' as const },
  ];

  const below74Cols = [
    { key: 'reedSpace' as const, header: 'Reed Space (inch)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(2) },
    { key: 'loomWidth' as const, header: 'Loom Width (cm)', align: 'right' as const },
    { key: 'runningLoomNos' as const, header: 'Running Loom Numbers', className: 'max-w-md' },
    { key: 'count' as const, header: 'Total Loom Count', align: 'center' as const },
  ];

  const rangeCols = [
    { key: 'range' as const, header: 'Range (inch)' },
    { key: 'loomWidth' as const, header: 'Loom Width (cm)', align: 'right' as const },
    { key: 'loomNos' as const, header: 'All Loom Numbers', className: 'max-w-md' },
    { key: 'loomCount' as const, header: 'Total Loom Count', align: 'center' as const },
    { key: 'runningCount' as const, header: 'Running Loom Count', align: 'center' as const },
  ];


  const chartView = (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      <GlassCard className="p-4 sm:p-6">
        <h3 className="text-lg font-semibold mb-4 text-center">Loom Type Distribution</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={distributionChartData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={90}
                paddingAngle={5}
                dataKey="value"
                label={({ name, value, percent }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
              >
                {distributionChartData.map((_, index) => (
                  <Cell key={`cell-${index}`} fill={index === 0 ? 'hsl(var(--primary))' : 'hsl(var(--secondary))'} />
                ))}
              </Pie>
              <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
              <Legend verticalAlign="bottom" height={36} />
            </PieChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <h3 className="text-lg font-semibold mb-4 text-center">Running vs Total Looms by Category</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={categoryComparisonData} margin={{ top: 10, right: 30, left: 20, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                label={{ value: 'Loom Category', position: 'insideBottom', offset: -25, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
              />
              <YAxis
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                label={{ value: 'Loom Count', angle: -90, position: 'insideLeft', offset: 10, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
              />
              <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
              <Legend />
              <Bar dataKey="total" name="Total Looms" fill="hsl(var(--muted))" radius={[4, 4, 0, 0]} />
              <Bar dataKey="running" name="Running Looms" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <h3 className="text-lg font-semibold mb-4 text-center">Top 10 Reed Spaces (by Count)</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={topReedSpacesData} margin={{ top: 10, right: 30, left: 20, bottom: 40 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                interval={0}
                angle={-25}
                textAnchor="end"
                height={60}
                label={{ value: 'Reed Space', position: 'insideBottom', offset: -25, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
              />
              <YAxis
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                label={{ value: 'Loom Count', angle: -90, position: 'insideLeft', offset: 10, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
              />
              <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
              <Bar dataKey="count" name="Loom Count" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]}>
                <LabelList dataKey="count" position="top" style={{ fill: 'hsl(var(--foreground))', fontSize: 11 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      <GlassCard className="p-6">
        <h3 className="text-lg font-semibold mb-4 text-center">Range Summary Analysis</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart layout="vertical" data={rangeChartData} margin={{ top: 5, right: 50, left: 40, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={true} vertical={false} />
              <XAxis
                type="number"
                stroke="hsl(var(--muted-foreground))"
                fontSize={11}
                label={{ value: 'Loom Count', position: 'insideBottom', offset: -5, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
              />
              <YAxis dataKey="name" type="category" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} width={100}
                label={{ value: 'Range (inch)', angle: -90, position: 'insideLeft', offset: -25, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
              />
              <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
              <Legend />
              <Bar dataKey="count" name="Total Looms" fill="hsl(var(--muted))" radius={[0, 4, 4, 0]} barSize={15}>
                <LabelList dataKey="count" position="right" style={{ fill: 'hsl(var(--foreground))', fontSize: 10 }} />
              </Bar>
              <Bar dataKey="running" name="Running Looms" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={15}>
                <LabelList dataKey="running" position="right" style={{ fill: 'hsl(var(--foreground))', fontSize: 10 }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>
    </div>
  );

  const tableView = (
    <Tabs value={activeTab} onValueChange={handleTabChange} className="mt-2">
      <div className="overflow-x-auto pb-2 scrollbar-none">
        <TabsList className="flex w-max min-w-full md:grid md:w-full md:grid-cols-3 lg:grid-cols-5 mb-4">
          {Object.entries(TAB_MAP).map(([key, { label }]) => (
            <TabsTrigger key={key} value={key} className="px-4 whitespace-nowrap">{label}</TabsTrigger>
          ))}
        </TabsList>
      </div>
      {Object.entries(TAB_MAP).map(([key]) => (
        <TabsContent key={key} value={key}>
          <DataTable
            data={key === activeTab ? filteredData : (data as any)[TAB_MAP[key].dataKey]}
            columns={key === 'ranges' ? rangeCols : (key === 'below-74' ? below74Cols : summaryCols)}
            keyField={key === 'ranges' ? 'range' : 'reedSpace'}
          />
        </TabsContent>
      ))}
    </Tabs>
  );


  return (
    <ReportContainer
      title="Reed Space Reports"
      description={`Loom distribution by reed space dimensions • ${TAB_MAP[activeTab]?.label || activeTab}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={chartView}
      tableView={tableView}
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
          showDate={true}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          filterType={filterType}
          onFilterTypeChange={setFilterType}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search loom..."
          onRefresh={fetchData}
          loading={loading}
          className="print:hidden"
        />
      </div>

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4 mb-6 print:hidden">
        <StatCard title="Total Looms" value={data.totalLoomCount} icon={Hash} />
        <StatCard title="Avg Reed Space" value={`${data.grandAvgReedSpace}"`} icon={Maximize} />
        <StatCard title="Avg Loom Width" value={`${data.grandAvgWidth} cm`} icon={Ruler} />
      </div>

    </ReportContainer>
  );
}
