import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, ReferenceLine, Legend, Cell } from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { getSortWiseRPMReport, type SortRPM } from '@/services/reportMockData';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { Badge } from '@/components/ui/badge';
import { GlassCard } from '@/components/ui/glass-card';
import { cn } from '@/lib/utils';

export default function SortRPMReport() {
  const data = useMemo(() => getSortWiseRPMReport(), []);

  const chartData = useMemo(() => 
    data.map((item) => ({
      name: item.sortNo,
      target: item.targetRPM,
      actual: item.actualRPM,
      variance: item.variance,
    })),
    [data]
  );

  const summary = useMemo(() => ({
    totalSorts: data.length,
    avgTargetRPM: Math.round(data.reduce((sum, d) => sum + d.targetRPM, 0) / data.length),
    avgActualRPM: Math.round(data.reduce((sum, d) => sum + d.actualRPM, 0) / data.length * 10) / 10,
    belowTarget: data.filter(d => d.variance < 0).length,
    aboveTarget: data.filter(d => d.variance >= 0).length,
  }), [data]);

  const columns = [
    { key: 'sortNo', header: 'Sort No', align: 'left' as const },
    { key: 'description', header: 'Description', align: 'left' as const },
    { key: 'pick', header: 'Pick', align: 'center' as const },
    { key: 'loomCount', header: 'Looms', align: 'center' as const },
    { 
      key: 'totalMeters', 
      header: 'Meters', 
      align: 'right' as const,
      render: (value: unknown) => (value as number).toLocaleString(),
    },
    { 
      key: 'efficiency', 
      header: 'Efficiency', 
      align: 'right' as const,
      render: (value: unknown) => formatEfficiency(value as number),
    },
    { 
      key: 'targetRPM', 
      header: 'Target RPM', 
      align: 'right' as const,
    },
    { 
      key: 'actualRPM', 
      header: 'Actual RPM', 
      align: 'right' as const,
      render: (value: unknown, row: SortRPM) => (
        <span className={cn(
          'font-semibold',
          row.variance >= 0 ? 'text-success' : 'text-destructive'
        )}>
          {(value as number).toFixed(1)}
        </span>
      ),
    },
    { 
      key: 'variance', 
      header: 'Variance', 
      align: 'right' as const,
      render: (value: unknown) => {
        const v = value as number;
        return (
          <Badge 
            variant={v >= 0 ? 'default' : 'destructive'}
            className={cn(
              v >= 0 ? 'bg-success hover:bg-success/90' : ''
            )}
          >
            {v >= 0 ? '+' : ''}{v.toFixed(1)}
          </Badge>
        );
      },
    },
  ];

  const chartView = (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-5 gap-4">
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Total Sorts</p>
          <p className="text-2xl font-bold">{summary.totalSorts}</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Avg Target</p>
          <p className="text-2xl font-bold">{summary.avgTargetRPM}</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Avg Actual</p>
          <p className="text-2xl font-bold">{summary.avgActualRPM}</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Above Target</p>
          <p className="text-2xl font-bold text-success">{summary.aboveTarget}</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Below Target</p>
          <p className="text-2xl font-bold text-destructive">{summary.belowTarget}</p>
        </GlassCard>
      </div>

      {/* RPM Comparison Chart */}
      <div className="h-[400px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis 
              dataKey="name" 
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
              angle={-45}
              textAnchor="end"
              height={60}
            />
            <YAxis 
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
              domain={[100, 'dataMax + 20']}
              label={{ 
                value: 'RPM', 
                angle: -90, 
                position: 'insideLeft',
                fill: 'hsl(var(--muted-foreground))'
              }}
            />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
              formatter={(value: number, name: string) => [
                value.toFixed(1),
                name === 'target' ? 'Target RPM' : 'Actual RPM'
              ]}
            />
            <Legend />
            <Bar dataKey="target" fill="hsl(var(--muted))" name="Target RPM" radius={[4, 4, 0, 0]} />
            <Bar dataKey="actual" name="Actual RPM" radius={[4, 4, 0, 0]}>
              {chartData.map((entry, index) => (
                <Cell 
                  key={`cell-${index}`} 
                  fill={entry.variance >= 0 ? 'hsl(var(--success))' : 'hsl(var(--destructive))'} 
                />
              ))}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Formula Note */}
      <GlassCard className="p-4">
        <p className="text-sm text-muted-foreground">
          <strong>RPM Calculation:</strong> (Pick × Meter × Efficiency) ÷ Time
        </p>
      </GlassCard>
    </div>
  );

  const tableView = (
    <DataTable data={data} columns={columns} keyField="sortNo" />
  );

  return (
    <ReportContainer
      title="Sort-wise RPM Report"
      description="RPM performance analysis by sort with target comparison"
      chartView={chartView}
      tableView={tableView}
      onExport={() => console.log('Export Sort RPM')}
      onPrint={() => window.print()}
    >
      {null}
    </ReportContainer>
  );
}
