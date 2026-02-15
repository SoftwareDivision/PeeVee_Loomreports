import { useState, useEffect } from 'react';
import { Loader2, Zap, ArrowDown, ArrowUp, Minus, Filter, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { format } from 'date-fns';
import { LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface DayProduction {
  date: string;
  production: number;
  efficiency: number;
}

interface MonthlyLoomReportData {
  loomNo: number;
  totalProduction: number;
  averageEfficiency: number;
  dailyProduction: DayProduction[];
}

interface MonthlyLoomResponse {
  reportData: MonthlyLoomReportData[];
  daysInMonth: string[];
}

export default function MonthlyLoomReport() {
  const [data, setData] = useState<MonthlyLoomReportData[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [month, setMonth] = useState<string>((new Date().getMonth() + 1).toString());
  const [year, setYear] = useState<string>(new Date().getFullYear().toString());
  const [shift, setShift] = useState<string>('All');

  // Highlighting logic
  const [highlightParams, setHighlightParams] = useState({
    metric: 'efficiency' as 'efficiency' | 'production',
    count: 5
  });

  useEffect(() => {
    fetchData();
  }, [month, year, shift]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      // Construct date as YYYY-MM-01
      const dateStr = `${year}-${month.padStart(2, '0')}-01`;
      let url = `/api/Reports/monthly-loom?date=${dateStr}`;
      if (shift !== 'All') url += `&shift=${shift}`;

      const res = await api.get(url);
      if (!res.ok) throw new Error('Failed to fetch monthly loom report');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json: any = await res.json();

      // Calculate days in month
      const daysInMonth = [];
      const numDays = new Date(parseInt(year), parseInt(month), 0).getDate();
      for (let i = 1; i <= numDays; i++) {
        daysInMonth.push(`${year}-${month.padStart(2, '0')}-${i.toString().padStart(2, '0')}`);
      }
      setDays(daysInMonth);

      if (json && json.looms) {
        setData(json.looms);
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
    // Dynamic columns based on days
    const csvHeader = ['Loom No', 'Total Prod', 'Avg Eff', ...days].join(',');
    const csvRows = data.map(r => {
      const dailyVals = days.map(d => {
        const dayData = r.dailyProduction.find(dp => dp.date === d);
        return dayData ? dayData.production : 0;
      });
      return `${r.loomNo},${r.totalProduction},${formatEfficiency(r.averageEfficiency)},${dailyVals.join(',')}`;
    }).join('\n');

    const blob = new Blob([csvHeader + '\n' + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly-loom-${year}-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  const getHighlightedData = () => {
    if (!data.length) return { highest: [], lowest: [] };

    const sorted = [...data].sort((a, b) => {
      if (highlightParams.metric === 'efficiency') {
        return b.averageEfficiency - a.averageEfficiency;
      }
      return b.totalProduction - a.totalProduction;
    });

    return {
      highest: sorted.slice(0, highlightParams.count),
      lowest: sorted.slice(-highlightParams.count).reverse()
    };
  };

  const { highest, lowest } = getHighlightedData();

  if (loading && !data.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading...</span>
      </div>
    );
  }

  // Define columns dynamically is tricky for DataTable if props are dynamic, 
  // but we can show summary columns and maybe a sparkline or just summary.
  // The requirement was "Production & Efficiency".
  // Let's show Loom, Total Prod, Avg Eff.
  const columns = [
    { key: 'loomNo' as const, header: 'Loom No', align: 'right' as const },
    { key: 'totalProduction' as const, header: 'Total Prod', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString() },
    { key: 'averageEfficiency' as const, header: 'Avg Eff', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v)) },
  ];

  return (
    <ReportContainer
      title="Monthly Loom Production"
      description="Month-wise performance analysis per loom"
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <LineChart data={days.map(d => ({
              date: d.split('-')[2], // Just day part
              production: data.reduce((acc, loom) => {
                const dayP = loom.dailyProduction.find(dp => dp.date === d);
                return acc + (dayP ? dayP.production : 0);
              }, 0)
            }))} margin={{ top: 20, right: 30, left: 20, bottom: 10 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
              <Line type="monotone" dataKey="production" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} name="Total Production" />
            </LineChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={
        <div>
          {/* Highlight Section */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6 mb-6">
            <div className="bg-green-500/10 border border-green-500/20 rounded-lg p-4">
              <h4 className="flex items-center text-green-600 font-semibold mb-3">
                <ArrowUp className="h-4 w-4 mr-2" /> Top {highlightParams.count} Looms ({highlightParams.metric})
              </h4>
              <div className="space-y-2">
                {highest.map(l => (
                  <div key={l.loomNo} className="flex justify-between text-sm">
                    <span>Loom {l.loomNo}</span>
                    <span className="font-medium">
                      {highlightParams.metric === 'efficiency' ? formatEfficiency(l.averageEfficiency) : l.totalProduction.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
            <div className="bg-red-500/10 border border-red-500/20 rounded-lg p-4">
              <h4 className="flex items-center text-red-600 font-semibold mb-3">
                <ArrowDown className="h-4 w-4 mr-2" /> Bottom {highlightParams.count} Looms ({highlightParams.metric})
              </h4>
              <div className="space-y-2">
                {lowest.map(l => (
                  <div key={l.loomNo} className="flex justify-between text-sm">
                    <span>Loom {l.loomNo}</span>
                    <span className="font-medium">
                      {highlightParams.metric === 'efficiency' ? formatEfficiency(l.averageEfficiency) : l.totalProduction.toLocaleString()}
                    </span>
                  </div>
                ))}
              </div>
            </div>
          </div>

          <DataTable data={data} columns={columns} keyField="loomNo" />
        </div>
      }
    >
      <div className="mb-4 flex flex-col md:flex-row gap-4 items-end md:items-center justify-between">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-card p-2 rounded border">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <div className="flex gap-2">
              <Select value={month} onValueChange={setMonth}>
                <SelectTrigger className="w-[110px] h-8 border-none bg-transparent">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  {Array.from({ length: 12 }, (_, i) => (
                    <SelectItem key={i + 1} value={(i + 1).toString()}>
                      {new Date(0, i).toLocaleString('default', { month: 'long' })}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
              <Select value={year} onValueChange={setYear}>
                <SelectTrigger className="w-[80px] h-8 border-none bg-transparent">
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="2025">2025</SelectItem>
                  <SelectItem value="2026">2026</SelectItem>
                </SelectContent>
              </Select>
            </div>
          </div>

          <Select value={shift} onValueChange={setShift}>
            <SelectTrigger className="w-[120px]">
              <SelectValue placeholder="Shift" />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="All">All Shifts</SelectItem>
              <SelectItem value="A">Shift A</SelectItem>
              <SelectItem value="B">Shift B</SelectItem>
              <SelectItem value="C">Shift C</SelectItem>
            </SelectContent>
          </Select>

          <Button variant="outline" size="sm" onClick={fetchData}>
            <Search className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </div>

        <div className="flex items-center gap-2">
          <span className="text-sm text-muted-foreground">Highlight:</span>
          <Select
            value={highlightParams.metric}
            onValueChange={(v: any) => setHighlightParams({ ...highlightParams, metric: v })}
          >
            <SelectTrigger className="w-[130px]">
              <SelectValue />
            </SelectTrigger>
            <SelectContent>
              <SelectItem value="efficiency">Efficiency</SelectItem>
              <SelectItem value="production">Production</SelectItem>
            </SelectContent>
          </Select>
        </div>
      </div>

      {error ? (
        <div className="text-destructive p-4 text-center">{error}</div>
      ) : (
        null // Table is rendered in tableView prop
      )}
    </ReportContainer>
  );
}
