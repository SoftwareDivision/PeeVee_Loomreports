import { motion } from 'framer-motion';
import { LucideIcon, TrendingUp, TrendingDown, Minus, AlertTriangle } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { cn } from '@/lib/utils';
import { Skeleton } from '@/components/ui/skeleton';
import { Tooltip, TooltipContent, TooltipProvider, TooltipTrigger } from '@/components/ui/tooltip';

interface StatCardProps {
  title: string;
  value?: string | number;
  subtitle?: string;
  icon: LucideIcon;
  trend?: {
    value: number;
    direction: 'up' | 'down' | 'stable';
  };
  variant?: 'default' | 'primary' | 'success' | 'warning' | 'destructive';
  delay?: number;
  isLoading?: boolean;
  isError?: boolean;
  warningTooltip?: string;
}

export function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  trend,
  variant = 'default',
  delay = 0,
  isLoading = false,
  isError = false,
  warningTooltip,
}: StatCardProps) {
  const TrendIcon = trend?.direction === 'up' 
    ? TrendingUp 
    : trend?.direction === 'down' 
    ? TrendingDown 
    : Minus;

  const trendColor = trend?.direction === 'up' 
    ? 'text-success' 
    : trend?.direction === 'down' 
    ? 'text-destructive' 
    : 'text-muted-foreground';

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4, delay }}
    >
      <GlassCard hover variant="stat" className="h-full">
        <div className="flex items-start justify-between">
          <div className="flex-1">
            <div className="flex items-center gap-1 mb-1">
              <p className="text-sm font-medium text-muted-foreground">{title}</p>
              {warningTooltip && (
                <TooltipProvider>
                  <Tooltip>
                    <TooltipTrigger asChild>
                      <AlertTriangle className="w-4 h-4 text-warning cursor-help" />
                    </TooltipTrigger>
                    <TooltipContent>
                      <p>{warningTooltip}</p>
                    </TooltipContent>
                  </Tooltip>
                </TooltipProvider>
              )}
            </div>
            {isLoading ? (
              <Skeleton className="h-9 w-24 mb-1" />
            ) : isError ? (
              <p className="text-sm text-destructive font-medium mt-2">Failed to load data</p>
            ) : (
              <p className={cn(
                'text-3xl font-bold tracking-tight',
                variant === 'primary' && 'gradient-text',
                variant === 'success' && 'text-success',
                variant === 'warning' && 'text-warning',
                variant === 'destructive' && 'text-destructive',
                variant === 'default' && 'text-foreground'
              )}>
                {value}
              </p>
            )}
            {!isLoading && !isError && subtitle && (
              <p className="text-sm text-muted-foreground mt-1">{subtitle}</p>
            )}
            {!isLoading && !isError && trend && (
              <div className={cn('flex items-center gap-1 mt-2', trendColor)}>
                <TrendIcon className="h-4 w-4" />
                <span className="text-sm font-medium">
                  {trend.value > 0 ? '+' : ''}{trend.value.toFixed(1)}%
                </span>
                <span className="text-xs text-muted-foreground">vs yesterday</span>
              </div>
            )}
          </div>
          <div className={cn(
            'p-3 rounded-xl',
            variant === 'primary' && 'bg-primary/10',
            variant === 'success' && 'bg-success/10',
            variant === 'warning' && 'bg-warning/10',
            variant === 'default' && 'bg-accent'
          )}>
            <Icon className={cn(
              'h-6 w-6',
              variant === 'primary' && 'text-primary',
              variant === 'success' && 'text-success',
              variant === 'warning' && 'text-warning',
              variant === 'default' && 'text-foreground'
            )} />
          </div>
        </div>
      </GlassCard>
    </motion.div>
  );
}
