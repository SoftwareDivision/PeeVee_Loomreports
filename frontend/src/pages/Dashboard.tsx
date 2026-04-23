import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Leaf,
  Activity,
  TrendingUp,
  AlertTriangle,
  Factory,
  Clock,
  Settings
} from 'lucide-react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { toast } from 'sonner';
import { ReportFilterBar, type FilterMode } from '@/components/reports/ReportFilterBar';
import { DateRange } from 'react-day-picker';

import { GlassCard } from '@/components/ui/glass-card';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  ResponsiveContainer,
  Legend
} from 'recharts';

import { api } from '@/lib/api';
import { ShiftCard, type ShiftPerformance } from '@/components/dashboard/ShiftCard';

// --- Types (match DTOs) ---

interface TrendData {
  date: string;
  production: number;
  efficiency: number;
}

interface MajorDetention {
  type: string;
  today: number;
  upToDate: number;
  affectedLooms: number;
}

interface DashboardStats {
  todayProduction?: number;
  todayEfficiency?: number;
  activeLooms?: number;
  totalDetention?: number;
  shiftPerformance?: ShiftPerformance[];
  productionTrend?: TrendData[];
  majorDetentions?: MajorDetention[];
}

function StatCard({
  title,
  value,
  subtitle,
  icon: Icon,
  color,
  delay
}: {
  title: string;
  value: string;
  subtitle?: string;
  icon: any;
  color: string;
  delay: number;
}) {
  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.5, delay }}
    >
      <GlassCard className="p-6 relative overflow-hidden group hover:shadow-lg transition-all duration-300">
        <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity ${color}`}>
          <Icon className="w-24 h-24 transform rotate-12" />
        </div>
        <div className="relative z-10">
          <div className="flex justify-between items-start mb-4">
            <div className={`p-3 rounded-xl bg-background/50 backdrop-blur-sm ${color}`}>
              <Icon className="w-6 h-6" />
            </div>
          </div>
          <div className="text-xs font-medium text-primary/70 uppercase tracking-wider mb-1">{title}</div>
          <div className="text-2xl font-bold">{value}</div>
          <div className="text-xs text-muted-foreground mt-1">
            {subtitle}
          </div>
        </div>
      </GlassCard>
    </motion.div>
  );
}

export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(new Date());
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date()),
  });
  const [shift, setShift] = useState<string>('All');

  const fetchStats = async () => {
    try {
      setLoading(true);
      let url = `/api/Reports/dashboard?`;
      if (filterMode === 'current') {
        url += `date=${format(date, 'yyyy-MM-dd')}`;
      } else if (filterMode === 'month') {
        url += `startDate=${format(startOfMonth(date), 'yyyy-MM-dd')}&endDate=${format(endOfMonth(date), 'yyyy-MM-dd')}`;
      } else if (filterMode === 'custom' && dateRange?.from) {
        url += `startDate=${format(dateRange.from, 'yyyy-MM-dd')}&endDate=${format(dateRange.to || dateRange.from, 'yyyy-MM-dd')}`;
      }
      
      if (shift && shift !== 'All') {
        url += `&shift=${shift}`;
      }

      const response = await api.get(url);
      if (response.ok) {
        const data = await response.json();
        setStats(data);
      }
    } catch (error) {
      console.error('Error fetching dashboard stats:', error);
      toast.error('Failed to load dashboard statistics');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchStats();
  }, [date, filterMode, dateRange, shift]);

  const getPeriodLabel = () => {
    if (filterMode === 'current') return format(date, 'MMM d, yyyy');
    if (filterMode === 'month') return format(date, 'MMMM yyyy');
    if (filterMode === 'custom' && dateRange?.from) {
      if (dateRange.to) return `${format(dateRange.from, 'MMM d')} - ${format(dateRange.to, 'MMM d, yyyy')}`;
      return format(dateRange.from, 'MMM d, yyyy');
    }
    return '';
  };

  if (loading && !stats) {
    return (
      <div className="min-h-[400px] flex items-center justify-center">
        <motion.div
          animate={{ rotate: 360 }}
          transition={{ duration: 1, repeat: Infinity, ease: "linear" }}
        >
          <Settings className="w-8 h-8 text-primary" />
        </motion.div>
      </div>
    );
  }

  if (!stats) return <div className="text-center p-10">No data available</div>;

  return (
    <div className="space-y-4 sm:space-y-6 lg:space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row md:items-center justify-between gap-4 mb-8">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-clip-text text-transparent bg-gradient-to-r from-primary to-primary/60">
            Operations Overview
          </h1>
          <p className="text-muted-foreground mt-1">
            Real-time production and efficiency tracking • {getPeriodLabel()}
          </p>
        </div>

        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          shift={shift}
          onShiftChange={setShift}
          showShift={true}
          onRefresh={fetchStats}
          loading={loading}
        />
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4 lg:gap-6">
        <StatCard
          title="Period Output"
          value={`${(stats.todayProduction ?? 0).toLocaleString()} m`}
          subtitle={`Total production for ${getPeriodLabel()}`}
          icon={Factory}
          color="text-emerald-500"
          delay={0.1}
        />
        <StatCard
          title="Avg. Efficiency"
          value={`${(stats.todayEfficiency ?? 0).toFixed(2)}%`}
          subtitle={`Across all ${stats.activeLooms} active looms`}
          icon={Activity}
          color="text-blue-500"
          delay={0.2}
        />
        <StatCard
          title="Active Looms"
          value={`${stats.activeLooms ?? 0}`}
          subtitle="Looms with production entries"
          icon={TrendingUp}
          color="text-indigo-500"
          delay={0.3}
        />
        <StatCard
          title="Total Detention"
          value={`${(stats.totalDetention ?? 0).toFixed(1)} hrs`}
          subtitle="Cumulative stoppage time"
          icon={Clock}
          color="text-amber-500"
          delay={0.4}
        />
      </div>

      {/* Shift Cards */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        {(stats.shiftPerformance || []).map((shiftData, idx) => (
          <ShiftCard
            key={shiftData.shift}
            data={shiftData}
            delay={idx * 0.1}
          />
        ))}
      </div>

      {/* Production Trend Chart */}
      <GlassCard className="p-3 sm:p-4 lg:p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-foreground">Production & Efficiency Trend</h3>
          <div className="text-xs text-muted-foreground flex gap-4">
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-primary" /> Production</span>
            <span className="flex items-center gap-1"><span className="w-2 h-2 rounded-full bg-amber-500" /> Efficiency</span>
          </div>
        </div>
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.productionTrend || []} margin={{ top: 10, right: 10, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} />
              <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v/1000).toFixed(0)}k`} />
              <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} domain={[0, 100]} />
              <Tooltip
                cursor={{ fill: 'hsl(var(--muted)/0.1)' }}
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12, boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)' }}
              />
              <Bar yAxisId="left" dataKey="production" fill="hsl(var(--primary))" radius={[6, 6, 0, 0]} barSize={24} name="Production (m)" />
              <Bar yAxisId="right" dataKey="efficiency" fill="hsl(36, 100%, 50%)" radius={[6, 6, 0, 0]} barSize={24} name="Efficiency (%)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      {/* Major Detentions */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">Major Detentions (Top Categorized)</h3>
          <div className="space-y-3">
            {(stats.majorDetentions || []).length > 0 ? (
              stats.majorDetentions!.map((item, i) => (
                <div key={i} className="flex justify-between items-center p-4 rounded-xl bg-muted/30 border border-border/50 hover:border-primary/20 transition-colors">
                  <div className="flex items-center gap-4">
                    <div className="p-2 rounded-lg bg-destructive/10 text-destructive">
                      <AlertTriangle className="w-5 h-5" />
                    </div>
                    <div>
                      <span className="font-semibold block">{item.type}</span>
                      <span className="text-xs text-muted-foreground">{item.affectedLooms} looms affected</span>
                    </div>
                  </div>
                  <div className="text-right">
                    <span className="block font-bold text-lg text-destructive">{Math.round(item.today)} <span className="text-xs font-normal">min</span></span>
                    <span className="text-xs text-muted-foreground">Range Total</span>
                  </div>
                </div>
              ))
            ) : (
              <div className="text-center py-8 text-muted-foreground">No major detentions reported for this period.</div>
            )}
          </div>
        </GlassCard>
        
        {/* Placeholder for future detailed detention analysis or machine status */}
        <GlassCard className="p-6 bg-gradient-to-br from-primary/5 to-transparent border-primary/10">
          <div className="h-full flex flex-col items-center justify-center text-center p-4">
             <div className="p-4 rounded-full bg-primary/10 text-primary mb-4">
                <TrendingUp className="w-10 h-10" />
             </div>
             <h3 className="text-xl font-bold mb-2">Performance Insights</h3>
             <p className="text-muted-foreground max-w-xs mx-auto">
                Select different filters to see how production and efficiency fluctuate across shifts and months.
             </p>
          </div>
        </GlassCard>
      </div>
    </div>
  );
}
