import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';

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

export default function ReedSpaceReportsPage() {
  const [data, setData] = useState<ReedSpaceReport | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeTab, setActiveTab] = useState('all');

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

      <GlassCard className="p-6">
        <Tabs value={activeTab} onValueChange={setActiveTab}>
          <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 mb-4">
            <TabsTrigger value="all">All Looms</TabsTrigger>
            <TabsTrigger value="190cm">190 cm</TabsTrigger>
            <TabsTrigger value="210cm">210 cm</TabsTrigger>
            <TabsTrigger value="below74">Below 74.5"</TabsTrigger>
            <TabsTrigger value="ranges">Range Summary</TabsTrigger>
          </TabsList>

          <TabsContent value="all">
            <DataTable data={data.allLooms} columns={loomCols} keyField="id" />
          </TabsContent>

          <TabsContent value="190cm">
            <DataTable data={data.looms190cm} columns={loomCols} keyField="id" />
          </TabsContent>

          <TabsContent value="210cm">
            <DataTable data={data.looms210cm} columns={loomCols} keyField="id" />
          </TabsContent>

          <TabsContent value="below74">
            <DataTable data={data.below74} columns={loomCols} keyField="id" />
          </TabsContent>

          <TabsContent value="ranges">
            <DataTable data={data.ranges} columns={rangeCols} keyField="range" />
          </TabsContent>
        </Tabs>
      </GlassCard>
    </div>
  );
}
