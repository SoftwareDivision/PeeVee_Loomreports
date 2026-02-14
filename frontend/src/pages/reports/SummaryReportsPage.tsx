import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';

interface SummaryReport {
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
  const [activeTab, setActiveTab] = useState('rpm');

  useEffect(() => { fetchData(); }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/Reports/summary');
      if (!res.ok) throw new Error('Failed to fetch summary');
      const d = await res.json();
      setData(d);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  if (loading) return (
    <div className="flex items-center justify-center py-20">
      <Loader2 className="h-8 w-8 animate-spin text-primary" />
      <span className="ml-3 text-muted-foreground">Loading summary reports...</span>
    </div>
  );

  if (error || !data) return (
    <GlassCard className="p-8 text-center">
      <p className="text-destructive mb-4">{error || 'No data'}</p>
      <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
    </GlassCard>
  );

  const rpmCols = [
    { key: 'shed' as const, header: 'Shed' },
    { key: 'avgRPM' as const, header: 'Avg RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'targetRPM' as const, header: 'Target RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    {
      key: 'variance' as const, header: 'Variance', align: 'right' as const, render: (v: unknown) => {
        const val = Number(v);
        return <span className={val >= 0 ? 'text-green-400' : 'text-red-400'}>{val >= 0 ? '+' : ''}{val.toFixed(1)}</span>;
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
  ];

  const epiCols = [
    { key: 'shed' as const, header: 'Shed' },
    { key: 'avgEPI' as const, header: 'Avg EPI', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'avgPPI' as const, header: 'Avg PPI', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'avgReedCount' as const, header: 'Avg Reed Count', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
  ];

  const effCols = [
    { key: 'shed' as const, header: 'Shed' },
    { key: 'today' as const, header: 'Today %', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
    { key: 'mtd' as const, header: 'MTD %', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
    { key: 'target' as const, header: 'Target %', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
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

  return (
    <div className="space-y-6">
      <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
        <h1 className="text-3xl font-bold gradient-text">Summary Reports</h1>
        <p className="text-muted-foreground">Shed-wise aggregated performance metrics</p>
      </motion.div>

      <GlassCard className="p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 mb-4">
            <TabsTrigger value="rpm">RPM</TabsTrigger>
            <TabsTrigger value="production">Production</TabsTrigger>
            <TabsTrigger value="epi-ppi">EPI/PPI</TabsTrigger>
            <TabsTrigger value="efficiency">Efficiency</TabsTrigger>
            <TabsTrigger value="ktg-gtg">KTG/GTG</TabsTrigger>
            <TabsTrigger value="overall">Overall</TabsTrigger>
          </TabsList>

          <TabsContent value="rpm">
            <div className="h-[300px] mb-4">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={data.rpm}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                  <Legend />
                  <Bar dataKey="avgRPM" fill="hsl(201, 68%, 51%)" radius={[4, 4, 0, 0]} name="Avg RPM" />
                  <Bar dataKey="targetRPM" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Target RPM" />
                </BarChart>
              </ResponsiveContainer>
            </div>
            <DataTable data={data.rpm} columns={rpmCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="production">
            <DataTable data={data.production} columns={prodCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="epi-ppi">
            <DataTable data={data.epiPpi} columns={epiCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="efficiency">
            <DataTable data={data.efficiency} columns={effCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="ktg-gtg">
            <DataTable data={data.ktgGtg} columns={ktgCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="overall">
            <DataTable data={data.overall} columns={overallCols} keyField="metric" />
          </TabsContent>
        </Tabs>
      </GlassCard>
    </div>
  );
}
