import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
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

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/Reports/reed-space');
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
    handlePrintReport({
      title: 'Reed Space Reports',
      dateLabel: `Mill Management Summary - ${TAB_MAP[activeTab]?.label || activeTab}`,
    });
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <span className="ml-3 text-muted-foreground">Loading reed space reports...</span>
    </div>
  );

  if (error || !data) return (
    <GlassCard className="p-8 text-center">
      <p className="text-destructive mb-4">{error || 'No data'}</p>
      <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
    </GlassCard>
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


  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold gradient-text">Reed Space Reports</h1>
        <p className="text-muted-foreground">Loom distribution by reed space dimensions</p>
      </motion.div>

      <ReportFilterBar
        showDate={false}
        showSearch={true}
        searchTerm={searchTerm}
        onSearchChange={setSearchTerm}
        searchPlaceholder="Search loom"
        onRefresh={fetchData}
        loading={loading}
      />

      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        <StatCard
          title="Total Looms"
          value={data.totalLoomCount}
          icon={Hash}
          subtitle="Total looms in plant"
        />
        <StatCard
          title="Avg Reed Space"
          value={`${data.grandAvgReedSpace} "`}
          icon={Maximize}
          subtitle="Average across all looms"
        />
        <StatCard
          title="Avg Loom Width"
          value={`${data.grandAvgWidth} cm`}
          icon={Ruler}
          subtitle="Average across all looms"
        />
      </div>

      {/* Graphical Representations */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pie Chart: Distribution */}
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
                  outerRadius={window.innerWidth < 640 ? 70 : 90}
                  paddingAngle={5}
                  dataKey="value"
                  label={({ name, value, percent }) => window.innerWidth < 640 ? `${value}` : `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                >
                  {distributionChartData.map((_, index) => (
                    <Cell key={`cell-${index}`} fill={index === 0 ? 'hsl(var(--primary))' : 'hsl(var(--secondary))'} />
                  ))}
                </Pie>
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* Category-wise Performance */}
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-4 text-center">Running vs Total Looms by Category</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={categoryComparisonData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                />
                <Legend />
                <Bar dataKey="total" name="Total Looms" fill="hsl(var(--muted))" radius={[4, 4, 0, 0]} />
                <Bar dataKey="running" name="Running Looms" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* Top Reed Spaces */}
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-4 text-center">Top 10 Reed Spaces (by Count)</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={topReedSpacesData}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} interval={0} angle={-25} textAnchor="end" height={60} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                />
                <Bar dataKey="count" name="Loom Count" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="count" position="top" style={{ fill: 'hsl(var(--foreground))', fontSize: 11 }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>

        {/* Horizontal Bar Chart: Ranges */}
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-4 text-center">Range Summary Analysis</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart
                layout="vertical"
                data={rangeChartData}
                margin={{ top: 5, right: 30, left: 40, bottom: 5 }}
              >
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={true} vertical={false} />
                <XAxis type="number" stroke="hsl(var(--muted-foreground))" hide />
                <YAxis
                  dataKey="name"
                  type="category"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={11}
                  tickLine={false}
                  axisLine={false}
                  width={100}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                />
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

      <GlassCard className="p-6">
        <div className="flex justify-end gap-2 mb-4">
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Export</button>
          <button onClick={handlePrint} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Print</button>
        </div>
        <Tabs value={activeTab} onValueChange={handleTabChange}>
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
                data={key === activeTab ? filteredData : (data[TAB_MAP[key].dataKey] as any[])}
                columns={key === 'ranges' ? rangeCols : (key === 'below-74' ? below74Cols : summaryCols)}
                keyField={key === 'ranges' ? 'range' : 'reedSpace'}
              />
            </TabsContent>
          ))}
        </Tabs>
      </GlassCard>
    </div>
  );
}
