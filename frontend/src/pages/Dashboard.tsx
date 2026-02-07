import { motion } from 'framer-motion';
import { Factory, Gauge, Timer, AlertTriangle, TrendingUp, Activity } from 'lucide-react';
import { StatCard } from '@/components/dashboard/StatCard';
import { ChartWidget } from '@/components/dashboard/ChartWidget';
import { ShiftCard } from '@/components/dashboard/ShiftCard';
import { GlassCard } from '@/components/ui/glass-card';
import { 
  getDashboardStats, 
  getProductionTrend, 
  getShiftEfficiencyReport,
  getMajorDetentions,
} from '@/services/mockData';
import { formatEfficiency } from '@/utils/rpmCalculator';

export default function Dashboard() {
  const stats = getDashboardStats();
  const trendData = getProductionTrend(7);
  const shiftData = getShiftEfficiencyReport();
  const majorDetentions = getMajorDetentions();

  const powerFailure = majorDetentions.find(d => d.type === 'PowerFailure');

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="mb-2"
      >
        <h1 className="text-3xl font-bold gradient-text">Production Dashboard</h1>
        <p className="text-muted-foreground">Real-time manufacturing insights</p>
      </motion.div>

      {/* Critical Alert */}
      {powerFailure && powerFailure.today > 0 && (
        <motion.div
          initial={{ opacity: 0, scale: 0.95 }}
          animate={{ opacity: 1, scale: 1 }}
        >
          <GlassCard className="p-4 border-destructive/50 pulse-alert">
            <div className="flex items-center gap-3">
              <AlertTriangle className="h-6 w-6 text-destructive" />
              <div>
                <p className="font-semibold text-destructive">Power Failure Alert</p>
                <p className="text-sm text-muted-foreground">
                  {powerFailure.affectedLooms} looms affected • {powerFailure.today} minutes today
                </p>
              </div>
            </div>
          </GlassCard>
        </motion.div>
      )}

      {/* Stats Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
        <StatCard
          title="Total Production"
          value={`${stats.totalProduction.toLocaleString()} m`}
          icon={Factory}
          trend={{ value: stats.comparedToYesterday.production, direction: 'up' }}
          variant="primary"
          delay={0.1}
        />
        <StatCard
          title="Average Efficiency"
          value={formatEfficiency(stats.averageEfficiency)}
          icon={Gauge}
          trend={{ value: stats.comparedToYesterday.efficiency, direction: 'up' }}
          variant="success"
          delay={0.2}
        />
        <StatCard
          title="Active Looms"
          value={`${stats.activeLoons}/${stats.totalLooms}`}
          subtitle="Running now"
          icon={Activity}
          variant="default"
          delay={0.3}
        />
        <StatCard
          title="Detention Hours"
          value={`${stats.detentionHours} hrs`}
          subtitle="Today total"
          icon={Timer}
          variant="warning"
          delay={0.4}
        />
      </div>

      {/* Charts Row */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <ChartWidget
          title="Production Trend (7 Days)"
          type="area"
          data={trendData}
          dataKeys={{ x: 'date', y: 'production' }}
          delay={0.5}
        />
        <ChartWidget
          title="Efficiency Trend (%)"
          type="bar"
          data={trendData}
          dataKeys={{ x: 'date', y: 'efficiency' }}
          delay={0.6}
        />
      </div>

      {/* Shift Cards */}
      <div>
        <h2 className="text-xl font-semibold text-foreground mb-4 flex items-center gap-2">
          <TrendingUp className="h-5 w-5 text-primary" />
          Shift-wise Performance
        </h2>
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {shiftData.map((shift, idx) => (
            <ShiftCard key={shift.shift} data={shift} delay={0.7 + idx * 0.1} />
          ))}
        </div>
      </div>

      {/* Major Detentions Summary */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 1 }}
      >
        <GlassCard className="p-6">
          <h2 className="text-xl font-semibold text-foreground mb-4">Major Detentions Summary</h2>
          <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
            {majorDetentions.map((detention) => (
              <div
                key={detention.type}
                className="p-4 rounded-xl bg-accent/50 text-center"
              >
                <p className="text-sm text-muted-foreground mb-1">{detention.type}</p>
                <p className="text-2xl font-bold text-foreground">{detention.today} min</p>
                <p className="text-xs text-muted-foreground">
                  {detention.affectedLooms} looms
                </p>
              </div>
            ))}
          </div>
        </GlassCard>
      </motion.div>
    </div>
  );
}
