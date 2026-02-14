import { useState, useEffect } from 'react';
import { Loader2, Zap, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, ReferenceLine } from 'recharts';

interface SortRPMData {
  sortNo: string;
  rpm: number;
  standardRPM: number;
  deviation: number;
}

interface SortRPMResponse {
  sorts: SortRPMData[];
}

export default function SortRPMReport() {
  const [data, setData] = useState<SortRPMData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/Reports/sort-rpm');
      if (!res.ok) throw new Error('Failed to fetch RPM data');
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
    const csvHeader = 'Sort No,Actual RPM,Standard RPM,Deviation %\n';
    const csvRows = data.map(r =>
      `${r.sortNo},${r.rpm},${r.standardRPM},${r.deviation.toFixed(2)}%`
    ).join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `sort-rpm-report.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  if (loading && !data.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading RPM analysis...</span>
      </div>
    );
  }

  const columns = [
    { key: 'sortNo' as const, header: 'Sort No' },
    { key: 'rpm' as const, header: 'Actual RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
    { key: 'standardRPM' as const, header: 'Standard RPM', align: 'right' as const },
    {
      key: 'deviation' as const,
      header: 'Deviation %',
      align: 'right' as const,
      render: (v: unknown) => {
        const val = Number(v);
        const color = Math.abs(val) > 5 ? 'text-destructive' : Math.abs(val) > 2 ? 'text-amber-500' : 'text-emerald-500';
        return <span className={color}>{val > 0 ? '+' : ''}{val.toFixed(2)}%</span>;
      }
    },
  ];

  return (
    <ReportContainer
      title="Sort RPM Analysis"
      description="Actual vs Standard RPM performance by sort"
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="sortNo" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} domain={['auto', 'auto']} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
              <Bar dataKey="rpm" fill="hsl(var(--primary))" name="Actual RPM" radius={[4, 4, 0, 0]} />
              <Bar dataKey="standardRPM" fill="hsl(var(--muted))" name="Standard RPM" radius={[4, 4, 0, 0]} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={<DataTable data={data} columns={columns} keyField="sortNo" />}
    >
      <div className="mb-4">
        <ReportFilterBar
          onRefresh={fetchData}
          loading={loading}
          showDate={false}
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
