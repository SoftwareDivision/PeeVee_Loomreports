import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell } from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { getKnottingGaittingReport, type KnottingGaittingEntry } from '@/services/reportMockData';
import { Badge } from '@/components/ui/badge';
import { GlassCard } from '@/components/ui/glass-card';

export default function KnottingGaittingReport() {
  const data = useMemo(() => getKnottingGaittingReport(), []);

  // Aggregate by loom for timeline view
  const loomSummary = useMemo(() => {
    const summary = new Map<number, { knotting: number; gaitting: number }>();
    
    data.forEach((entry) => {
      const current = summary.get(entry.loomNo) || { knotting: 0, gaitting: 0 };
      if (entry.activityType === 'Knotting') {
        current.knotting += entry.timeHours;
      } else {
        current.gaitting += entry.timeHours;
      }
      summary.set(entry.loomNo, current);
    });

    return Array.from(summary.entries())
      .map(([loomNo, hours]) => ({
        loomNo,
        knotting: Math.round(hours.knotting * 10) / 10,
        gaitting: Math.round(hours.gaitting * 10) / 10,
        total: Math.round((hours.knotting + hours.gaitting) * 10) / 10,
      }))
      .sort((a, b) => a.loomNo - b.loomNo);
  }, [data]);

  const totals = useMemo(() => ({
    knotting: Math.round(loomSummary.reduce((sum, l) => sum + l.knotting, 0) * 10) / 10,
    gaitting: Math.round(loomSummary.reduce((sum, l) => sum + l.gaitting, 0) * 10) / 10,
    total: Math.round(loomSummary.reduce((sum, l) => sum + l.total, 0) * 10) / 10,
    entries: data.length,
  }), [loomSummary, data]);

  const columns = [
    { key: 'loomNo', header: 'Loom', align: 'center' as const },
    { key: 'date', header: 'Date', align: 'left' as const },
    { 
      key: 'shift', 
      header: 'Shift', 
      align: 'center' as const,
      render: (value: unknown) => (
        <Badge variant="outline">{value as string}</Badge>
      ),
    },
    { 
      key: 'activityType', 
      header: 'Activity', 
      align: 'left' as const,
      render: (value: unknown) => (
        <Badge 
          variant={value === 'Knotting' ? 'default' : 'secondary'}
          className={value === 'Knotting' ? 'bg-primary' : 'bg-chart-2'}
        >
          {value as string}
        </Badge>
      ),
    },
    { 
      key: 'timeHours', 
      header: 'Time (Hours)', 
      align: 'right' as const,
      render: (value: unknown) => (value as number).toFixed(1),
    },
    { key: 'remarks', header: 'Remarks', align: 'left' as const },
  ];

  const chartView = (
    <div className="space-y-6">
      {/* Summary Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Total Entries</p>
          <p className="text-2xl font-bold">{totals.entries}</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Knotting Hours</p>
          <p className="text-2xl font-bold text-primary">{totals.knotting}h</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Gaitting Hours</p>
          <p className="text-2xl font-bold text-chart-2">{totals.gaitting}h</p>
        </GlassCard>
        <GlassCard className="p-4 text-center">
          <p className="text-sm text-muted-foreground">Total Hours</p>
          <p className="text-2xl font-bold">{totals.total}h</p>
        </GlassCard>
      </div>

      {/* Stacked Bar Chart by Loom */}
      <div className="h-[350px]">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={loomSummary} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis 
              dataKey="loomNo" 
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
              label={{ value: 'Loom No', position: 'bottom', fill: 'hsl(var(--muted-foreground))' }}
            />
            <YAxis 
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
              label={{ 
                value: 'Hours', 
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
            />
            <Legend />
            <Bar dataKey="knotting" stackId="a" fill="hsl(var(--primary))" name="Knotting" radius={[0, 0, 0, 0]} />
            <Bar dataKey="gaitting" stackId="a" fill="hsl(var(--chart-2))" name="Gaitting" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  );

  const tableView = (
    <DataTable data={data} columns={columns} keyField="id" />
  );

  return (
    <ReportContainer
      title="Knotting & Gaitting Report"
      description="Beam preparation activities tracking"
      chartView={chartView}
      tableView={tableView}
      onExport={() => console.log('Export Knotting & Gaitting')}
      onPrint={() => window.print()}
    >
      {null}
    </ReportContainer>
  );
}
