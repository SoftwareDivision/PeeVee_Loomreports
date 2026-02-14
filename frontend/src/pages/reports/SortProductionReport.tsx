import { useState, useEffect } from 'react';
import { Loader2, Filter, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';

interface SortProduction {
  sortNo: string;
  description: string;
  totalMeters: number;
  loomCount: number;
  averageEfficiency: number;
  pick: number;
}

interface SortResponse {
  sorts: SortProduction[];
}

export default function SortProductionReport() {
  const [data, setData] = useState<SortProduction[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const yesterday = subDays(new Date(), 1);
  const [date, setDate] = useState<Date>(yesterday);

  useEffect(() => {
    fetchData();
  }, [date]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const dateStr = format(date, 'yyyy-MM-dd');
      const res = await api.get(`/api/Reports/sort-production?date=${dateStr}`);
      if (!res.ok) throw new Error('Failed to fetch sort production');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json: any = await res.json();
      if (json && json.sorts) {
        setData(json.sorts);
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

  const handleExport = () => {
    if (!data.length) return;
    const csvHeader = 'Sort No,Description,Total Meters,Loom Count,Avg Efficiency,Pick\n';
    const csvRows = data.map(r =>
      `${r.sortNo},${r.description},${r.totalMeters},${r.loomCount},${formatEfficiency(r.averageEfficiency)},${r.pick}`
    ).join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sort-production-${format(date, 'yyyy-MM-dd')}.csv`;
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
    { key: 'sortNo' as const, header: 'Sort No' },
    { key: 'description' as const, header: 'Description' },
    { key: 'totalMeters' as const, header: 'Total Meters', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const },
    { key: 'averageEfficiency' as const, header: 'Avg Efficiency', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v)) },
    { key: 'pick' as const, header: 'Pick', align: 'right' as const },
  ];

  return (
    <ReportContainer
      title="Sort Production Report"
      description="Production details by sort"
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data.slice(0, 10)} margin={{ top: 20, right: 30, left: 20, bottom: 50 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="sortNo" stroke="hsl(var(--muted-foreground))" fontSize={12} angle={-45} textAnchor="end" />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
              <Bar dataKey="totalMeters" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Total Meters" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={<DataTable data={data} columns={columns} keyField="sortNo" />}
    >
      <div className="mb-4">
        <ReportFilterBar
          date={date}
          onDateChange={setDate}
          onRefresh={fetchData}
          loading={loading}
          showShift={false}
        />
      </div>

      {error ? (
        <div className="text-destructive p-4 text-center">{error}</div>
      ) : (
        <DataTable data={data} columns={columns} keyField="sortNo" />
      )}
    </ReportContainer>
  );
}
