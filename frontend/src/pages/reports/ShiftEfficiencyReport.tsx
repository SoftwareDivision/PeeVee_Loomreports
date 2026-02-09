import { useMemo } from 'react';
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
  Cell,
} from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { ShiftCard } from '@/components/dashboard/ShiftCard';
import { getShiftEfficiencyReport, getProductionTrend } from '@/services/mockData';
import { formatEfficiency } from '@/utils/rpmCalculator';

export default function ShiftEfficiencyReport() {
  const shiftData = getShiftEfficiencyReport();
  const trendData = getProductionTrend(14);

  // Prepare comparison data
  const comparisonData = useMemo(() => {
    return shiftData.map((shift) => ({
      name: `Shift ${shift.shift}`,
      today: shift.todayProduction,
      mtd: Math.round(shift.mtdProduction / 30), // Daily average from MTD
      todayEff: Math.round(shift.todayEfficiency * 100),
      mtdEff: Math.round(shift.mtdEfficiency * 100),
    }));
  }, [shiftData]);

  // Calculate totals
  const todayTotal = shiftData.reduce((sum, s) => sum + s.todayProduction, 0);
  const mtdTotal = shiftData.reduce((sum, s) => sum + s.mtdProduction, 0);
  const avgTodayEff = shiftData.reduce((sum, s) => sum + s.todayEfficiency, 0) / 3;
  const avgMtdEff = shiftData.reduce((sum, s) => sum + s.mtdEfficiency, 0) / 3;

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold gradient-text">Shift-wise Efficiency</h1>
        <p className="text-muted-foreground">Today vs Month-to-Date performance comparison</p>
      </motion.div>

      {/* Summary Stats */}
      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.1 }}
        >
          <GlassCard className="p-4 text-center">
            <p className="text-sm text-muted-foreground">Today's Production</p>
            <p className="text-2xl font-bold gradient-text">{todayTotal.toLocaleString()} m</p>
          </GlassCard>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.15 }}
        >
          <GlassCard className="p-4 text-center">
            <p className="text-sm text-muted-foreground">Today's Efficiency</p>
            <p className="text-2xl font-bold text-success">{formatEfficiency(avgTodayEff)}</p>
          </GlassCard>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
        >
          <GlassCard className="p-4 text-center">
            <p className="text-sm text-muted-foreground">MTD Production</p>
            <p className="text-2xl font-bold text-foreground">{mtdTotal.toLocaleString()} m</p>
          </GlassCard>
        </motion.div>
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.25 }}
        >
          <GlassCard className="p-4 text-center">
            <p className="text-sm text-muted-foreground">MTD Efficiency</p>
            <p className="text-2xl font-bold text-foreground">{formatEfficiency(avgMtdEff)}</p>
          </GlassCard>
        </motion.div>
      </div>

      {/* Shift Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {shiftData.map((shift, idx) => (
          <ShiftCard key={shift.shift} data={shift} delay={0.3 + idx * 0.1} />
        ))}
      </div>

      {/* Charts */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        {/* Production Comparison */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.6 }}
        >
          <GlassCard className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Production Comparison</h3>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '12px',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="today" name="Today" fill="hsl(201, 68%, 51%)" radius={[4, 4, 0, 0]} />
                  <Bar dataKey="mtd" name="Daily Avg (MTD)" fill="hsl(202, 57%, 70%)" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </motion.div>

        {/* Efficiency Comparison */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.7 }}
        >
          <GlassCard className="p-6">
            <h3 className="text-lg font-semibold text-foreground mb-4">Efficiency Comparison (%)</h3>
            <div className="h-[300px]">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={comparisonData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <YAxis domain={[0, 100]} stroke="hsl(var(--muted-foreground))" fontSize={12} />
                  <Tooltip
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: '12px',
                    }}
                  />
                  <Legend />
                  <Bar dataKey="todayEff" name="Today Efficiency" radius={[4, 4, 0, 0]}>
                    {comparisonData.map((entry, index) => (
                      <Cell
                        key={`cell-${index}`}
                        fill={entry.todayEff >= 85 ? 'hsl(122, 39%, 49%)' : entry.todayEff >= 70 ? 'hsl(36, 100%, 50%)' : 'hsl(202, 57%, 70%)'}
                      />
                    ))}
                  </Bar>
                  <Bar dataKey="mtdEff" name="MTD Efficiency" fill="hsl(var(--muted-foreground))" radius={[4, 4, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            </div>
          </GlassCard>
        </motion.div>
      </div>

      {/* 14-Day Trend */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.8 }}
      >
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">14-Day Production Trend</h3>
          <div className="h-[300px]">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={trendData} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                <Tooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: '12px',
                  }}
                />
                <Bar dataKey="production" name="Production (m)" fill="hsl(201, 68%, 51%)" radius={[4, 4, 0, 0]} />
              </BarChart>
            </ResponsiveContainer>
          </div>
        </GlassCard>
      </motion.div>
    </div>
  );
}
