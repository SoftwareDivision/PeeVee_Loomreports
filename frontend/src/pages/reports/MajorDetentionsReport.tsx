import { motion } from 'framer-motion';
import { AlertTriangle, Zap, Wind, Users, HelpCircle } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { getMajorDetentions } from '@/services/mockData';
import { cn } from '@/lib/utils';

const iconMap = {
  PowerFailure: Zap,
  Compressor: Wind,
  LabourShort: Users,
  Other: HelpCircle,
};

export default function MajorDetentionsReport() {
  const detentions = getMajorDetentions();

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold gradient-text">Major Detentions</h1>
        <p className="text-muted-foreground">Critical alerts and system-wide detention tracking</p>
      </motion.div>

      {/* Alert Banner */}
      <motion.div
        initial={{ opacity: 0, scale: 0.95 }}
        animate={{ opacity: 1, scale: 1 }}
        transition={{ delay: 0.1 }}
      >
        <GlassCard className="p-6 border-destructive/50 pulse-alert">
          <div className="flex items-center gap-4">
            <AlertTriangle className="h-8 w-8 text-destructive flex-shrink-0" />
            <div>
              <h2 className="text-xl font-bold text-destructive">Active Alerts</h2>
              <p className="text-muted-foreground">
                {detentions.filter(d => d.today > 0).length} major detention types affecting production today
              </p>
            </div>
          </div>
        </GlassCard>
      </motion.div>

      {/* Detention Cards Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
        {detentions.map((detention, idx) => {
          const Icon = iconMap[detention.type as keyof typeof iconMap] || HelpCircle;
          const isPowerFailure = detention.type === 'PowerFailure';
          const isCritical = detention.today > 30;

          return (
            <motion.div
              key={detention.type}
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.2 + idx * 0.1 }}
            >
              <GlassCard
                className={cn(
                  'p-6',
                  isPowerFailure && 'border-destructive/50',
                  isCritical && !isPowerFailure && 'border-warning/50'
                )}
              >
                <div className="flex items-start justify-between mb-4">
                  <div className="flex items-center gap-3">
                    <div className={cn(
                      'p-3 rounded-xl',
                      isPowerFailure ? 'bg-destructive/10' : 'bg-primary/10'
                    )}>
                      <Icon className={cn(
                        'h-6 w-6',
                        isPowerFailure ? 'text-destructive' : 'text-primary'
                      )} />
                    </div>
                    <div>
                      <h3 className="text-lg font-semibold text-foreground">
                        {detention.type.replace(/([A-Z])/g, ' $1').trim()}
                      </h3>
                      <p className="text-sm text-muted-foreground">
                        {detention.affectedLooms} looms affected
                      </p>
                    </div>
                  </div>
                  {isCritical && (
                    <span className="px-2 py-1 text-xs font-medium bg-destructive/10 text-destructive rounded-full">
                      Critical
                    </span>
                  )}
                </div>

                <div className="grid grid-cols-3 gap-4">
                  <div className="text-center p-3 rounded-lg bg-accent/50">
                    <p className="text-xs text-muted-foreground mb-1">Today</p>
                    <p className={cn(
                      'text-xl font-bold',
                      isCritical ? 'text-destructive' : 'text-foreground'
                    )}>
                      {detention.today}
                      <span className="text-sm font-normal ml-1">min</span>
                    </p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-accent/50">
                    <p className="text-xs text-muted-foreground mb-1">Up-to-Date</p>
                    <p className="text-xl font-bold text-foreground">
                      {detention.upToDate}
                      <span className="text-sm font-normal ml-1">min</span>
                    </p>
                  </div>
                  <div className="text-center p-3 rounded-lg bg-accent/50">
                    <p className="text-xs text-muted-foreground mb-1">Affected</p>
                    <p className="text-xl font-bold text-foreground">
                      {detention.affectedLooms}
                      <span className="text-sm font-normal ml-1">looms</span>
                    </p>
                  </div>
                </div>

                {/* Progress bar showing today's share */}
                <div className="mt-4">
                  <div className="flex justify-between text-xs text-muted-foreground mb-1">
                    <span>Today's Share</span>
                    <span>{Math.round((detention.today / detention.upToDate) * 100)}%</span>
                  </div>
                  <div className="h-2 bg-accent rounded-full overflow-hidden">
                    <motion.div
                      initial={{ width: 0 }}
                      animate={{ width: `${(detention.today / detention.upToDate) * 100}%` }}
                      transition={{ duration: 0.8, delay: 0.5 + idx * 0.1 }}
                      className={cn(
                        'h-full rounded-full',
                        isPowerFailure ? 'bg-destructive' : 'bg-primary'
                      )}
                    />
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          );
        })}
      </div>

      {/* Summary Table */}
      <motion.div
        initial={{ opacity: 0, y: 20 }}
        animate={{ opacity: 1, y: 0 }}
        transition={{ delay: 0.6 }}
      >
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">Summary Table</h3>
          <div className="overflow-x-auto">
            <table className="w-full">
              <thead>
                <tr className="border-b border-border">
                  <th className="px-4 py-3 text-left text-sm font-semibold text-foreground">Type</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-foreground">Today (min)</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-foreground">Up-to-Date (min)</th>
                  <th className="px-4 py-3 text-right text-sm font-semibold text-foreground">Looms Affected</th>
                  <th className="px-4 py-3 text-center text-sm font-semibold text-foreground">Status</th>
                </tr>
              </thead>
              <tbody>
                {detentions.map((d) => (
                  <tr key={d.type} className="border-b border-border/50 hover:bg-accent/50">
                    <td className="px-4 py-3 font-medium">{d.type.replace(/([A-Z])/g, ' $1').trim()}</td>
                    <td className="px-4 py-3 text-right">{d.today}</td>
                    <td className="px-4 py-3 text-right">{d.upToDate}</td>
                    <td className="px-4 py-3 text-right">{d.affectedLooms}</td>
                    <td className="px-4 py-3 text-center">
                      <span className={cn(
                        'px-2 py-1 text-xs font-medium rounded-full',
                        d.today > 30 ? 'bg-destructive/10 text-destructive' :
                        d.today > 0 ? 'bg-warning/10 text-warning' :
                        'bg-success/10 text-success'
                      )}>
                        {d.today > 30 ? 'Critical' : d.today > 0 ? 'Active' : 'Clear'}
                      </span>
                    </td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-accent/50 font-semibold">
                  <td className="px-4 py-3">Total</td>
                  <td className="px-4 py-3 text-right text-primary">
                    {detentions.reduce((sum, d) => sum + d.today, 0)} min
                  </td>
                  <td className="px-4 py-3 text-right">
                    {detentions.reduce((sum, d) => sum + d.upToDate, 0)} min
                  </td>
                  <td className="px-4 py-3 text-right">—</td>
                  <td className="px-4 py-3 text-center">—</td>
                </tr>
              </tfoot>
            </table>
          </div>
        </GlassCard>
      </motion.div>
    </div>
  );
}
