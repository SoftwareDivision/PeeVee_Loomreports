import { useMemo } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { getSortProductionReport, type SortProduction } from '@/services/reportMockData';
import { formatEfficiency } from '@/utils/rpmCalculator';

export default function SortProductionReport() {
  const data = useMemo(() => getSortProductionReport(), []);

  const chartData = useMemo(() => 
    [...data]
      .sort((a, b) => b.totalMeters - a.totalMeters)
      .slice(0, 10)
      .map((item) => ({
        name: item.sortNo,
        meters: item.totalMeters,
        efficiency: Math.round(item.averageEfficiency * 100),
      })),
    [data]
  );

  const columns = [
    { key: 'sortNo', header: 'Sort No', align: 'left' as const },
    { key: 'description', header: 'Description', align: 'left' as const },
    { 
      key: 'totalMeters', 
      header: 'Total Meters', 
      align: 'right' as const,
      render: (value: unknown) => (value as number).toLocaleString(),
      highlight: (value: unknown, row: SortProduction) => {
        const max = Math.max(...data.map(d => d.totalMeters));
        const min = Math.min(...data.map(d => d.totalMeters));
        if ((value as number) === max) return 'highest';
        if ((value as number) === min) return 'lowest';
        return null;
      },
    },
    { 
      key: 'loomCount', 
      header: 'Looms', 
      align: 'center' as const,
    },
    { key: 'pick', header: 'Pick', align: 'center' as const },
    { 
      key: 'averageEfficiency', 
      header: 'Avg Efficiency', 
      align: 'right' as const,
      render: (value: unknown) => formatEfficiency(value as number),
    },
  ];

  const chartView = (
    <div className="h-[400px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis 
            dataKey="name" 
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
            angle={-45}
            textAnchor="end"
            height={60}
          />
          <YAxis 
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
            label={{ 
              value: 'Meters', 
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
          <Bar 
            dataKey="meters" 
            fill="hsl(var(--primary))" 
            radius={[4, 4, 0, 0]}
            name="Total Meters"
          />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );

  const tableView = (
    <DataTable data={data} columns={columns} keyField="sortNo" />
  );

  return (
    <ReportContainer
      title="Sort Production Report"
      description="Production metrics grouped by sort/variety"
      chartView={chartView}
      tableView={tableView}
      onExport={() => console.log('Export Sort Production')}
      onPrint={() => window.print()}
    >
      {null}
    </ReportContainer>
  );
}
