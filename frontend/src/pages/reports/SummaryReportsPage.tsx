import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2, TrendingUp, TrendingDown, Minus } from 'lucide-react';
import {
  BarChart, Bar, LineChart, Line, ComposedChart, Area,
  XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell, LabelList
} from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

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
            <div className="h-[300px] mb-4 overflow-x-auto">
              <div style={{ minWidth: Math.max(600, data.rpm.length * 60) }} className="h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.rpm}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shed', position: 'insideBottom', offset: -10 }} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'RPM', angle: -90, position: 'insideLeft' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                    <Legend />
                    <Bar dataKey="avgRPM" fill="hsl(201, 68%, 51%)" radius={[4, 4, 0, 0]} name="Avg RPM">
                      <LabelList dataKey="avgRPM" position="top" formatter={(val: number) => val.toFixed(1)} />
                    </Bar>
                    <Bar dataKey="targetRPM" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Target RPM">
                      <LabelList dataKey="targetRPM" position="top" formatter={(val: number) => val.toFixed(1)} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <DataTable data={data.rpm} columns={rpmCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="production">
            <div className="h-[300px] mb-4 overflow-x-auto">
              <div style={{ minWidth: Math.max(600, data.production.length * 60) }} className="h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.production}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shed', position: 'insideBottom', offset: -10 }} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Meters', angle: -90, position: 'insideLeft' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                    <Legend />
                    <Bar dataKey="today" fill="hsl(142, 71%, 45%)" radius={[4, 4, 0, 0]} name="Today (m)">
                      <LabelList dataKey="today" position="top" formatter={(val: number) => val.toLocaleString()} />
                    </Bar>
                    <Bar dataKey="avgDaily" fill="hsl(262, 83%, 58%)" radius={[4, 4, 0, 0]} name="Avg Daily (m)">
                      <LabelList dataKey="avgDaily" position="top" formatter={(val: number) => val.toLocaleString()} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <DataTable data={data.production} columns={prodCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="epi-ppi">
            <div className="h-[300px] mb-4 overflow-x-auto">
              <div style={{ minWidth: Math.max(600, data.epiPpi.length * 60) }} className="h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.epiPpi}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shed', position: 'insideBottom', offset: -10 }} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Count', angle: -90, position: 'insideLeft' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                    <Legend />
                    <Bar dataKey="avgEPI" fill="hsl(142, 71%, 45%)" radius={[4, 4, 0, 0]} name="Avg EPI">
                      <LabelList dataKey="avgEPI" position="top" />
                    </Bar>
                    <Bar dataKey="avgPPI" fill="hsl(217, 91%, 60%)" radius={[4, 4, 0, 0]} name="Avg PPI">
                      <LabelList dataKey="avgPPI" position="top" />
                    </Bar>
                    <Bar dataKey="avgReedCount" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Avg Reed Count">
                      <LabelList dataKey="avgReedCount" position="top" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
            <DataTable data={data.epiPpi} columns={epiCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="efficiency">
            <div className="h-[300px] mb-4 overflow-x-auto">
              <div style={{ minWidth: Math.max(600, data.efficiency.length * 60) }} className="h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <ComposedChart data={data.efficiency}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shed', position: 'insideBottom', offset: -10 }} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} domain={[0, 100]} label={{ value: 'Efficiency %', angle: -90, position: 'insideLeft' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
                    <Legend />
                    <Bar dataKey="today" fill="hsl(262, 83%, 58%)" radius={[4, 4, 0, 0]} name="Today %">
                      <LabelList dataKey="today" position="top" formatter={(val: number) => `${val.toFixed(1)}%`} />
                    </Bar>
                    <Bar dataKey="mtd" fill="hsl(217, 91%, 60%)" radius={[4, 4, 0, 0]} name="MTD %">
                      <LabelList dataKey="mtd" position="top" formatter={(val: number) => `${val.toFixed(1)}%`} />
                    </Bar>
                    <Line type="monotone" dataKey="target" stroke="#ef4444" strokeWidth={2} dot={false} name="Target %">
                      <LabelList dataKey="target" position="top" formatter={(val: number) => `${val.toFixed(1)}%`} />
                    </Line>
                  </ComposedChart>
                </ResponsiveContainer>
              </div>
            </div>
            <DataTable data={data.efficiency} columns={effCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="ktg-gtg">
            <div className="h-[300px] mb-4 overflow-x-auto">
              <div style={{ minWidth: Math.max(600, data.ktgGtg.length * 60) }} className="h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={data.ktgGtg}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shed', position: 'insideBottom', offset: -10 }} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Hours', angle: -90, position: 'insideLeft' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }} />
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
            <DataTable data={data.ktgGtg} columns={ktgCols} keyField="shed" />
          </TabsContent>

          <TabsContent value="overall">
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4 mb-6">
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
            {/* Keeping table as detailed view if needed, or remove it. User asked for graphical representation, cards are better. */}
            <h3 className="text-lg font-semibold mb-2">Detailed Metrics</h3>
            <DataTable data={data.overall} columns={overallCols} keyField="metric" />
          </TabsContent>
        </Tabs>
      </GlassCard>
    </div>
  );
}
