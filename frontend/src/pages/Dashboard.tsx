import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import {
  Leaf,
  Activity,
  TrendingUp,
  AlertTriangle,
  Factory,
  Clock,
  Settings,
  Gauge,
  Hash,
  Layers,
  Ruler,
  Scale,
  Calculator,
  ChevronDown,
  ChevronUp,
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
} from 'recharts';

import { api } from '@/lib/api';
import { ShiftCard, type ShiftPerformance } from '@/components/dashboard/ShiftCard';
import { getGLMData, getGSMData, getAVGCountData } from '@/services/reportService';

// --- Types ---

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

interface DateWiseSummary {
  date: string;
  production: number;
  efficiency: number;
  activeLooms: number;
}

interface MonthWiseSummary {
  month: string;
  production: number;
  efficiency: number;
  activeLooms: number;
}

interface DashboardStats {
  todayProduction?: number;
  todayEfficiency?: number;
  activeLooms?: number;
  totalDetention?: number;
  avgEPI?: number;
  avgPPI?: number;
  avgRPM?: number;
  noOfSorts?: number;
  noOfWefts?: number;
  avgReedSpace?: number;
  shiftPerformance?: ShiftPerformance[];
  productionTrend?: TrendData[];
  majorDetentions?: MajorDetention[];
  dateWiseSummary?: DateWiseSummary[];
  monthWiseSummary?: MonthWiseSummary[];
}

// --- StatCard Component ---
function StatCard({
  title, value, subtitle, icon: Icon, color, delay,
}: {
  title: string; value: string; subtitle?: string; icon: any; color: string; delay: number;
}) {
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay }}>
      <GlassCard className="p-5 relative overflow-hidden group hover:shadow-lg transition-all duration-300">
        <div className={`absolute top-0 right-0 p-4 opacity-10 group-hover:opacity-20 transition-opacity ${color}`}>
          <Icon className="w-20 h-20 transform rotate-12" />
        </div>
        <div className="relative z-10">
          <div className="flex justify-between items-start mb-3">
            <div className={`p-2.5 rounded-xl bg-background/50 backdrop-blur-sm ${color}`}>
              <Icon className="w-5 h-5" />
            </div>
          </div>
          <div className="text-xs font-medium text-primary/70 uppercase tracking-wider mb-1">{title}</div>
          <div className="text-xl font-bold">{value}</div>
          {subtitle && <div className="text-xs text-muted-foreground mt-1">{subtitle}</div>}
        </div>
      </GlassCard>
    </motion.div>
  );
}

// --- Collapsible Summary Table ---
function SummaryTable({
  title, columns, rows, delay,
}: {
  title: string;
  columns: { key: string; label: string; align?: 'left' | 'right' }[];
  rows: Record<string, any>[];
  delay: number;
}) {
  const [open, setOpen] = useState(true);
  return (
    <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ duration: 0.5, delay }}>
      <GlassCard className="overflow-hidden">
        <button
          onClick={() => setOpen(o => !o)}
          className="w-full flex items-center justify-between px-5 py-4 hover:bg-muted/10 transition-colors"
        >
          <h3 className="text-sm font-semibold text-foreground uppercase tracking-wide">{title}</h3>
          {open ? <ChevronUp className="w-4 h-4 text-muted-foreground" /> : <ChevronDown className="w-4 h-4 text-muted-foreground" />}
        </button>
        {open && (
          <div className="overflow-x-auto">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/30 border-t border-b border-border">
                  {columns.map(col => (
                    <th
                      key={col.key}
                      className={`px-4 py-2.5 text-xs font-semibold uppercase tracking-wider text-muted-foreground ${col.align === 'right' ? 'text-right' : 'text-left'}`}
                    >
                      {col.label}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {rows.length === 0 ? (
                  <tr>
                    <td colSpan={columns.length} className="text-center py-8 text-muted-foreground text-xs">
                      No data for selected period.
                    </td>
                  </tr>
                ) : (
                  rows.map((row, i) => (
                    <tr key={i} className="border-b border-border/40 hover:bg-muted/10 transition-colors">
                      {columns.map(col => (
                        <td
                          key={col.key}
                          className={`px-4 py-2.5 ${col.align === 'right' ? 'text-right font-medium' : ''}`}
                        >
                          {row[col.key]}
                        </td>
                      ))}
                    </tr>
                  ))
                )}
              </tbody>
            </table>
          </div>
        )}
      </GlassCard>
    </motion.div>
  );
}

// --- Main Dashboard ---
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

  // GLM / GSM / Count from external API
  const [avgGLM, setAvgGLM] = useState<number>(0);
  const [avgGSM, setAvgGSM] = useState<number>(0);
  const [avgCount, setAvgCount] = useState<number>(0);
  const [externalLoading, setExternalLoading] = useState(false);

  const getDateParams = () => {
    if (filterMode === 'current') {
      return { from: format(date, 'yyyy-MM-dd'), to: format(date, 'yyyy-MM-dd') };
    } else if (filterMode === 'month') {
      return { from: format(startOfMonth(date), 'yyyy-MM-dd'), to: format(endOfMonth(date), 'yyyy-MM-dd') };
    } else if (filterMode === 'custom' && dateRange?.from) {
      return { from: format(dateRange.from, 'yyyy-MM-dd'), to: format(dateRange.to || dateRange.from, 'yyyy-MM-dd') };
    }
    return { from: format(date, 'yyyy-MM-dd'), to: format(date, 'yyyy-MM-dd') };
  };

  const fetchStats = async () => {
    try {
      setLoading(true);
      const { from, to } = getDateParams();
      let url = `/api/Reports/dashboard?`;
      if (filterMode === 'current') {
        url += `date=${from}`;
      } else {
        url += `startDate=${from}&endDate=${to}`;
      }
      if (shift && shift !== 'All') url += `&shift=${shift}`;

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

  const fetchExternalMetrics = async () => {
    try {
      setExternalLoading(true);
      const { from, to } = getDateParams();
      const [glm, gsm, count] = await Promise.all([
        getGLMData(from, to),
        getGSMData(from, to),
        getAVGCountData(from, to),
      ]);
      setAvgGLM(glm?.series?.[2] ?? 0);
      setAvgGSM(gsm?.series?.[2] ?? 0);
      setAvgCount(count?.series?.[2] ?? 0);
    } catch {
      // External API may not be available — silently use 0
      setAvgGLM(0); setAvgGSM(0); setAvgCount(0);
    } finally {
      setExternalLoading(false);
    }
  };

  const handleRefresh = () => { fetchStats(); fetchExternalMetrics(); };

  useEffect(() => {
    fetchStats();
    fetchExternalMetrics();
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
        <motion.div animate={{ rotate: 360 }} transition={{ duration: 1, repeat: Infinity, ease: 'linear' }}>
          <Settings className="w-8 h-8 text-primary" />
        </motion.div>
      </div>
    );
  }

  if (!stats) return <div className="text-center p-10">No data available</div>;

  // Prepare summary table rows
  const shiftSummaryRows = (stats.shiftPerformance || []).map(s => ({
    shift: `Shift ${s.shift}`,
    production: `${(s.todayProduction ?? 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} m`,
    efficiency: `${(s.todayEfficiency ?? 0).toFixed(2)}%`,
    mtdProduction: `${(s.mtdProduction ?? 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} m`,
    mtdEfficiency: `${(s.mtdEfficiency ?? 0).toFixed(2)}%`,
    trend: s.trend === 'up' ? '↗ Up' : s.trend === 'down' ? '↘ Down' : '→ Stable',
  }));

  const dateSummaryRows = (stats.dateWiseSummary || []).map(d => ({
    date: d.date,
    production: `${(d.production ?? 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} m`,
    efficiency: `${(d.efficiency ?? 0).toFixed(1)}%`,
    activeLooms: d.activeLooms,
  }));

  const monthSummaryRows = (stats.monthWiseSummary || []).map(m => ({
    month: m.month,
    production: `${(m.production ?? 0).toLocaleString(undefined, { maximumFractionDigits: 1 })} m`,
    efficiency: `${(m.efficiency ?? 0).toFixed(1)}%`,
    activeLooms: m.activeLooms,
  }));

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
          onRefresh={handleRefresh}
          loading={loading}
        />
      </div>

      {/* ── Row 1: Existing KPI Cards ── */}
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

      {/* ── Row 2: New KPI Cards — GLM / GSM / Count / EPI / PPI ── */}
      <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 sm:gap-4">
        <StatCard
          title="Avg GLM"
          value={externalLoading ? '…' : avgGLM.toFixed(2)}
          subtitle="Grams per Linear Meter"
          icon={Leaf}
          color="text-teal-500"
          delay={0.5}
        />
        <StatCard
          title="Avg GSM"
          value={externalLoading ? '…' : avgGSM.toFixed(2)}
          subtitle="Grams per Sq. Meter"
          icon={Scale}
          color="text-green-500"
          delay={0.55}
        />
        <StatCard
          title="Avg Count"
          value={externalLoading ? '…' : avgCount.toFixed(2)}
          subtitle="Average yarn count"
          icon={Calculator}
          color="text-lime-500"
          delay={0.6}
        />
        <StatCard
          title="Avg EPI"
          value={`${(stats.avgEPI ?? 0).toFixed(1)}`}
          subtitle="Ends per inch"
          icon={Ruler}
          color="text-cyan-500"
          delay={0.65}
        />
        <StatCard
          title="Avg PPI"
          value={`${(stats.avgPPI ?? 0).toFixed(1)}`}
          subtitle="Picks per inch"
          icon={Layers}
          color="text-violet-500"
          delay={0.7}
        />
      </div>

      {/* ── Row 3: New KPI Cards — RPM / Sorts / Wefts / Reed Space ── */}
      <div className="grid grid-cols-2 sm:grid-cols-2 lg:grid-cols-4 gap-3 sm:gap-4">
        <StatCard
          title="Avg RPM"
          value={`${(stats.avgRPM ?? 0).toFixed(1)}`}
          subtitle="Revolutions per minute"
          icon={Gauge}
          color="text-rose-500"
          delay={0.75}
        />
        <StatCard
          title="No. of Sorts"
          value={`${stats.noOfSorts ?? 0}`}
          subtitle="Active sort numbers"
          icon={Hash}
          color="text-orange-500"
          delay={0.8}
        />
        <StatCard
          title="No. of Wefts"
          value={`${stats.noOfWefts ?? 0}`}
          subtitle="Distinct weft counts"
          icon={Layers}
          color="text-pink-500"
          delay={0.85}
        />
        <StatCard
          title="Avg Reed Space"
          value={`${(stats.avgReedSpace ?? 0).toFixed(1)}`}
          subtitle="From sort master"
          icon={Ruler}
          color="text-sky-500"
          delay={0.9}
        />
      </div>

      {/* ── Shift Cards (existing) ── */}
      <div className="grid grid-cols-1 sm:grid-cols-2 md:grid-cols-3 gap-3 sm:gap-4">
        {(stats.shiftPerformance || []).map((shiftData, idx) => (
          <ShiftCard key={shiftData.shift} data={shiftData} delay={idx * 0.1} />
        ))}
      </div>

      {/* ── Production Trend Chart (existing) ── */}
      <GlassCard className="p-3 sm:p-4 lg:p-6">
        <div className="flex items-center justify-between mb-6">
          <h3 className="text-lg font-semibold text-foreground">Production &amp; Efficiency Trend</h3>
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
              <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={11} tickLine={false} axisLine={false} tickFormatter={(v) => `${(v / 1000).toFixed(0)}k`} />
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

      {/* ── Major Detentions (existing) ── */}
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

      {/* ── Shift-wise Summary Table ── */}
      <SummaryTable
        title="Shift-wise Summary"
        delay={1.0}
        columns={[
          { key: 'shift', label: 'Shift' },
          { key: 'production', label: 'Production', align: 'right' },
          { key: 'efficiency', label: 'Efficiency %', align: 'right' },
          { key: 'mtdProduction', label: 'MTD Production', align: 'right' },
          { key: 'mtdEfficiency', label: 'MTD Efficiency %', align: 'right' },
          { key: 'trend', label: 'Trend', align: 'right' },
        ]}
        rows={shiftSummaryRows}
      />

      {/* ── Date-wise & Month-wise Summary Tables ── */}
      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <SummaryTable
          title="Date-wise Summary"
          delay={1.05}
          columns={[
            { key: 'date', label: 'Date' },
            { key: 'production', label: 'Production', align: 'right' },
            { key: 'efficiency', label: 'Efficiency %', align: 'right' },
            { key: 'activeLooms', label: 'Active Looms', align: 'right' },
          ]}
          rows={dateSummaryRows}
        />
        <SummaryTable
          title="Month-wise Summary"
          delay={1.1}
          columns={[
            { key: 'month', label: 'Month' },
            { key: 'production', label: 'Production', align: 'right' },
            { key: 'efficiency', label: 'Efficiency %', align: 'right' },
            { key: 'activeLooms', label: 'Active Looms', align: 'right' },
          ]}
          rows={monthSummaryRows}
        />
      </div>
    </div>
  );
}
