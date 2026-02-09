import { LucideIcon } from 'lucide-react';
import { GlassCard } from './glass-card';
import { cn } from '@/lib/utils';

interface StatCardProps {
    title: string;
    value: string | number;
    subtitle?: string;
    icon?: LucideIcon;
    trend?: {
        value: number;
        isPositive: boolean;
    };
    className?: string;
}

export function StatCard({ title, value, subtitle, icon: Icon, trend, className }: StatCardProps) {
    return (
        <div className={cn('p-4 rounded-lg bg-primary/5 border border-primary/10', className)}>
            <div className="flex items-start justify-between">
                <div className="flex-1">
                    <div className="text-xs text-muted-foreground mb-1">{title}</div>
                    <div className="text-2xl font-bold text-primary">{value}</div>
                    {subtitle && <div className="text-xs text-muted-foreground mt-1">{subtitle}</div>}
                    {trend && (
                        <div className={cn(
                            'text-xs mt-1 flex items-center gap-1',
                            trend.isPositive ? 'text-green-600' : 'text-red-600'
                        )}>
                            <span>{trend.isPositive ? '↑' : '↓'}</span>
                            <span>{Math.abs(trend.value)}%</span>
                        </div>
                    )}
                </div>
                {Icon && (
                    <div className="p-2 rounded-lg bg-primary/10">
                        <Icon className="h-5 w-5 text-primary" />
                    </div>
                )}
            </div>
        </div>
    );
}

interface StatsGridProps {
    children: React.ReactNode;
    columns?: 1 | 2 | 3 | 4;
    className?: string;
}

export function StatsGrid({ children, columns = 2, className }: StatsGridProps) {
    const gridCols = {
        1: 'grid-cols-1',
        2: 'grid-cols-1 sm:grid-cols-2',
        3: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-3',
        4: 'grid-cols-1 sm:grid-cols-2 lg:grid-cols-4',
    };

    return (
        <div className={cn('grid gap-4', gridCols[columns], className)}>
            {children}
        </div>
    );
}
