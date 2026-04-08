import { motion } from 'framer-motion';
import { TrendingUp, Minus } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Progress } from '@/components/ui/progress';

export interface ShiftPerformance {
  shift: string;
  todayProduction: number;
  todayEfficiency: number;
  mtdProduction: number;
  mtdEfficiency: number;
  trend: 'up' | 'down' | 'stable';
}

export function ShiftCard({ data, delay }: { data: ShiftPerformance; delay: number }) {
  const getTrendIcon = (trend: string) => {
    switch (trend) {
      case 'up': return <TrendingUp className="w-4 h-4 text-emerald-500" />;
      case 'down': return <TrendingUp className="w-4 h-4 text-rose-500 transform rotate-180" />;
      default: return <Minus className="w-4 h-4 text-muted-foreground" />;
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, x: 20 }}
      animate={{ opacity: 1, x: 0 }}
      transition={{ duration: 0.5, delay }}
    >
      <GlassCard className="p-6">
        <div className="flex justify-between items-center mb-4">
          <div className="flex items-center gap-3">
            <div className="w-10 h-10 rounded-full bg-primary/10 flex items-center justify-center font-bold text-primary">
              {data.shift}
            </div>
            <div>
              <h4 className="font-semibold">Shift {data.shift}</h4>
              <span className="text-xs text-muted-foreground">Current Status</span>
            </div>
          </div>
          {getTrendIcon(data.trend)}
        </div>

        <div className="space-y-4">
          <div>
            <div className="flex justify-between text-sm mb-1">
              <span className="text-muted-foreground">Efficiency</span>
              <span className="font-bold">{data.todayEfficiency.toFixed(2)}%</span>
            </div>
            <Progress value={data.todayEfficiency} className="h-2" />
          </div>

          <div className="grid grid-cols-2 gap-4 pt-2">
            <div>
              <span className="text-xs text-muted-foreground block">Production</span>
              <span className="font-semibold">{data.todayProduction.toLocaleString()} m</span>
            </div>
            <div>
              <span className="text-xs text-muted-foreground block">MTD Eff.</span>
              <span className="font-semibold text-primary">{data.mtdEfficiency.toFixed(2)}%</span>
            </div>
          </div>
        </div>
      </GlassCard>
    </motion.div>
  );
}
