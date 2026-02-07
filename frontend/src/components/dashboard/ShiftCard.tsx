import { motion } from 'framer-motion';
import { TrendingUp, TrendingDown, Minus, Clock } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { cn } from '@/lib/utils';
import type { ShiftEfficiencyReport } from '@/types';
import { formatEfficiency } from '@/utils/rpmCalculator';

interface ShiftCardProps {
  data: ShiftEfficiencyReport;
  delay?: number;
}

const shiftLabels = {
  A: { name: 'Morning Shift', time: '6:00 AM - 2:00 PM' },
  B: { name: 'Afternoon Shift', time: '2:00 PM - 10:00 PM' },
  C: { name: 'Night Shift', time: '10:00 PM - 6:00 AM' },
};

export function ShiftCard({ data, delay = 0 }: ShiftCardProps) {
  const TrendIcon = data.trend === 'up' 
    ? TrendingUp 
    : data.trend === 'down' 
    ? TrendingDown 
    : Minus;

  const trendColor = data.trend === 'up' 
    ? 'text-success' 
    : data.trend === 'down' 
    ? 'text-destructive' 
    : 'text-muted-foreground';

  const shiftInfo = shiftLabels[data.shift];

  return (
    <motion.div
      initial={{ opacity: 0, scale: 0.95 }}
      animate={{ opacity: 1, scale: 1 }}
      transition={{ duration: 0.4, delay }}
    >
      <GlassCard hover className="p-6 h-full">
        <div className="flex items-center justify-between mb-4">
          <div>
            <h3 className="text-xl font-bold gradient-text">Shift {data.shift}</h3>
            <p className="text-sm text-muted-foreground">{shiftInfo.name}</p>
          </div>
          <div className="flex items-center gap-1 text-muted-foreground text-sm">
            <Clock className="h-4 w-4" />
            <span>{shiftInfo.time}</span>
          </div>
        </div>

        <div className="grid grid-cols-2 gap-4 mb-4">
          <div>
            <p className="text-sm text-muted-foreground mb-1">Today Production</p>
            <p className="text-2xl font-bold text-foreground">
              {data.todayProduction.toLocaleString()}
              <span className="text-sm font-normal text-muted-foreground ml-1">m</span>
            </p>
          </div>
          <div>
            <p className="text-sm text-muted-foreground mb-1">Today Efficiency</p>
            <p className="text-2xl font-bold text-foreground">
              {formatEfficiency(data.todayEfficiency)}
            </p>
          </div>
        </div>

        <div className="pt-4 border-t border-border/50">
          <div className="flex items-center justify-between">
            <div>
              <p className="text-xs text-muted-foreground">Month to Date</p>
              <p className="text-lg font-semibold text-foreground">
                {data.mtdProduction.toLocaleString()} m
              </p>
            </div>
            <div className="text-right">
              <p className="text-xs text-muted-foreground">MTD Efficiency</p>
              <div className={cn('flex items-center gap-1 justify-end', trendColor)}>
                <TrendIcon className="h-4 w-4" />
                <span className="text-lg font-semibold">
                  {formatEfficiency(data.mtdEfficiency)}
                </span>
              </div>
            </div>
          </div>
        </div>
      </GlassCard>
    </motion.div>
  );
}
