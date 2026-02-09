import { useMemo, useState } from 'react';
import { motion } from 'framer-motion';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend,
  PieChart,
  Pie,
  Cell,
} from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { getDetentionSummary, getMajorDetentions } from '@/services/mockData';
import { exportToExcel } from '@/utils/excelParser';
import type { DetentionSummary } from '@/types';

const COLORS = [
  'hsl(201, 68%, 51%)',  // Primary blue
  'hsl(202, 57%, 70%)',  // Lighter blue
  'hsl(36, 100%, 50%)',  // Warning
  'hsl(122, 39%, 49%)',  // Success
  'hsl(213, 50%, 35%)',  // Dark blue
  'hsl(210, 40%, 50%)',  // Blue
  'hsl(280, 60%, 50%)',  // Purple
  'hsl(45, 80%, 50%)',   // Yellow
];

export default function DetentionReport() {
  const [isPinned, setIsPinned] = useState(false);
  const detentionData = useMemo(() => getDetentionSummary(), []);
  const majorDetentions = useMemo(() => getMajorDetentions(), []);

  // Prepare pie chart data
  const pieData = useMemo(() => {
    const totals = {
      beamKnotting: 0,
      beamGaitting: 0,
      electrical: 0,
      general: 0,
      powerFailure: 0,
      compressor: 0,
      labourShort: 0,
      other: 0,
    };

    detentionData.forEach((d) => {
      totals.beamKnotting += d.beamKnotting;
      totals.beamGaitting += d.beamGaitting;
      totals.electrical += d.electrical;
      totals.general += d.general;
      totals.powerFailure += d.powerFailure;
      totals.compressor += d.compressor;
      totals.labourShort += d.labourShort;
      totals.other += d.other;
    });

    return [
      { name: 'Beam Knotting', value: totals.beamKnotting },
      { name: 'Beam Gaitting', value: totals.beamGaitting },
      { name: 'Electrical', value: totals.electrical },
      { name: 'General', value: totals.general },
      { name: 'Power Failure', value: totals.powerFailure },
      { name: 'Compressor', value: totals.compressor },
      { name: 'Labour Short', value: totals.labourShort },
      { name: 'Other', value: totals.other },
    ].filter((d) => d.value > 0);
  }, [detentionData]);

  // Stacked bar chart data (top 10 looms)
  const barData = useMemo(() => {
    return detentionData
      .sort((a, b) => b.total - a.total)
      .slice(0, 10)
      .map((d) => ({
        loom: `L${d.loomNo}`,
        'Beam Knotting': d.beamKnotting,
        'Beam Gaitting': d.beamGaitting,
        'Electrical': d.electrical,
        'General': d.general,
        'Power Failure': d.powerFailure,
        'Compressor': d.compressor,
        'Labour Short': d.labourShort,
        'Other': d.other,
      }));
  }, [detentionData]);

  const columns = [
    { key: 'loomNo', header: 'Loom', align: 'center' as const },
    { key: 'beamKnotting', header: 'Beam Knotting', align: 'right' as const },
    { key: 'beamGaitting', header: 'Beam Gaitting', align: 'right' as const },
    { key: 'electrical', header: 'Electrical', align: 'right' as const },
    { key: 'general', header: 'General', align: 'right' as const },
    { key: 'powerFailure', header: 'Power Failure', align: 'right' as const },
    { key: 'compressor', header: 'Compressor', align: 'right' as const },
    { key: 'labourShort', header: 'Labour Short', align: 'right' as const },
    { key: 'other', header: 'Other', align: 'right' as const },
    {
      key: 'total',
      header: 'Total (min)',
      align: 'right' as const,
      render: (value: unknown) => (
        <span className="font-semibold text-primary">{value as number}</span>
      ),
    },
  ];

  const handleExport = () => {
    const exportData = detentionData.map((d) => ({
      'Loom No': d.loomNo,
      'Beam Knotting': d.beamKnotting,
      'Beam Gaitting': d.beamGaitting,
      'Electrical': d.electrical,
      'General': d.general,
      'Power Failure': d.powerFailure,
      'Compressor': d.compressor,
      'Labour Short': d.labourShort,
      'Other': d.other,
      'Total (min)': d.total,
    }));
    exportToExcel(exportData, 'detention-report.xlsx', 'Detentions');
  };

  const totalDetention = detentionData.reduce((sum, d) => sum + d.total, 0);

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold gradient-text">Detention Analysis</h1>
        <p className="text-muted-foreground">Monthly detention breakdown by loom and reason</p>
      </motion.div>

      {/* Major Detentions Cards */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {majorDetentions.map((detention, idx) => (
          <motion.div
            key={detention.type}
            initial={{ opacity: 0, y: 20 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{ delay: idx * 0.1 }}
          >
            <GlassCard className={`p-4 ${detention.type === 'PowerFailure' ? 'border-destructive/50' : ''}`}>
              <p className="text-sm text-muted-foreground">{detention.type}</p>
              <p className="text-2xl font-bold text-foreground">{detention.upToDate} min</p>
              <div className="flex items-center justify-between mt-2 text-xs text-muted-foreground">
                <span>Today: {detention.today} min</span>
                <span>{detention.affectedLooms} looms</span>
              </div>
            </GlassCard>
          </motion.div>
        ))}
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Pie Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.4 }}
        >
          <GlassCard className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Detention Distribution</h3>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <PieChart>
                  <Pie
                    data={pieData}
                    cx="50%"
                    cy="50%"
                    innerRadius={60}
                    outerRadius={100}
                    paddingAngle={2}
                    dataKey="value"
                    label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                    labelLine={false}
                  >
                    {pieData.map((_, index) => (
                      <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                    ))}
                  </Pie>
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '12px',
                    }}
                    formatter={(value: number) => [`${value} min`, '']}
                  />
                </PieChart>
              </ResponsiveContainer>
            </div>
            <div className="text-center mt-4">
              <p className="text-sm text-muted-foreground">Total Detention</p>
              <p className="text-2xl font-bold text-primary">{totalDetention.toLocaleString()} min</p>
            </div>
          </GlassCard>
        </motion.div>

        {/* Stacked Bar Chart */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.5 }}
        >
          <GlassCard className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Top 10 Looms by Detention</h3>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={barData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="loom" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '12px',
                    }}
                  />
                  <Legend wrapperStyle={{ fontSize: '10px' }} />
                  {['Beam Knotting', 'Beam Gaitting', 'Electrical', 'General', 'Power Failure', 'Compressor', 'Labour Short', 'Other'].map((key, idx) => (
                    <Bar
                      key={key}
                      dataKey={key}
                      stackId="a"
                      fill={COLORS[idx % COLORS.length]}
                    />
                  ))}
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </motion.div>
      </div>

      {/* Data Table */}
      <ReportContainer
        title="Detention Details"
        description="All looms detention breakdown (minutes)"
        onExport={handleExport}
        isPinned={isPinned}
        onTogglePin={() => setIsPinned(!isPinned)}
      >
        <DataTable
          data={detentionData}
          columns={columns}
          keyField="loomNo"
        />
      </ReportContainer>
    </div>
  );
}
