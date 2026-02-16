import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2, Filter, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';

interface ShedProduction {
  id: number;
  shed: string;
  loomCount: number;
  production: number;
  efficiency: number;
  lossEfficiency: number;
  totalEfficiency: number;
  avgRPM: number;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

export default function EShedJacquardReport() {
  const [data, setData] = useState<ShedProduction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const yesterday = subDays(new Date(), 1);
  const [date, setDate] = useState<Date>(yesterday);

  useEffect(() => {
    fetchData();
  }, [date]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const dateStr = format(date, 'yyyy-MM-dd');
      const res = await api.get(`/api/Reports/e-shed-jacquard?date=${dateStr}`);
      if (!res.ok) throw new Error('Failed to fetch E-Shed reports');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json: any = await res.json();
      if (json && json.sheds) {
        setData(json.sheds);
      } else {
        setData([]);
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  // Client-side search filtering
  // eslint-disable-next-line @typescript-eslint/no-explicit-any
  const filteredData = (data || []).filter((r: any) =>
    r.shed && r.shed.toLowerCase().includes(searchTerm.toLowerCase())
  );

  const handleExport = () => {
    if (!data.length) return;
    const csvHeader = 'Shed,Loom Count,Production,Efficiency,Avg RPM\n';
    const csvRows = data.map(r =>
      `${r.shed},${r.loomCount},${r.production},${formatEfficiency(r.efficiency)},${r.avgRPM.toFixed(1)}`
    ).join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `e-shed-report-${format(date, 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  if (loading && !data.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading...</span>
      </div>
    );
  }

  const columns = [
    { key: 'shed' as const, header: 'Loom Type / Shed' },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const },
    { key: 'production' as const, header: 'Total Production', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'efficiency' as const, header: 'Avg Efficiency', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v)) },
    { key: 'avgRPM' as const, header: 'Avg RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
  ];

  return (
    <ReportContainer
      title="E-Shed & Jacquard Report"
      description={`Production summary by Loom Type • ${format(date, 'MMM d, yyyy')}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
              <Bar dataKey="production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Production" />
            </BarChart>
          </ResponsiveContainer>

          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={filteredData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={5}
                dataKey="production"
                nameKey="shed"
              >
                {filteredData.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={<DataTable data={filteredData} columns={columns} keyField="id" />}
    >
      <div className="mb-4 flex items-center gap-2">
        <div className="flex items-center gap-2 bg-card p-2 rounded border">
          <Filter className="h-4 w-4 text-muted-foreground" />
          <input
            type="date"
            value={format(date, 'yyyy-MM-dd')}
            onChange={(e) => e.target.value && setDate(new Date(e.target.value))}
            className="bg-transparent border-none focus:outline-none text-sm"
          />
        </div>
        <div className="flex items-center gap-2 bg-card p-2 rounded border">
          <Search className="h-4 w-4 text-muted-foreground" />
          <input
            type="text"
            placeholder="Search Shed..."
            value={searchTerm}
            onChange={(e) => setSearchTerm(e.target.value)}
            className="bg-transparent border-none focus:outline-none text-sm w-32"
          />
        </div>
        <Button variant="outline" size="sm" onClick={fetchData}>
          <Search className="h-4 w-4 mr-2" /> Refresh
        </Button>
      </div>

      {error && (
        <div className="text-destructive p-4 text-center">{error}</div>
      )}
    </ReportContainer>
  );
}
