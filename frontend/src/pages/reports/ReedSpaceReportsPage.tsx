import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LabelList
} from 'recharts';

interface ReedSpaceLoom {
  id: number;
  loomNo: number;
  sortNo: string;
  reedSpace: number;
  widthInch: number;
  status: string;
}

interface ReedSpaceRange {
  range: string;
  loomCount: number;
  avgReedSpace: number;
}

interface ReedSpaceReport {
  looms190cm: ReedSpaceLoom[];
  looms210cm: ReedSpaceLoom[];
  allLooms: ReedSpaceLoom[];
  below74: ReedSpaceLoom[];
  ranges: ReedSpaceRange[];
}

const TAB_MAP: Record<string, { label: string; dataKey: keyof ReedSpaceReport }> = {
  all: { label: 'All Looms', dataKey: 'allLooms' },
  '190cm': { label: '190 cm', dataKey: 'looms190cm' },
  '210cm': { label: '210 cm', dataKey: 'looms210cm' },
  below74: { label: 'Below 74.5"', dataKey: 'below74' },
  ranges: { label: 'Range Summary', dataKey: 'ranges' },
};

export default function ReedSpaceReportsPage() {
  const [data, setData] = useState<ReedSpaceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('all');
  const [searchTerm, setSearchTerm] = useState('');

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
      String(r.loomNo ?? r.range ?? '').toLowerCase().includes(term) ||
      String(r.sortNo ?? '').toLowerCase().includes(term) ||
      String(r.status ?? '').toLowerCase().includes(term)
    );
  }, [currentTabData, searchTerm]);

  const handleExport = () => {
    const tabLabel = TAB_MAP[activeTab]?.label || 'Reed Space';
    const cols = activeTab === 'ranges' ? rangeCols : loomCols;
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
      dateLabel: `View: ${TAB_MAP[activeTab]?.label || activeTab}`,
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

  const loomCols = [
    { key: 'loomNo' as const, header: 'Loom No', align: 'right' as const },
    { key: 'sortNo' as const, header: 'Sort No' },
    { key: 'reedSpace' as const, header: 'Reed Space', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(2) },
    { key: 'widthInch' as const, header: 'Width (inch)', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(2) },
    {
      key: 'status' as const, header: 'Status', align: 'center' as const, render: (v: unknown) => (
        <span className={`px-2 py-1 rounded-full text-xs ${v === 'Running' ? 'bg-green-500/20 text-green-400' : 'bg-red-500/20 text-red-400'}`}>{String(v)}</span>
      )
    },
  ];

  const rangeCols = [
    { key: 'range' as const, header: 'Range' },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const },
    { key: 'avgReedSpace' as const, header: 'Avg Reed Space', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(2) },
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
        searchPlaceholder="Search loom/sort..."
        onRefresh={fetchData}
        loading={loading}
      />

      {/* Charts Section */}
      {data?.ranges && data.ranges.length > 0 && (
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-4">Loom Distribution by Reed Space</h3>
          <div className="h-[300px] w-full overflow-x-auto">
            <div style={{ minWidth: Math.max(800, data.ranges.length * 80) }} className="h-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.ranges} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                  <XAxis
                    dataKey="range"
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    label={{ value: 'Range', position: 'insideBottom', offset: -10 }}
                  />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    tickLine={false}
                    axisLine={false}
                    label={{ value: 'Loom Count', angle: -90, position: 'insideLeft' }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                    cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                  />
                  <Legend />
                  <Bar
                    dataKey="loomCount"
                    name="Loom Count"
                    fill="hsl(var(--primary))"
                    radius={[4, 4, 0, 0]}
                    barSize={40}
                  >
                    <LabelList dataKey="loomCount" position="top" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        </GlassCard>
      )}

      <GlassCard className="p-6">
        <div className="flex justify-end gap-2 mb-4">
          <button onClick={handleExport} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Export</button>
          <button onClick={handlePrint} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Print</button>
        </div>
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 mb-4">
            {Object.entries(TAB_MAP).map(([key, { label }]) => (
              <TabsTrigger key={key} value={key}>{label}</TabsTrigger>
            ))}
          </TabsList>

          {Object.entries(TAB_MAP).map(([key]) => (
            <TabsContent key={key} value={key}>
              <DataTable
                data={key === activeTab ? filteredData : (data[TAB_MAP[key].dataKey] as any[])}
                columns={key === 'ranges' ? rangeCols : loomCols}
                keyField={key === 'ranges' ? 'range' : 'id'}
              />
            </TabsContent>
          ))}
        </Tabs>
      </GlassCard>
    </div>
  );
}
