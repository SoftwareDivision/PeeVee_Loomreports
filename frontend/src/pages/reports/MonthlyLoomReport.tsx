import { useState, useEffect, useMemo } from 'react';
import { Loader2, Zap, ArrowDown, ArrowUp, Minus, Filter, Search, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { format } from 'date-fns';
import { ComposedChart, Bar, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { handlePrintReport } from '@/utils/printUtils';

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

import { ReportProps } from '@/types/reports';

export default function MonthlyLoomReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<MonthlyLoomReportData[]>([]);
  const [days, setDays] = useState<string[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const [month, setMonth] = useState<string>((propDate ? propDate.getMonth() + 1 : new Date().getMonth() + 1).toString());
  const [year, setYear] = useState<string>((propDate ? propDate.getFullYear() : new Date().getFullYear()).toString());
  const [shift, setShift] = useState<string>(propShift || 'All');
  const [viewType, setViewType] = useState<'list' | 'matrix'>('list');
  const [searchTerm, setSearchTerm] = useState('');
  const [highlightParams, setHighlightParams] = useState({
    metric: 'efficiency' as 'efficiency' | 'production',
    count: 5
  });

  // Sync with props
  useEffect(() => {
    if (propDate) {
      setMonth((propDate.getMonth() + 1).toString());
      setYear(propDate.getFullYear().toString());
    }
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);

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

  // Client-side filtering & sorting
  const filteredData = useMemo(() => {
    let result = data;
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(item =>
        item.loomNo.toString().includes(lower)
      );
    }
    return [...result].sort((a, b) => a.loomNo - b.loomNo);
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    const csvHeader = ['Loom No', 'Total Production (mtrs)', 'Average Efficiency (%)'].join(',');
    const csvRows = filteredData.map(r => {
      return `${r.loomNo},${r.totalProduction},${formatEfficiency(r.averageEfficiency)}`;
    }).join('\n');

    const blob = new Blob([csvHeader + '\n' + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `monthly-loom-${year}-${month}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => handlePrintReport({
    title: 'Monthly Loom Production Report',
    dateLabel: `${new Date(parseInt(year), parseInt(month) - 1).toLocaleString('default', { month: 'long' })} ${year}${shift !== 'All' ? ` | Shift: ${shift}` : ''}`,
  });

  const getHighlightedData = () => {
    if (!filteredData.length) return { highest: [], lowest: [] };

    const sorted = [...filteredData].sort((a, b) => {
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

  const columns = [
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    { key: 'totalProduction' as const, header: 'Production', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'averageEfficiency' as const, header: 'Efficiency (%)', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v)) },
  ];

  return (
    <ReportContainer
      title="Monthly Loom Production"
      description={`Month-wise performance analysis per loom • ${new Date(parseInt(year), parseInt(month) - 1).toLocaleString('default', { month: 'long' })} ${year}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[450px] p-4 bg-card rounded-xl border border-border/50 shadow-sm relative overflow-hidden group">
          <div className="absolute top-0 left-0 w-1 h-full bg-primary/20" />
          <ResponsiveContainer width="100%" height="100%">
            <ComposedChart
              data={filteredData.map(item => ({
                loomNo: `Loom ${item.loomNo}`,
                production: Math.round(item.totalProduction),
                efficiency: Number(item.averageEfficiency.toFixed(1))
              }))}
              margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} opacity={0.5} />
              <XAxis
                dataKey="loomNo"
                stroke="hsl(var(--muted-foreground))"
                fontSize={9}
                tick={{ fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
                interval={Math.ceil(filteredData.length / 20)} // Show representative ticks if many looms
              />
              <YAxis
                yAxisId="left"
                stroke="hsl(var(--muted-foreground))"
                fontSize={10}
                tick={{ fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
                tickFormatter={(value) => value.toLocaleString()}
                label={{ value: 'Total Production (mtrs)', angle: -90, position: 'insideLeft', fontSize: 11, offset: 10, fill: 'hsl(var(--primary))' }}
              />
              <YAxis
                yAxisId="right"
                orientation="right"
                stroke="hsl(var(--muted-foreground))"
                fontSize={10}
                tick={{ fill: 'hsl(var(--muted-foreground))' }}
                axisLine={false}
                tickLine={false}
                domain={[0, 100]}
                label={{ value: 'Avg Efficiency (%)', angle: 90, position: 'insideRight', fontSize: 11, offset: 10, fill: '#f59e0b' }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'rgba(255, 255, 255, 0.95)',
                  backdropFilter: 'blur(8px)',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: '12px',
                  boxShadow: '0 10px 15px -3px rgba(0, 0, 0, 0.1)',
                  fontSize: '12px'
                }}
                itemStyle={{ padding: '0px' }}
                cursor={{ fill: 'hsl(var(--muted))', opacity: 0.4 }}
              />
              <Legend verticalAlign="top" height={36} iconType="circle" />
              <Bar
                yAxisId="left"
                dataKey="production"
                fill="hsl(var(--primary))"
                radius={[4, 4, 0, 0]}
                name="Total Production"
                barSize={20}
                animationDuration={1500}
              />
              <Line
                yAxisId="right"
                type="monotone"
                dataKey="efficiency"
                stroke="#f59e0b"
                strokeWidth={3}
                dot={filteredData.length < 50} // Only show dots if few looms to avoid clutter
                activeDot={{ r: 5, strokeWidth: 0 }}
                name="Avg Efficiency"
                animationDuration={1500}
              />
            </ComposedChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={
        <div className="space-y-6">

          {/* Search and Toggle Bar */}
          <div className="flex flex-col sm:flex-row items-center justify-between gap-4 print:hidden">
            <div className="flex items-center gap-4 w-full sm:w-auto">
              <div className="relative w-full sm:w-[300px]">
                <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search by loom number..."
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                  className="w-full pl-10 pr-4 py-2 text-sm border rounded-xl bg-background focus:ring-2 focus:ring-primary/20 outline-none transition-all"
                />
              </div>

              <div className="flex p-1 bg-muted rounded-xl border border-border/50">
                <button
                  onClick={() => setViewType('list')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${viewType === 'list' ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground'}`}
                >
                  List View
                </button>
                <button
                  onClick={() => setViewType('matrix')}
                  className={`px-3 py-1.5 text-xs font-bold rounded-lg transition-all ${viewType === 'matrix' ? 'bg-background shadow-sm text-primary' : 'text-muted-foreground'}`}
                >
                  Horizontal View
                </button>
              </div>
            </div>

            <div className="text-sm font-medium text-muted-foreground">
              Showing <span className="text-foreground">{filteredData.length}</span> Looms
            </div>
          </div>

          <div className="print:hidden">
            {viewType === 'list' ? (
              <DataTable
                data={filteredData}
                columns={columns}
                pageSize={100}
                keyField="loomNo"
              />
            ) : (
              <div className="overflow-x-auto border rounded-xl shadow-sm print:hidden">
                <table className="w-full text-[11px] border-collapse print:hidden">
                  <thead className="bg-muted/50 border-b">
                    <tr>
                      <th className="sticky left-0 bg-muted z-10 p-2 text-left border-r min-w-[80px] shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">Loom No</th>
                      <th className="p-2 text-right border-r font-bold bg-primary/5 min-w-[90px]">Total Production</th>
                      {days.map(d => (
                        <th key={d} className="p-2 text-center border-r min-w-[40px] font-medium">{d.split('-')[2]}</th>
                      ))}
                    </tr>
                  </thead>
                  <tbody>
                    {filteredData.map(row => (
                      <tr key={row.loomNo} className="border-b transition-colors hover:bg-muted/30">
                        <td className="sticky left-0 bg-background z-10 p-2 border-r font-bold shadow-[2px_0_5px_-2px_rgba(0,0,0,0.1)]">{row.loomNo}</td>
                        <td className="p-2 text-right border-r font-mono font-bold bg-primary/5">{row.totalProduction.toLocaleString()}</td>
                        {days.map(d => {
                          const val = row.dailyProduction.find(dp => dp.date === d)?.production || 0;
                          return (
                            <td key={d} className={`p-1 text-center border-r font-mono ${val === 0 ? 'text-muted-foreground/20' : ''}`}>
                              {val || '-'}
                            </td>
                          );
                        })}
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            )}
          </div>

          {/* Simplified Print Layout: Always 6-column summary, no daily records */}
          <div className="hidden print:block print:overflow-visible relative">
            <style dangerouslySetInnerHTML={{
              __html: `
              @media print {
                * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
                body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
                .print\\:block { display: block !important; }
                .break-inside-avoid { break-inside: avoid !important; }
                @page { size: landscape !important; margin: 0.5cm !important; }
                .print-text { font-size: 6.5pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
                .print-table th, .print-table td { border: 0.5pt solid black; padding: 1px 2px; line-height: 1.1; }
                .grid { display: grid !important; }
                .grid-cols-6 { grid-template-columns: repeat(6, minmax(0, 1fr)) !important; }
                .gap-3 { gap: 0.75rem !important; }
                .space-y-6 > :not([hidden]) ~ :not([hidden]) { margin-top: 0 !important; }
              }
            `}} />
            <div className="grid grid-cols-6 gap-3">
              {[0, 1, 2, 3, 4, 5].map(colIdx => {
                const itemsPerCol = Math.ceil(filteredData.length / 6);
                const colData = filteredData.slice(colIdx * itemsPerCol, (colIdx + 1) * itemsPerCol);

                return (
                  <div key={colIdx} className="space-y-0">
                    <table className="print-table print-text">
                      <thead>
                        <tr className="bg-gray-100 font-bold">
                          <th className="text-center w-8">Loom</th>
                          <th className="text-right w-16">Prod</th>
                          <th className="text-right w-12">Eff %</th>
                        </tr>
                      </thead>
                      <tbody>
                        {colData.map(row => (
                          <tr key={row.loomNo}>
                            <td className="text-center font-bold">{row.loomNo}</td>
                            <td className="text-right">{Math.round(row.totalProduction || 0).toLocaleString()}</td>
                            <td className="text-right font-bold">{formatEfficiency(row.averageEfficiency)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                );
              })}
            </div>

            {/* Grand Total */}
            <div className="mt-4 break-inside-avoid overflow-hidden border border-black">
              <table className="w-full print:text-[8pt] border-collapse print-table">
                <tbody className="divide-x divide-black">
                  <tr className="bg-gray-100">
                    <td className="px-4 py-2 font-bold uppercase text-black w-1/4">Grand Total Production</td>
                    <td className="px-4 py-2 font-bold text-black text-right w-1/4 bg-yellow-100">
                      {Math.round(filteredData.reduce((acc, curr) => acc + (curr.totalProduction || 0), 0)).toLocaleString()} Mtrs
                    </td>
                    <td className="px-4 py-2 font-bold uppercase text-black w-1/4">Monthly Avg Efficiency</td>
                    <td className="px-4 py-2 font-bold text-black text-right w-1/4 bg-yellow-100">
                      {filteredData.length > 0 ? formatEfficiency(filteredData.reduce((acc, curr) => acc + curr.averageEfficiency, 0) / filteredData.length) : '0%'}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          <div className="p-4 bg-primary/5 rounded-xl flex justify-between items-center font-bold border border-primary/20 print:hidden">
            <span className="text-primary uppercase tracking-wider text-xs">Grand Total Production</span>
            <span className="text-xl font-mono">
              {filteredData.reduce((acc, curr) => acc + (curr.totalProduction || 0), 0).toLocaleString()} <span className="text-sm font-normal text-muted-foreground">Mtrs</span>
            </span>
          </div>
        </div>
      }
    >
      {!isPrintHub && (
        <div className="mb-6 flex flex-col xl:flex-row gap-6 xl:items-center justify-between p-4 bg-muted/30 rounded-xl border border-border/50 print:hidden">
          <div className="flex flex-wrap items-center gap-4">
            <div className="flex items-center gap-2 bg-card px-3 py-1.5 rounded-lg border shadow-sm">
              <Filter className="h-4 w-4 text-primary" />
              <div className="flex gap-1 divide-x">
                <Select value={month} onValueChange={setMonth}>
                  <SelectTrigger className="w-[120px] h-8 border-none bg-transparent focus:ring-0">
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
                  <SelectTrigger className="w-[90px] h-8 border-none bg-transparent focus:ring-0 ml-1">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="2024">2024</SelectItem>
                    <SelectItem value="2025">2025</SelectItem>
                    <SelectItem value="2026">2026</SelectItem>
                  </SelectContent>
                </Select>
              </div>
            </div>

            <Select value={shift} onValueChange={setShift}>
              <SelectTrigger className="w-[140px] bg-card border-border/50 shadow-sm">
                <SelectValue placeholder="All Shifts" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Shifts</SelectItem>
                <SelectItem value="A">Shift A</SelectItem>
                <SelectItem value="B">Shift B</SelectItem>
                <SelectItem value="C">Shift C</SelectItem>
              </SelectContent>
            </Select>

            <Button variant="default" size="sm" onClick={fetchData} className="shadow-sm">
              <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
            </Button>
          </div>

          <div className="flex items-center gap-3 bg-card px-4 py-2 rounded-lg border shadow-sm">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Highlight Top/Bottom:</span>
            <div className="flex items-center gap-2">
              <div className="flex items-center gap-2">
                <Select
                  value={highlightParams.metric}
                  onValueChange={(v: any) => setHighlightParams({ ...highlightParams, metric: v })}
                >
                  <SelectTrigger className="w-[110px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="efficiency">Efficiency</SelectItem>
                    <SelectItem value="production">Production</SelectItem>
                  </SelectContent>
                </Select>
                <Select
                  value={highlightParams.count.toString()}
                  onValueChange={(v: string) => setHighlightParams({ ...highlightParams, count: parseInt(v) })}
                >
                  <SelectTrigger className="w-[60px] h-8 text-xs">
                    <SelectValue />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="3">3</SelectItem>
                    <SelectItem value="5">5</SelectItem>
                    <SelectItem value="10">10</SelectItem>
                  </SelectContent>
                </Select>
              </div>
              <div className="flex items-center border-l pl-2 gap-1">
                <Search className="h-3 w-3 text-muted-foreground" />
                <input
                  type="text"
                  placeholder="Search loom..."
                  className="bg-transparent border-none outline-none text-xs w-[120px]"
                  value={searchTerm}
                  onChange={(e) => setSearchTerm(e.target.value)}
                />
              </div>
            </div>
          </div>
        </div>
      )}
    </ReportContainer>
  );
}
