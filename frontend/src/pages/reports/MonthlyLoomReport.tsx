import { useState, useMemo } from 'react';
import {
  LineChart,
  Line,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
} from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { getMonthlyLoomReport } from '@/services/mockData';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { exportToExcel } from '@/utils/excelParser';
import type { MonthlyLoomReport as MonthlyLoomReportType } from '@/types';

export default function MonthlyLoomReport() {
  const [isPinned, setIsPinned] = useState(false);
  const data = useMemo(() => getMonthlyLoomReport(), []);

  // Prepare chart data - aggregate all looms by date
  const chartData = useMemo(() => {
    const dateMap = new Map<string, { date: string; totalProduction: number; avgEfficiency: number; count: number }>();
    
    data.forEach((loom) => {
      loom.dailyProduction.forEach((day) => {
        const existing = dateMap.get(day.date);
        if (existing) {
          existing.totalProduction += day.production;
          existing.avgEfficiency += day.efficiency;
          existing.count++;
        } else {
          dateMap.set(day.date, {
            date: day.date,
            totalProduction: day.production,
            avgEfficiency: day.efficiency,
            count: 1,
          });
        }
      });
    });

    return Array.from(dateMap.values())
      .map((d) => ({
        date: new Date(d.date).toLocaleDateString('en-US', { day: 'numeric', month: 'short' }),
        production: d.totalProduction,
        efficiency: Math.round((d.avgEfficiency / d.count) * 100),
      }))
      .sort((a, b) => new Date(a.date).getTime() - new Date(b.date).getTime())
      .slice(-15);
  }, [data]);

  // Find max and min for highlighting
  const maxProd = Math.max(...data.map((d) => d.totalProduction));
  const minProd = Math.min(...data.map((d) => d.totalProduction));

  const columns = [
    { key: 'loomNo', header: 'Loom No', align: 'center' as const },
    { 
      key: 'totalProduction', 
      header: 'Total Production (m)', 
      align: 'right' as const,
      render: (value: unknown) => (value as number).toLocaleString(),
      highlight: (value: unknown) => {
        if (value === maxProd) return 'highest';
        if (value === minProd) return 'lowest';
        return null;
      },
    },
    { 
      key: 'averageEfficiency', 
      header: 'Avg Efficiency', 
      align: 'right' as const,
      render: (value: unknown) => formatEfficiency(value as number),
    },
    {
      key: 'dailyProduction',
      header: 'Days Active',
      align: 'center' as const,
      render: (value: unknown) => (value as MonthlyLoomReportType['dailyProduction']).length,
    },
  ];

  const handleExport = () => {
    const exportData = data.map((loom) => ({
      'Loom No': loom.loomNo,
      'Total Production (m)': loom.totalProduction,
      'Average Efficiency (%)': Math.round(loom.averageEfficiency * 100),
      'Days Active': loom.dailyProduction.length,
    }));
    exportToExcel(exportData, 'monthly-loom-report.xlsx', 'Loom Production');
  };

  const grandTotal = data.reduce((sum, d) => sum + d.totalProduction, 0);
  const avgEfficiency = data.reduce((sum, d) => sum + d.averageEfficiency, 0) / data.length;

  return (
    <div className="space-y-6">
      <ReportContainer
        title="Monthly Loom Production"
        description="Production and efficiency by loom for the current month"
        onExport={handleExport}
        isPinned={isPinned}
        onTogglePin={() => setIsPinned(!isPinned)}
        chartView={
          <div className="h-[350px]">
            <ResponsiveContainer width="100%" height="100%">
              <LineChart data={chartData} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
                <defs>
                  <linearGradient id="colorProd" x1="0" y1="0" x2="0" y2="1">
                    <stop offset="5%" stopColor="hsl(4, 90%, 58%)" stopOpacity={0.3} />
                    <stop offset="95%" stopColor="hsl(4, 90%, 58%)" stopOpacity={0} />
                  </linearGradient>
                </defs>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '12px',
                  }}
                />
                <Legend />
                <Line
                  yAxisId="left"
                  type="monotone"
                  dataKey="production"
                  stroke="hsl(4, 90%, 58%)"
                  strokeWidth={2}
                  dot={{ fill: 'hsl(4, 90%, 58%)', strokeWidth: 2 }}
                  name="Production (m)"
                />
                <Line
                  yAxisId="right"
                  type="monotone"
                  dataKey="efficiency"
                  stroke="hsl(122, 39%, 49%)"
                  strokeWidth={2}
                  dot={{ fill: 'hsl(122, 39%, 49%)', strokeWidth: 2 }}
                  name="Efficiency (%)"
                />
              </LineChart>
            </ResponsiveContainer>
          </div>
        }
        tableView={
          <div className="space-y-4">
            <DataTable
              data={data}
              columns={columns}
              keyField="loomNo"
            />
            {/* Grand Total Row */}
            <div className="glass-card p-4 flex justify-between items-center">
              <span className="font-semibold text-foreground">Grand Total</span>
              <div className="flex gap-8">
                <span className="text-foreground">
                  <span className="text-muted-foreground mr-2">Production:</span>
                  <span className="font-bold text-primary">{grandTotal.toLocaleString()} m</span>
                </span>
                <span className="text-foreground">
                  <span className="text-muted-foreground mr-2">Avg Efficiency:</span>
                  <span className="font-bold text-success">{formatEfficiency(avgEfficiency)}</span>
                </span>
              </div>
            </div>
          </div>
        }
      >
        <div />
      </ReportContainer>
    </div>
  );
}
