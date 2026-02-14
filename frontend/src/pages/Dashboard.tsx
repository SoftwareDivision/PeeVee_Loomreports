import { useState, useEffect } from 'react';
import { motion, AnimatePresence } from 'framer-motion';
import {
  Leaf,
  Activity,
  TrendingUp,
  AlertTriangle,
  Factory,
  Clock,
  Settings,
  MoreVertical,
  Calendar,
  Filter
} from 'lucide-react';
import { format } from 'date-fns';
import { toast } from 'sonner';

import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { Progress } from '@/components/ui/progress';
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu";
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
            {/* <DropdownMenu>
              <DropdownMenuTrigger asChild>
                <Button variant="ghost" size="icon" className="h-8 w-8">
                  <MoreVertical className="h-4 w-4" />
                </Button>
              </DropdownMenuTrigger>
              <DropdownMenuContent align="end">
                <DropdownMenuItem>View Details</DropdownMenuItem>
                <DropdownMenuItem>Download PDF</DropdownMenuItem>
              </DropdownMenuContent>
            </DropdownMenu> */}
          </div>
          <h3 className="text-sm font-medium text-muted-foreground mb-1">{title}</h3>
          <div className="text-2xl font-bold tracking-tight mb-1 from-foreground to-foreground/70 bg-clip-text text-transparent bg-gradient-to-br">
            {value}
          </div>
          {subtitle && (
            <p className="text-xs text-muted-foreground flex items-center gap-1">
              {subtitle}
            </p>
          )}
        </div>
      </GlassCard>
    </motion.div>
  );
}



export default function Dashboard() {
  const [stats, setStats] = useState<DashboardStats | null>(null);
  const [loading, setLoading] = useState(true);

  useEffect(() => {
    const fetchStats = async () => {
      try {
        const res = await api.get('/api/Reports/dashboard');
        if (res.ok) {
          const data = await res.json();
          setStats(data);
        }
      } catch (error) {
        console.error("Failed to fetch dashboard stats", error);
        toast.error("Failed to load dashboard statistics");
      } finally {
        setLoading(false);
      }
    };

    fetchStats();
  }, []);

  if (loading) {
    return (
      <div className="min-h-screen flex items-center justify-center">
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
    <div className="space-y-8">
      {/* Header */}
      <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
        <div>
          <h1 className="text-3xl font-bold tracking-tight bg-gradient-to-r from-foreground to-foreground/60 bg-clip-text text-transparent">
            Dashboard
          </h1>
          <p className="text-muted-foreground mt-1">
            Real-time production monitoring • {format(new Date(), 'EEEE, d MMMM yyyy')}
          </p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm">
            <Filter className="w-4 h-4 mr-2" />
            Filter
          </Button>
          <Button size="sm">
            <Calendar className="w-4 h-4 mr-2" />
            Report
          </Button>
        </div>
      </div>

      {/* KPI Grid */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-6">
        <StatCard
          title="Today's Production"
          value={`${(stats.todayProduction ?? 0).toLocaleString()} m`}
          subtitle="Total output for current date"
          icon={Factory}
          color="text-emerald-500"
          delay={0.1}
        />
        <StatCard
          title="Average Efficiency"
          value={`${(stats.todayEfficiency ?? 0).toFixed(1)}%`}
          subtitle="Across all active looms"
          icon={Activity}
          color="text-blue-500"
          delay={0.2}
        />
        <StatCard
          title="Active Looms"
          value={`${stats.activeLooms ?? 0}`}
          subtitle="Running / Total Looms"
          icon={Leaf}
          color="text-indigo-500"
          delay={0.3}
        />
        <StatCard
          title="Total Detention"
          value={`${Math.round(stats.totalDetention ?? 0)} hrs`}
          subtitle="Cumulative stoppage time"
          icon={Clock}
          color="text-amber-500"
          delay={0.4}
        />
      </div>

      {/* Shift Cards */}
      <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
        {(stats.shiftPerformance || []).map((shift, idx) => (
          <ShiftCard
            key={shift.shift}
            data={shift}
            delay={idx * 0.1}
          />
        ))}
      </div>

      {/* Production Trend Chart */}
      <GlassCard className="p-6">
        <h3 className="text-lg font-semibold text-foreground mb-4">Production Trend (7 Days)</h3>
        <div className="h-[300px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={stats.productionTrend || []} margin={{ top: 10, right: 30, left: 0, bottom: 0 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="date" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
              />
              <Legend />
              <Bar yAxisId="left" dataKey="production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Production (m)" />
              <Bar yAxisId="right" dataKey="efficiency" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="Efficiency (%)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      </GlassCard>

      {/* Major Detentions - Quick Summary */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold text-foreground mb-4">Major Detentions (Today - Top 10)</h3>
          <div className="space-y-4">
            {(stats.majorDetentions || []).map((item, i) => (
              <div key={i} className="flex justify-between items-center p-3 rounded-lg bg-card/50">
                <div>
                  <span className="font-medium block">{item.type}</span>
                  <span className="text-xs text-muted-foreground">{item.affectedLooms} looms affected</span>
                </div>
                <div className="text-right">
                  <span className="block font-bold text-destructive">{item.today} min</span>
                  <span className="text-xs text-muted-foreground">Today</span>
                </div>
              </div>
            ))}
          </div>
        </GlassCard>
      </div>

    </div>
  );
}
