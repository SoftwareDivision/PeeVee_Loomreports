import { useState, useEffect } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { RefreshCw, Plus, Pencil, Calculator } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { exportToExcel, exportGroupWiseReportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { ComposedChart, Bar, BarChart, LineChart, Line, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList, Area, AreaChart, PieChart, Pie, Cell, RadialBarChart, RadialBar, PolarAngleAxis, Text } from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { LoomGroupForm } from '@/components/reports/forms/LoomGroupForm';
import { LoomGroupTableDialog } from '@/components/reports/forms/LoomGroupTableDialog';
import { MajorDetentionForm } from '@/components/reports/forms/MajorDetentionForm';
import { Settings, BarChart2, TrendingUp } from 'lucide-react';
import { DateRange } from 'react-day-picker';
import { StatCard } from '@/components/ui/stat-card';

// --- Types ---
interface MetricPair {
  today: number;
  upToDate: number;
}

interface ShiftMetrics {
  production: number;
  efficiency: number;
  lossEfficiency: number;
  totalEfficiency: number;
}

interface GroupProductionDto {
  groupId: number;
  groupName: string;
  loomRanges: string;
  shiftA: ShiftMetrics;
  shiftB: ShiftMetrics;
  shiftC: ShiftMetrics;
  totalMeters: MetricPair;
  averageEfficiency: MetricPair;
  avgEPI: MetricPair;
  avgPick: MetricPair;
  avgRPM: MetricPair;
}

interface ShiftSummary {
  shift: string;
  production: MetricPair;
  efficiency: MetricPair;
}

interface PlantAvg {
  avgPick: MetricPair;
  avgEPI: MetricPair;
  avgRPM: MetricPair;
  totalPick: MetricPair;
}

interface DetentionMetric {
  reason: string;
  today: string;
  upToDate: string;
  excludeFromTotal: boolean;
}

interface GroupWiseComparisonDto {
  date: string;
  totalProduction: number;
  avgEfficiency: number;
  avgRPM: number;
  avgPick: number;
  avgEPI: number;
  totalPick: number;
  shiftAProd: number;
  shiftBProd: number;
  shiftCProd: number;
  shiftAEff: number;
  shiftBEff: number;
  shiftCEff: number;
}

interface GroupWiseReportData {
  groups: GroupProductionDto[];
  shiftSummary: ShiftSummary[];
  plantAvg: PlantAvg;
  majorDetentions: DetentionMetric[];
  dailyComparison: GroupWiseComparisonDto[];
  remarks?: string;
  plantUnitToday?: number;
  plantUnitUpToDate?: number;
}

import { ReportProps } from '@/types/reports';

export default function GroupWiseReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<GroupWiseReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(propDate || subDays(new Date(), 1));
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  const [shift, setShift] = useState<string>(propShift || 'All');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isManageOpen, setIsManageOpen] = useState(false);
  const [isDetentionOpen, setIsDetentionOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');
  const [editingGroup, setEditingGroup] = useState<GroupProductionDto | null>(null);
  const [availableGroups, setAvailableGroups] = useState<{ groupId: number; groupName: string }[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);

  // Inline edit state for Remarks
  const [remarksEditing, setRemarksEditing] = useState(false);
  const [remarksDraft, setRemarksDraft] = useState('');

  // Inline edit state for Plant Units
  const [plantEditing, setPlantEditing] = useState(false);
  const [plantTodayDraft, setPlantTodayDraft] = useState<number>(0);
  const [plantUpToDateDraft, setPlantUpToDateDraft] = useState<number>(0);

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange, shift, selectedGroupIds]);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const res = await api.get('/api/LoomGroups');
        if (res.ok) {
          const json = await res.json();
          setAvailableGroups(json);
        }
      } catch (err) {
        console.error('Failed to fetch groups', err);
      }
    };
    fetchGroups();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    try {
      let url = `/api/Reports/group-wise?`;

      if (filterMode === 'current') {
        url += `date=${format(date, 'yyyy-MM-dd')}`;
      } else if (filterMode === 'month') {
        url += `startDate=${format(startOfMonth(date), 'yyyy-MM-dd')}&endDate=${format(endOfMonth(date), 'yyyy-MM-dd')}`;
      } else if (filterMode === 'custom' && dateRange?.from) {
        url += `startDate=${format(dateRange.from, 'yyyy-MM-dd')}&endDate=${format(dateRange.to, 'yyyy-MM-dd')}`;
      }

      if (shift && shift !== 'All') {
        url += `&shift=${shift}`;
      }

      if (selectedGroupIds.length > 0) {
        url += `&groupIds=${selectedGroupIds.join(',')}`;
      }

      const res = await api.get(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        // Sync drafts with fetched data
        setRemarksDraft(json.remarks || '');
        setPlantTodayDraft(json.plantUnitToday || 0);
        setPlantUpToDateDraft(json.plantUnitUpToDate || 0);
      }
    } catch (error) {
      console.error("Failed to fetch report data", error);
      toast.error("Failed to load report data");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (!data?.groups?.length) return;

    const exportData = {
      ...data,
      dateLabel: format(date, 'MMM d, yyyy'),
      isoNumber: data?.isoNumber || ""
    };

    exportGroupWiseReportToExcel(
      exportData,
      `group-wise-report-${format(date, 'yyyy-MM-dd')}`
    );
  };

  const handlePrint = () => handlePrintReport({
    title: 'Loom Production Report (Group-wise)',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: shift !== 'All' ? { Shift: shift } : undefined,
    isoNumber: data?.isoNumber
  });

  const handleAddGroup = async (groupData: any) => {
    try {
      if (editingGroup) {
        const res = await api.put(`/api/LoomGroups/${editingGroup.groupId}`, {
          ...groupData,
          groupId: editingGroup.groupId
        });
        if (res.ok) {
          toast.success("Group updated successfully");
          setEditingGroup(null);
          fetchData();
        } else {
          toast.error("Failed to update group");
        }
      } else {
        const res = await api.post('/api/LoomGroups', groupData);
        if (res.ok) {
          toast.success("Group added successfully");
          fetchData();
        } else {
          toast.error("Failed to add group");
        }
      }
    } catch (e) {
      console.error(e);
      toast.error("Error saving group");
    }
  };

  const saveRemarks = async () => {
    try {
      const res = await api.post('/api/Reports/additional-info', {
        date: format(date, 'yyyy-MM-dd'),
        remarks: remarksDraft,
        plantUnitToday: data?.plantUnitToday ?? 0,
        plantUnitUpToDate: data?.plantUnitUpToDate ?? 0,
      });
      if (res.ok) {
        toast.success('Remarks saved');
        setRemarksEditing(false);
        if (data) {
          setData({ ...data, remarks: remarksDraft });
        }
      }
      else toast.error('Failed to save remarks');
    } catch { toast.error('Error saving remarks'); }
  };

  const savePlantUnits = async () => {
    try {
      const res = await api.post('/api/Reports/additional-info', {
        date: format(date, 'yyyy-MM-dd'),
        remarks: data?.remarks ?? '',
        plantUnitToday: plantTodayDraft,
        plantUnitUpToDate: plantUpToDateDraft,
      });
      if (res.ok) {
        toast.success('Plant units saved');
        setPlantEditing(false);
        if (data) {
          setData({
            ...data,
            plantUnitToday: plantTodayDraft,
            plantUnitUpToDate: plantUpToDateDraft
          });
        }
      }
      else toast.error('Failed to save plant units');
    } catch { toast.error('Error saving plant units'); }
  };

  // Helper to format minutes (string or number) to HH:mm
  const formatMinsToTime = (mins: string | number) => {
    const totalMins = typeof mins === 'string' ? parseInt(mins, 10) : mins;
    if (isNaN(totalMins)) return mins;
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  // Calculate dynamic chart width: 80px per bar group, minimum 600px
  const BAR_GROUP_WIDTH = 80;
  const MIN_CHART_WIDTH = 600;
  const calculatedChartWidth = Math.max(800, (data?.groups?.length ?? 0) * 85);

  // --- Advanced Charts Dashboard Implementation ---
  // --- Advanced Charts Dashboard Implementation ---
  const SHIFT_COLORS = {
    'A': 'hsl(var(--chart-1))',
    'B': 'hsl(var(--chart-4))',
    'C': 'hsl(var(--chart-3))'
  };

  const chartView = data?.groups && data.groups.length > 0 ? (
    <div className="space-y-12 mb-8 w-full no-print">
      {/* 1. Header KPIs for Charts */}
      <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-4 gap-4 px-2">
        <StatCard 
          title="Total Meters Today" 
          value={(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} 
          icon={BarChart2} 
        />
        <StatCard 
          title="Plant Avg Efficiency" 
          value={`${(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}%`} 
          icon={TrendingUp} 
        />
        <StatCard 
          title="Total Pick (Today)" 
          value={(data?.plantAvg.totalPick.today || 0).toLocaleString(undefined, { maximumFractionDigits: 0 })} 
          icon={Calculator} 
        />
        <StatCard 
          title="Avg RPM (Today)" 
          value={(data?.plantAvg.avgRPM.today || 0).toFixed(0)} 
          icon={TrendingUp} 
        />
      </div>

      {/* 2. Seven-Day Trends Section */}
      {data.dailyComparison && data.dailyComparison.length > 0 && (
        <div className="space-y-8 animate-in fade-in duration-700">
           <div className="flex flex-col gap-1 px-4 border-l-4 border-primary">
              <h2 className="text-xl font-bold tracking-tight">Performance Trend (Last 7 Days)</h2>
              <p className="text-sm text-muted-foreground italic">Comparing daily plant performance across shifts and key metrics.</p>
           </div>

           <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              {/* Production Trend */}
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-6">
                   <h3 className="text-sm font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                     <TrendingUp className="h-4 w-4" /> 7-Day Production (Shift-wise)
                   </h3>
                </div>
                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <AreaChart data={data.dailyComparison}>
                      <defs>
                        <linearGradient id="colorA" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={SHIFT_COLORS.A} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={SHIFT_COLORS.A} stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorB" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={SHIFT_COLORS.B} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={SHIFT_COLORS.B} stopOpacity={0}/>
                        </linearGradient>
                        <linearGradient id="colorC" x1="0" y1="0" x2="0" y2="1">
                          <stop offset="5%" stopColor={SHIFT_COLORS.C} stopOpacity={0.3}/>
                          <stop offset="95%" stopColor={SHIFT_COLORS.C} stopOpacity={0}/>
                        </linearGradient>
                      </defs>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <YAxis axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))', fontSize: '12px' }} />
                      <Legend verticalAlign="top" height={36} iconType="circle" />
                      <Area type="monotone" dataKey="shiftAProd" name="Shift A" stackId="1" stroke={SHIFT_COLORS.A} fill="url(#colorA)" />
                      <Area type="monotone" dataKey="shiftBProd" name="Shift B" stackId="1" stroke={SHIFT_COLORS.B} fill="url(#colorB)" />
                      <Area type="monotone" dataKey="shiftCProd" name="Shift C" stackId="1" stroke={SHIFT_COLORS.C} fill="url(#colorC)" />
                    </AreaChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>

              {/* Efficiency Trend */}
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-6">
                   <h3 className="text-sm font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                     <TrendingUp className="h-4 w-4" /> 7-Day Efficiency Trend (%)
                   </h3>
                </div>
                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <LineChart data={data.dailyComparison}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <YAxis domain={[0, 110]} axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                      <Line type="monotone" dataKey="avgEfficiency" name="Avg Efficiency" stroke="hsl(var(--primary))" strokeWidth={3} dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 2, stroke: "#fff" }} activeDot={{ r: 6 }} />
                    </LineChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>

              {/* RPM & technical Trend */}
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-6">
                   <h3 className="text-sm font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                     <Settings className="h-4 w-4" /> 7-Day Avg RPM Trend
                   </h3>
                </div>
                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={data.dailyComparison}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <YAxis axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                      <Bar dataKey="avgRPM" name="Avg RPM" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} barSize={40}>
                         <LabelList dataKey="avgRPM" position="top" fontSize={10} fill="hsl(var(--foreground))" />
                      </Bar>
                    </BarChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>

              {/* Total Pick Trend */}
              <GlassCard className="p-6">
                <div className="flex items-center justify-between mb-6">
                   <h3 className="text-sm font-bold uppercase tracking-widest text-primary flex items-center gap-2">
                     <Calculator className="h-4 w-4" /> 7-Day Total Pick Trend
                   </h3>
                </div>
                <div className="h-[320px]">
                  <ResponsiveContainer width="100%" height="100%">
                    <ComposedChart data={data.dailyComparison}>
                      <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                      <XAxis dataKey="date" axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <YAxis axisLine={false} tickLine={false} fontSize={10} stroke="hsl(var(--muted-foreground))" />
                      <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }} />
                      <Bar dataKey="totalPick" name="Total Pick" fill="hsl(var(--chart-5))" radius={[4, 4, 0, 0]} barSize={40} />
                      <Line type="monotone" dataKey="totalProduction" name="Production Mtr" stroke="hsl(var(--primary))" strokeWidth={2} dot={false} />
                    </ComposedChart>
                  </ResponsiveContainer>
                </div>
              </GlassCard>
           </div>
        </div>
      )}

      {/* 3. Existing Group-wise Dashboards */}
      <div className="space-y-8">
        <div className="flex flex-col gap-1 px-4 border-l-4 border-emerald-500">
           <h2 className="text-xl font-bold tracking-tight">Today's Group Contribution</h2>
           <p className="text-sm text-muted-foreground italic">Breakdown of performance across established loom groups.</p>
        </div>

        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
          {/* Card 1: Shift Production Share (Bar Chart) */}
          <GlassCard className="p-6 flex flex-col min-h-[420px]">
            <h3 className="text-lg font-semibold mb-6 text-center">Shift Production Contribution</h3>
            <div className="flex-1 flex flex-col">
              <div className="w-full h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.shiftSummary.map(s => ({ 
                      name: `Shift ${s.shift}`, 
                      Production: s.production.today,
                      fill: SHIFT_COLORS[s.shift as keyof typeof SHIFT_COLORS]
                    }))}
                    margin={{ top: 20, right: 30, left: 20, bottom: 30 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      fontSize={12} 
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: 'Working Shifts', position: 'insideBottom', offset: -15, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      fontSize={12} 
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: 'Production (Mtrs)', angle: -90, position: 'insideLeft', offset: 10, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <Tooltip 
                      cursor={{ fill: 'hsl(var(--muted)/0.15)' }}
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />
                    <Bar 
                      dataKey="Production" 
                      radius={[4, 4, 0, 0]} 
                      barSize={60}
                    >
                      {data.shiftSummary.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={SHIFT_COLORS[entry.shift as keyof typeof SHIFT_COLORS]} />
                      ))}
                      <LabelList 
                        dataKey="Production" 
                        position="top" 
                        formatter={(v: number) => v.toLocaleString(undefined, { minimumFractionDigits: 0, maximumFractionDigits: 0 })} 
                        fontSize={11} 
                        fill="hsl(var(--foreground))"
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="grid grid-cols-3 gap-2 mt-4 pt-4 border-t border-border/30">
                {data.shiftSummary.map((s, i) => (
                  <div key={i} className="text-center">
                    <div className="text-[10px] font-semibold text-muted-foreground uppercase mb-1">SHIFT {s.shift}</div>
                    <div className="text-sm font-bold text-foreground">{(s.production.today / (data?.shiftSummary.reduce((acc, x) => acc + x.production.today, 0) || 1) * 100).toFixed(1)}%</div>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>

          {/* Card 2: Shift Efficiency status (Bar Chart) */}
          <GlassCard className="p-6 flex flex-col min-h-[420px]">
            <h3 className="text-lg font-semibold mb-6 text-center">Shift Efficiency Benchmark</h3>
            <div className="flex-1 flex flex-col">
              <div className="w-full h-[280px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.shiftSummary.map(s => ({ 
                      name: `Shift ${s.shift}`, 
                      Efficiency: s.efficiency.today,
                      fill: SHIFT_COLORS[s.shift as keyof typeof SHIFT_COLORS]
                    }))}
                    margin={{ top: 20, right: 30, left: 20, bottom: 30 }}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      fontSize={12} 
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: 'Working Shifts', position: 'insideBottom', offset: -15, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis 
                      domain={[0, 100]}
                      axisLine={false} 
                      tickLine={false} 
                      fontSize={12} 
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: 'Efficiency (%)', angle: -90, position: 'insideLeft', offset: 10, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <Tooltip 
                      cursor={{ fill: 'hsl(var(--muted)/0.15)' }}
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />
                    <Bar 
                      dataKey="Efficiency" 
                      radius={[4, 4, 0, 0]} 
                      barSize={60}
                    >
                      {data.shiftSummary.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={SHIFT_COLORS[entry.shift as keyof typeof SHIFT_COLORS]} />
                      ))}
                      <LabelList 
                        dataKey="Efficiency" 
                        position="top" 
                        formatter={(v: number) => `${v.toFixed(1)}%`} 
                        fontSize={11} 
                        fill="hsl(var(--foreground))"
                      />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
              <div className="mt-4 pt-4 border-t border-border/30 flex justify-center gap-6">
                {data.shiftSummary.map((s, i) => (
                  <div key={i} className="flex items-center gap-2">
                    <div className="w-2.5 h-2.5 rounded-full" style={{ backgroundColor: SHIFT_COLORS[s.shift as keyof typeof SHIFT_COLORS] }} />
                    <span className="text-xs font-semibold text-muted-foreground">SHIFT {s.shift}</span>
                  </div>
                ))}
              </div>
            </div>
          </GlassCard>

          {/* Card 3: Group Productivity (Scrollable Bar Chart) */}
          <GlassCard className="p-6 flex flex-col min-h-[480px] lg:col-span-2">
            <h3 className="text-lg font-semibold mb-6 text-center">Group-wise Productivity Dashboard</h3>
            <div className="flex-1 overflow-x-auto scrollbar-thin scrollbar-thumb-primary/20 scrollbar-track-transparent">
              <div style={{ width: calculatedChartWidth, height: 380 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart
                    data={data.groups.map(g => ({
                      name: g.groupName,
                      'Shift A': g.shiftA.production,
                      'Shift B': g.shiftB.production,
                      'Shift C': g.shiftC.production,
                      total: g.shiftA.production + g.shiftB.production + g.shiftC.production
                    }))}
                    margin={{ top: 30, right: 30, left: 30, bottom: 55 }}
                    barSize={45}
                  >
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      interval={0}
                      dy={10}
                      tick={(props) => (
                        <Text
                          {...props}
                          width={80}
                          textAnchor="middle"
                          verticalAnchor="start"
                          fontSize={11}
                          fill="hsl(var(--muted-foreground))"
                        >
                          {props.payload.value}
                        </Text>
                      )}
                      label={{ value: 'Loom Groups', position: 'insideBottom', offset: -40, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis 
                      axisLine={false} 
                      tickLine={false} 
                      fontSize={12} 
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: 'Production (Mtrs)', angle: -90, position: 'insideLeft', offset: -5, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <Tooltip 
                       cursor={{ fill: 'hsl(var(--muted)/0.15)' }}
                       contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />
                    <Bar dataKey="Shift A" stackId="a" fill={SHIFT_COLORS.A} radius={[0, 0, 0, 0]}>
                      <LabelList dataKey="Shift A" position="center" fill="#fff" fontSize={10} formatter={(v: number) => v > 50 ? v.toFixed(0) : ''} />
                    </Bar>
                    <Bar dataKey="Shift B" stackId="a" fill={SHIFT_COLORS.B} radius={[0, 0, 0, 0]}>
                      <LabelList dataKey="Shift B" position="center" fill="#fff" fontSize={10} formatter={(v: number) => v > 50 ? v.toFixed(0) : ''} />
                    </Bar>
                    <Bar dataKey="Shift C" stackId="a" fill={SHIFT_COLORS.C} radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="Shift C" position="center" fill="#fff" fontSize={10} formatter={(v: number) => v > 50 ? v.toFixed(0) : ''} />
                      <LabelList dataKey="total" position="top" fill="hsl(var(--foreground))" fontSize={12} dy={-10} formatter={(v: number) => v.toFixed(0)} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </GlassCard>

          {/* Card 4: Efficiency Profiling (Scrollable Area Chart) */}
          <GlassCard className="p-6 flex flex-col min-h-[480px] lg:col-span-2">
            <h3 className="text-lg font-semibold mb-6 text-center">Loom Group Efficiency Profile</h3>
            <div className="flex-1 overflow-x-auto scrollbar-thin scrollbar-thumb-violet-500/20 scrollbar-track-transparent">
              <div style={{ width: calculatedChartWidth, height: 380 }}>
                <ResponsiveContainer width="100%" height="100%">
                  <AreaChart
                    data={data.groups.map(g => ({
                      name: g.groupName,
                      Efficiency: (g.shiftA.efficiency + g.shiftB.efficiency + g.shiftC.efficiency) / 3
                    }))}
                    margin={{ top: 20, right: 30, left: 30, bottom: 55 }}
                  >
                    <defs>
                      <linearGradient id="colorEff" x1="0" y1="0" x2="0" y2="1">
                        <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.4}/>
                        <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0}/>
                      </linearGradient>
                    </defs>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis 
                      dataKey="name" 
                      axisLine={false} 
                      tickLine={false} 
                      interval={0}
                      dy={10}
                      tick={(props) => (
                        <Text
                          {...props}
                          width={80}
                          textAnchor="middle"
                          verticalAnchor="start"
                          fontSize={11}
                          fill="hsl(var(--muted-foreground))"
                        >
                          {props.payload.value}
                        </Text>
                      )}
                      label={{ value: 'Loom Groups', position: 'insideBottom', offset: -40, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <YAxis 
                      domain={[0, 110]} 
                      axisLine={false} 
                      tickLine={false} 
                      fontSize={12}
                      stroke="hsl(var(--muted-foreground))"
                      label={{ value: 'Average Efficiency (%)', angle: -90, position: 'insideLeft', offset: -5, fontSize: 10, fontWeight: 600, fill: 'hsl(var(--muted-foreground))' }}
                    />
                    <Tooltip 
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ paddingBottom: '20px', fontSize: '11px', fontWeight: 600 }} />
                    <Area 
                      type="monotone" 
                      dataKey="Efficiency" 
                      stroke="hsl(var(--primary))" 
                      strokeWidth={3}
                      fillOpacity={1} 
                      fill="url(#colorEff)" 
                      dot={{ r: 4, fill: "hsl(var(--primary))", strokeWidth: 2, stroke: "#fff" }}
                      activeDot={{ r: 6, strokeWidth: 2, stroke: "#fff" }}
                    />
                  </AreaChart>
                </ResponsiveContainer>
              </div>
            </div>
          </GlassCard>
        </div>
      </div>
    </div>
  ) : null;
  const tableView = data?.groups && data.groups.length > 0 ? (
    <div className="space-y-6">
      {/* Top KPI Dashboard Row - Hidden in Print */}
      <div className="no-print mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Shift Summary */}
          <div className="lg:col-span-12 xl:col-span-5 border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col">
            <div className="bg-muted/30 border-b border-border/50 px-3 py-2 flex justify-between items-center">
              <span className="font-semibold text-xs tracking-tight text-foreground uppercase">Shift Summary</span>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-[11px] sm:text-xs">
                <thead>
                  <tr className="bg-muted/10 border-b border-border/40">
                    <th className="px-2 py-1.5 text-left w-10 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Shift</th>
                    <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today's<br />Prod</th>
                    <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date<br />Prod</th>
                    <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today's<br />Effi</th>
                    <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date<br />Effi</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  {data?.shiftSummary.map(s => (
                    <tr key={s.shift} className="hover:bg-muted/5 transition-colors">
                      <td className="px-2 py-2 font-bold text-foreground bg-muted/5 text-center">{s.shift}</td>
                      <td className="px-2 py-2 text-right font-mono text-emerald-600 dark:text-emerald-500 font-medium">{s.production.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{s.production.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      <td className="px-2 py-2 text-right font-mono text-blue-600 dark:text-blue-400 font-bold">{s.efficiency.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{s.efficiency.upToDate.toFixed(2)}</td>
                    </tr>
                  ))}
                  <tr className="bg-muted/10 font-bold border-t-2 border-border/30">
                    <td className="px-2 py-2 text-foreground text-center">Total</td>
                    <td className="px-2 py-2 text-right font-mono text-emerald-600 dark:text-emerald-500">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-2 py-2 text-right font-mono text-foreground">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-2 py-2 text-right font-mono text-blue-600 dark:text-blue-400">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-foreground">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Plant Averages Table */}
          <div className="lg:col-span-6 xl:col-span-4 border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col">
            <div className="bg-muted/30 border-b border-border/50 px-3 py-2 flex justify-between items-center">
              <span className="font-semibold text-xs tracking-tight text-foreground uppercase">Plant Averages</span>
            </div>
            <div className="overflow-x-auto flex-1">
              <table className="w-full text-[11px] sm:text-xs">
                <thead>
                  <tr className="bg-muted/10 border-b border-border/40">
                    <th className="px-2 py-1.5 text-left font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Parameter</th>
                    <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today</th>
                    <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-border/20">
                  <tr className="hover:bg-muted/5 transition-colors">
                    <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg Pick</td>
                    <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg.avgPick.today.toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg.avgPick.upToDate.toFixed(2)}</td>
                  </tr>
                  <tr className="hover:bg-muted/5 transition-colors">
                    <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg EPI</td>
                    <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg.avgEPI.today.toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg.avgEPI.upToDate.toFixed(2)}</td>
                  </tr>
                  <tr className="hover:bg-muted/5 transition-colors">
                    <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg RPM</td>
                    <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg.avgRPM.today.toFixed(2)}</td>
                    <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg.avgRPM.upToDate.toFixed(2)}</td>
                  </tr>
                  <tr className="bg-muted/10 border-t-2 border-border/30">
                    <td className="px-3 py-2 font-bold text-foreground border-r border-border/30">Total Pick</td>
                    <td className="px-2 py-2 text-right font-mono font-bold text-primary">{data?.plantAvg.totalPick.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="px-2 py-2 text-right font-mono font-medium text-muted-foreground">{data?.plantAvg.totalPick.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                </tbody>
              </table>
            </div>
          </div>

          {/* Plant Units + Detentions Stacked */}
          <div className="lg:col-span-6 xl:col-span-3 flex flex-col gap-4">
            {/* Plant Units Table */}
            <div className="border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="bg-muted/10 border-b border-border/40">
                      <th className="px-2 py-1.5 text-left font-bold text-muted-foreground uppercase tracking-wider text-[10px]">UNITS</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">TDSY</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">UPDT</th>
                      <th className="px-2 py-1.5 text-right w-10">
                        {!plantEditing && (
                          <button onClick={() => { setPlantTodayDraft(data?.plantUnitToday ?? 0); setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); setPlantEditing(true); }}
                            className="text-primary hover:underline text-[10px] font-medium">Edit</button>
                        )}
                      </th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20">
                    {plantEditing ? (
                      <>
                        <tr className="bg-muted/5">
                          <td className="px-2 py-2 font-bold text-foreground">WVG PLANT</td>
                          <td className="px-1 py-1">
                            <input type="number" value={plantTodayDraft}
                              onChange={e => {
                                const newVal = parseFloat(e.target.value) || 0;
                                const delta = newVal - plantTodayDraft;
                                setPlantTodayDraft(newVal);
                                setPlantUpToDateDraft(prev => prev + delta);
                              }}
                              className="w-full text-right border border-border/60 rounded px-1 min-w-[60px] py-1 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-primary/50" />
                          </td>
                          <td className="px-1 py-1">
                            <input type="number" value={plantUpToDateDraft}
                              readOnly
                              disabled
                              className="w-full text-right border border-border/40 rounded px-1 min-w-[60px] py-1 text-xs bg-muted/30 text-muted-foreground cursor-not-allowed focus:outline-none" 
                              title="Up-to-date is automatically calculated from monthly totals" />
                          </td>
                          <td></td>
                        </tr>
                        <tr>
                          <td colSpan={4} className="px-2 py-2 border-t border-border/40">
                            <div className="flex gap-2 justify-end">
                              <Button variant="outline" size="sm" onClick={() => setPlantEditing(false)} className="h-6 text-[10px] px-2">Cancel</Button>
                              <Button size="sm" onClick={savePlantUnits} className="h-6 text-[10px] px-2">Save</Button>
                            </div>
                          </td>
                        </tr>
                      </>
                    ) : (
                      <tr className="hover:bg-muted/5 transition-colors cursor-pointer"
                        onClick={() => { setPlantTodayDraft(data?.plantUnitToday ?? 0); setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); setPlantEditing(true); }}>
                        <td className="px-2 py-2 font-bold text-foreground">WVG PLANT</td>
                        <td className="px-2 py-2 text-right font-mono font-bold text-blue-600 dark:text-blue-400">{data?.plantUnitToday?.toLocaleString() || '0'}</td>
                        <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantUnitUpToDate?.toLocaleString() || '0'}</td>
                        <td></td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>

            {/* Major Detentions */}
            <div className="border border-rose-200/60 dark:border-rose-900/40 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
              <div
                className="bg-rose-500/10 dark:bg-rose-500/5 px-3 py-2 border-b border-rose-200/60 dark:border-rose-900/40 cursor-pointer hover:bg-rose-500/20 transition-colors flex items-center justify-between"
                onClick={() => setIsDetentionOpen(true)}
              >
                <span className="text-sm font-bold text-rose-600 dark:text-rose-400">Major Detentions</span>
                <div className="flex items-center gap-1.5">
                  <span className="text-[10px] opacity-80 font-bold text-rose-600/80">(Min.)</span>
                  <Plus className="h-4 w-4 text-rose-500 opacity-70" />
                </div>
              </div>
              <div className="overflow-x-auto">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="bg-muted/5 border-b border-border/30">
                      <th className="px-3 py-1.5 text-left font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Reason</th>
                      <th className="px-3 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today</th>
                      <th className="px-3 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20">
                    {/* Primary Reasons (Calculated in Total) */}
                    {data?.majorDetentions.filter(m => !m.excludeFromTotal).map((m, i) => (
                      <tr key={i} className="hover:bg-muted/5 transition-colors">
                        <td className="px-3 py-2 font-medium text-foreground">{m.reason}</td>
                        <td className="px-3 py-2 text-right font-mono text-rose-600 dark:text-rose-400">{formatMinsToTime(m.today)}</td>
                        <td className="px-3 py-2 text-right font-mono text-muted-foreground">{formatMinsToTime(m.upToDate)}</td>
                      </tr>
                    ))}

                    {/* Total Row */}
                    {data?.majorDetentions && data.majorDetentions.length > 0 && (() => {
                      const calculateTotal = (key: 'today' | 'upToDate') => {
                        const totalMinutes = data!.majorDetentions
                          .filter(m => !m.excludeFromTotal)
                          .reduce((acc, curr) => {
                            const val = parseInt(curr[key] || "0", 10);
                            return acc + (isNaN(val) ? 0 : val);
                          }, 0);
                        return formatMinsToTime(totalMinutes);
                      };

                      return (
                        <tr className="bg-rose-500/5 font-bold border-y border-rose-200/50 dark:border-rose-900/40">
                          <td className="px-3 py-2 text-foreground">Total</td>
                          <td className="px-3 py-2 text-right font-mono text-rose-600 dark:text-rose-400 text-[12px]">{calculateTotal('today')}</td>
                          <td className="px-3 py-2 text-right font-mono text-muted-foreground">{calculateTotal('upToDate')}</td>
                        </tr>
                      );
                    })()}

                    {/* Special Reasons (Excluded from Total) */}
                    {data?.majorDetentions.filter(m => m.excludeFromTotal).map((m, i) => (
                      <tr key={`exc-${i}`} className="hover:bg-muted/5 transition-colors">
                        <td className="px-3 py-1.5 font-medium italic text-muted-foreground">{m.reason}</td>
                        <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{m.today}</td>
                        <td className="px-3 py-1.5 text-right font-mono text-muted-foreground/70">{m.upToDate}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </div>
          </div>
        </div>
      </div>

      {/* Main Content - Groups - Hidden in Print */}
      <div className="w-full no-print">
        <div className="grid grid-cols-1 xl:grid-cols-2 gap-4">
          {data?.groups
            .filter(group =>
              group.groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
              group.loomRanges.toLowerCase().includes(searchTerm.toLowerCase())
            )
            .map((group, idx) => (
              <div key={group.groupId || idx} className="border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300 print:break-inside-avoid">
                {/* Group Header */}
                <div className="bg-muted/30 border-b border-border/50 px-4 py-2 flex justify-between items-center">
                  <span className="font-semibold text-sm tracking-tight text-foreground truncate">{group.groupName} ({group.loomRanges})</span>
                  <Button 
                    variant="ghost" 
                    size="icon" 
                    className="h-7 w-7 text-muted-foreground hover:text-primary transition-colors"
                    onClick={() => {
                      setEditingGroup(group);
                      setIsAddOpen(true);
                    }}
                  >
                    <Pencil className="h-3.5 w-3.5" />
                  </Button>
                </div>

                <div className="flex flex-col sm:flex-row h-full">
                  {/* Left: Shift Matrix */}
                  <div className="flex-1 min-w-0 border-b sm:border-b-0 sm:border-r border-border/50">
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs border-collapse min-w-[240px]">
                        <thead>
                          <tr className="bg-muted/10 border-b border-border/40">
                            <th className="w-20"></th>
                            <th className="p-2 border-r border-border/30 text-center font-bold text-muted-foreground uppercase text-[10px]">A</th>
                            <th className="p-2 border-r border-border/30 text-center font-bold text-muted-foreground uppercase text-[10px]">B</th>
                            <th className="p-2 text-center font-bold text-muted-foreground uppercase text-[10px]">C</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/20">
                          <tr className="hover:bg-muted/5 transition-colors">
                            <td className="px-3 py-1.5 font-medium bg-muted/10 text-[11px] text-muted-foreground border-r border-border/20">Total Mtrs</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/30">{group.shiftA.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/30">{group.shiftB.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                            <td className="p-1.5 text-right font-mono">{group.shiftC.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          </tr>
                          <tr className="hover:bg-muted/5 transition-colors">
                            <td className="px-3 py-1.5 font-medium bg-muted/10 text-[11px] text-muted-foreground border-r border-border/20">Efficiency</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/30 text-blue-600 dark:text-blue-400">{group.shiftA.efficiency.toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/30 text-blue-600 dark:text-blue-400">{group.shiftB.efficiency.toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono text-blue-600 dark:text-blue-400">{group.shiftC.efficiency.toFixed(2)}</td>
                          </tr>
                          <tr className="hover:bg-muted/5 transition-colors">
                            <td className="px-3 py-1.5 font-medium bg-muted/10 text-[11px] text-muted-foreground border-r border-border/20">Loss Eff</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/30 text-rose-500 dark:text-rose-400">{group.shiftA.lossEfficiency.toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/30 text-rose-500 dark:text-rose-400">{group.shiftB.lossEfficiency.toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono text-rose-500 dark:text-rose-400">{group.shiftC.lossEfficiency.toFixed(2)}</td>
                          </tr>
                          <tr className="bg-muted/10 font-semibold border-t-2 border-border/30">
                            <td className="px-3 py-1.5 font-bold text-[11px] border-r border-border/20">Total</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/40 text-emerald-600 dark:text-emerald-500">{(group.shiftA.totalEfficiency || 0).toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono border-r border-border/40 text-emerald-600 dark:text-emerald-500">{(group.shiftB.totalEfficiency || 0).toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono text-emerald-600 dark:text-emerald-500">{(group.shiftC.totalEfficiency || 0).toFixed(2)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Right: Totals/Averages Summary */}
                  <div className="w-full sm:w-[240px] shrink-0 bg-muted/5">
                    <table className="w-full text-[11px] sm:text-xs">
                      <thead>
                        <tr className="bg-muted/10 border-b border-border/40">
                          <th className="px-2 py-1.5 text-left text-[10px] font-bold uppercase text-muted-foreground tracking-wider bg-muted/20">Metric</th>
                          <th className="px-2 py-1.5 text-right text-[10px] font-bold uppercase text-muted-foreground tracking-wider border-x border-border/30 w-[70px]">Today</th>
                          <th className="px-2 py-1.5 text-right text-[10px] font-bold uppercase text-muted-foreground tracking-wider w-[70px]">UPDT</th>
                        </tr>
                      </thead>
                      <tbody className="divide-y divide-border/20">
                        <tr className="hover:bg-muted/10 transition-colors">
                          <td className="px-2 py-1.5 font-medium text-[11px] text-muted-foreground border-r border-border/20 bg-muted/10">Total Mtr</td>
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-emerald-600 dark:text-emerald-500 border-r border-border/30">{group.totalMeters.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-medium text-muted-foreground">{group.totalMeters.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        </tr>
                        <tr className="hover:bg-muted/10 transition-colors">
                          <td className="px-2 py-1.5 font-medium text-[11px] text-muted-foreground border-r border-border/20 bg-muted/10">Avg Effi</td>
                          <td className="px-2 py-1.5 text-right font-mono font-bold text-blue-600 dark:text-blue-400 border-r border-border/30">{group.averageEfficiency.today.toFixed(2)}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-medium text-muted-foreground">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                        </tr>
                        <tr className="hover:bg-muted/10 transition-colors">
                          <td className="px-2 py-1.5 font-medium text-[11px] text-muted-foreground border-r border-border/20 bg-muted/10">Avg EPI</td>
                          <td className="px-2 py-1.5 text-right font-mono font-semibold text-foreground border-r border-border/30">{group.avgEPI.today.toFixed(2)}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-medium text-muted-foreground">{group.avgEPI.upToDate.toFixed(2)}</td>
                        </tr>
                        <tr className="hover:bg-muted/10 transition-colors">
                          <td className="px-2 py-1.5 font-medium text-[11px] text-muted-foreground border-r border-border/20 bg-muted/10">Avg Pick</td>
                          <td className="px-2 py-1.5 text-right font-mono font-semibold text-foreground border-r border-border/30">{group.avgPick.today.toFixed(2)}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-medium text-muted-foreground">{group.avgPick.upToDate.toFixed(2)}</td>
                        </tr>
                        <tr className="hover:bg-muted/10 transition-colors">
                          <td className="px-2 py-1.5 font-medium text-[11px] text-muted-foreground border-r border-border/20 bg-muted/10">Avg RPM</td>
                          <td className="px-2 py-1.5 text-right font-mono font-semibold text-foreground border-r border-border/30">{group.avgRPM.today.toFixed(2)}</td>
                          <td className="px-2 py-1.5 text-right font-mono font-medium text-muted-foreground">{group.avgRPM.upToDate.toFixed(2)}</td>
                        </tr>
                      </tbody>
                    </table>
                  </div>
                </div>
              </div>
            ))}
        </div>

        <div className="mt-4 no-print">
          {/* Remarks Table — click to edit */}
          <div className="border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
            <table className="w-full text-sm">
              <thead>
                <tr className="bg-muted/40 border-b border-border/50">
                  <th className="px-4 py-2 text-left font-bold uppercase tracking-wider text-xs text-muted-foreground">Remarks</th>
                  <th className="px-4 py-2 text-right">
                    {!remarksEditing && (
                      <button onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}
                        className="text-primary hover:underline text-xs font-medium">Edit</button>
                    )}
                  </th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td colSpan={2} className="px-4 py-3">
                    {remarksEditing ? (
                      <div className="flex flex-col gap-3">
                        <textarea
                          autoFocus
                          rows={3}
                          value={remarksDraft}
                          onChange={e => setRemarksDraft(e.target.value)}
                          className="w-full border border-border/60 rounded-md p-2.5 text-sm bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
                          placeholder="Enter remarks for this shift..."
                        />
                        <div className="flex gap-2 justify-end">
                          <Button variant="outline" size="sm" onClick={() => setRemarksEditing(false)}>Cancel</Button>
                          <Button size="sm" onClick={saveRemarks}>Save</Button>
                        </div>
                      </div>
                    ) : (
                      <span className="text-muted-foreground text-sm cursor-pointer hover:text-foreground transition-colors" onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}>
                        {data?.remarks || 'Click to add remarks…'}
                      </span>
                    )}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>
        </div>
      </div>      {/* PRINT VIEW - Vertical Single Column Layout */}
      <div className="hidden print:flex print:flex-col print:gap-2 print:overflow-visible w-full">
        <style dangerouslySetInnerHTML={{
          __html: `
          @media print {
            * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
            body, html, #root { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
            .print\\:flex { display: flex !important; }
            .break-inside-avoid { break-inside: avoid !important; }
            @page { size: legal landscape !important; margin: 3mm !important; }
            body, html, #root { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
            .print\\:flex { display: flex !important; }
            .break-inside-avoid { break-inside: avoid !important; }
            .print-text { font-size: 5.5pt !important; line-height: 1.05 !important; } 
            .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black !important; }
            .print-table th, .print-table td { border: 0.5pt solid black !important; padding: 1px 2px !important; }
            .print-table th { background-color: #fde047 !important; color: black !important; font-weight: bold !important; text-transform: uppercase; font-size: 5.5pt; }
            .space-y-6 > * + * { margin-top: 0 !important; }
            [class*="ReportContainer"], .glass-card, main, #root { margin-top: 0 !important; padding-top: 0 !important; border: none !important; box-shadow: none !important; }
            .print-company-header { margin-top: 0 !important; margin-bottom: 1px !important; padding-top: 0 !important; }
            .print-header { margin: 0 !important; padding: 0 !important; }
          }
        `}} />

        {/* PRINT CONTENT - 3-Column Layout */}
        <div className="grid grid-cols-3 gap-x-1 gap-y-0 w-full items-start overflow-visible">
          {/* Helper function-like rendering for groups */}
          {[0, 8, 16].map((startIdx) => (
            <div key={startIdx} className="flex flex-col gap-0.5 h-full">
              {data?.groups.slice(startIdx, startIdx + 8).map((group, idx) => (
                <div key={group.groupId || idx} className="grid grid-cols-2 gap-0.5 border border-black p-0.5 relative break-inside-avoid">
                  <div className="absolute top-[-3.5px] left-1 bg-white px-1 font-bold z-10 border border-black leading-none text-[5.5pt]">
                    {group.groupName} ({group.loomRanges})
                  </div>

                  {/* Table 1: Shift Matrix */}
                  <table className="print-table print-text mt-2">
                    <thead>
                      <tr>
                        <th className="w-12">SHIFT</th>
                        <th className="text-center">A</th>
                        <th className="text-center">B</th>
                        <th className="text-center">C</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="font-bold bg-gray-50">Total Mtrs</td>
                        <td className="text-right">{group.shiftA.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="text-right">{group.shiftB.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="text-right">{group.shiftC.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      </tr>
                      <tr>
                        <td className="font-bold bg-gray-50">Efficiency</td>
                        <td className="text-right">{group.shiftA.efficiency.toFixed(2)}</td>
                        <td className="text-right">{group.shiftB.efficiency.toFixed(2)}</td>
                        <td className="text-right">{group.shiftC.efficiency.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="font-bold bg-gray-50">Loss Eff</td>
                        <td className="text-right">{group.shiftA.lossEfficiency.toFixed(2)}</td>
                        <td className="text-right">{group.shiftB.lossEfficiency.toFixed(2)}</td>
                        <td className="text-right">{group.shiftC.lossEfficiency.toFixed(2)}</td>
                      </tr>
                      <tr className="bg-gray-50 font-black border-t-2 border-black">
                        <td className="font-bold">Total</td>
                        <td className="text-right">{group.shiftA.totalEfficiency.toFixed(2)}</td>
                        <td className="text-right">{group.shiftB.totalEfficiency.toFixed(2)}</td>
                        <td className="text-right">{group.shiftC.totalEfficiency.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* Table 2: Group Summary Metrics */}
                  <table className="print-table print-text mt-2">
                    <thead>
                      <tr>
                        <th className="text-left w-16">Metric</th>
                        <th className="text-right">Today</th>
                        <th className="text-right">Upto Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="font-bold">Total Mtr</td>
                        <td className="text-right font-black">{group.totalMeters.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="text-right">{group.totalMeters.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      </tr>
                      <tr>
                        <td className="font-bold">Avg Effi</td>
                        <td className="text-right font-black">{group.averageEfficiency.today.toFixed(2)}</td>
                        <td className="text-right">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="font-bold">Avg EPI</td>
                        <td className="text-right font-black">{group.avgEPI.today.toFixed(2)}</td>
                        <td className="text-right">{group.avgEPI.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="font-bold">Avg Pick</td>
                        <td className="text-right font-black">{group.avgPick.today.toFixed(2)}</td>
                        <td className="text-right">{group.avgPick.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="font-bold">Avg RPM</td>
                        <td className="text-right font-black">{group.avgRPM.today.toFixed(2)}</td>
                        <td className="text-right">{group.avgRPM.upToDate.toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              ))}

              {/* Column 3 specific content: Summaries */}
              {startIdx === 16 && (
                <div className="mt-1 flex flex-col gap-0.5 w-full break-inside-avoid">
                  <div className="bg-white text-black text-center font-bold text-[6.5pt] py-0.5 uppercase mb-0.5 leading-none">Summary</div>
                  {/* 1. Shift Summary */}
                  <table className="print-table print-text">
                    <thead>
                      <tr>
                        <th className="text-left w-10">Shift</th>
                        <th className="text-right">Today's Production</th>
                <th className="text-right">Upto Date Production</th>
                <th className="text-right">Today's Effi</th>
                <th className="text-right">Upto Dt Effi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data?.shiftSummary.map(s => (
                        <tr key={s.shift}>
                          <td className="font-bold text-center bg-gray-50">{s.shift}</td>
                  <td className="text-right">{s.production.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="text-right">{s.production.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  <td className="text-right font-bold">{s.efficiency.today.toFixed(2)}</td>
                  <td className="text-right">{s.efficiency.upToDate.toFixed(2)}</td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-black border-t-2 border-black">
                        <td className="text-center font-bold">Total</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* 2. Plant Averages */}
                  <table className="print-table print-text">
                    <thead>
                      <tr>
                        <th className="text-left">Plant Averages</th>
                        <th className="text-right">Today's</th>
                        <th className="text-right">Upto Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="font-bold bg-gray-50">Avg. Pick</td>
                        <td className="text-right font-bold">{data?.plantAvg.avgPick.today.toFixed(2)}</td>
                        <td className="text-right">{data?.plantAvg.avgPick.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="font-bold bg-gray-50">Avg. EPI</td>
                        <td className="text-right font-bold">{data?.plantAvg.avgEPI.today.toFixed(2)}</td>
                        <td className="text-right">{data?.plantAvg.avgEPI.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr>
                        <td className="font-bold bg-gray-50">Avg. RPM</td>
                        <td className="text-right font-bold">{data?.plantAvg.avgRPM.today.toFixed(2)}</td>
                        <td className="text-right">{data?.plantAvg.avgRPM.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr className="bg-gray-50 font-black border-t-2 border-black">
                        <td className="font-bold">Total Pick</td>
                        <td className="text-right">{data?.plantAvg.totalPick.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                        <td className="text-right">{data?.plantAvg.totalPick.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                      </tr>
                    </tbody>
                  </table>

                  {/* 3. Major Detentions */}
                  <table className="print-table print-text">
                    <thead>
                      <tr>
                        <th className="text-left">Major Detentions</th>
                        <th className="text-right">Today</th>
                        <th className="text-right">Upto Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data?.majorDetentions.filter(m => !m.excludeFromTotal).map((m, i) => (
                        <tr key={i}>
                          <td className="font-medium">{m.reason}</td>
                          <td className="text-right">{formatMinsToTime(m.today)}</td>
                          <td className="text-right">{formatMinsToTime(m.upToDate)}</td>
                        </tr>
                      ))}
                      <tr className="bg-gray-50 font-black border-t-2 border-black">
                        <td className="font-bold">Total</td>
                        <td className="text-right">
                          {formatMinsToTime(data?.majorDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.today) || 0), 0) || 0)}
                        </td>
                        <td className="text-right">
                          {formatMinsToTime(data?.majorDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.upToDate) || 0), 0) || 0)}
                        </td>
                      </tr>
                      {/* Excluded Detentions (Hand Short, Power Failure, etc.) */}
                      {data?.majorDetentions.filter(m => m.excludeFromTotal).map((m, i) => (
                        <tr key={`exc-${i}`} className="italic">
                          <td className="font-bold">{m.reason}</td>
                          <td className="text-right">{m.today}</td>
                          <td className="text-right">{m.upToDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>

                  {/* 4. Units */}
                  <table className="print-table print-text">
                    <thead>
                      <tr>
                        <th className="text-left">UNITS</th>
                        <th className="text-center">WVG PLANT</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td className="font-bold bg-gray-50 uppercase">TDSY</td>
                        <td className="text-center font-black">{data?.plantUnitToday?.toLocaleString() || '0'}</td>
                      </tr>
                      <tr>
                        <td className="font-bold bg-gray-50 uppercase">UPDT</td>
                        <td className="text-center font-black">{data?.plantUnitUpToDate?.toLocaleString() || '0'}</td>
                      </tr>
                    </tbody>
                  </table>
                  
                  {/* Remarks - Moved below Units */}
                  {data?.remarks && (
                    <div className="border border-black px-1 py-0.5 print-text leading-tight bg-gray-50 flex gap-1 items-center">
                      <span className="font-bold uppercase text-[5.5pt]">Remarks:</span> 
                      <span className="text-[5.5pt] italic font-medium">{data.remarks}</span>
                    </div>
                  )}
                </div>
              )}
            </div>
          ))}
        </div>

      </div>
    </div>
  ) : null;

  return (
    <ReportContainer
      title="Group-wise Production Report"
      description={`Production summary by Group • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : 'Custom Selection'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={chartView}
      tableView={tableView}
    >
      <div className="mb-3 flex flex-col sm:flex-row items-center justify-between gap-2 print:hidden">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={isPrintHub ? undefined : setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          showShift={!isPrintHub}
          shift={shift}
          onShiftChange={setShift}
          onRefresh={fetchData}
          loading={loading}
          showSearch={!isPrintHub}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search group..."
          showMultiGroup={!isPrintHub}
          groupIds={selectedGroupIds}
          onGroupIdsChange={setSelectedGroupIds}
          availableGroups={availableGroups}
          className="flex-1"
        />
        {!isPrintHub && (
          <div className="flex flex-wrap items-center gap-2">
            <Button variant="outline" onClick={() => setIsManageOpen(true)} size="sm" className="whitespace-nowrap h-8">
              <Settings className="h-3.5 w-3.5 mr-1.5" /> Manage Groups
            </Button>
            <Button onClick={() => setIsAddOpen(true)} size="sm" className="whitespace-nowrap h-8">
              <Plus className="h-3 w-3 mr-1" /> Add Group
            </Button>
          </div>
        )}
      </div>

      {loading ? (
        <div className="p-20 text-center flex flex-col items-center justify-center border border-dashed rounded-lg bg-muted/5">
          <RefreshCw className="h-8 w-8 animate-spin text-primary mb-4" />
          <p className="text-muted-foreground font-medium">Loading report data...</p>
        </div>
      ) : !data || !data.groups.length ? (
        <div className="p-20 text-center border border-dashed rounded-lg bg-muted/20">
          <p className="text-muted-foreground font-medium text-lg">No data available for the selected period</p>
          <p className="text-sm text-muted-foreground mt-2">Try adjusting the date filters or selecting a different shift.</p>
        </div>
      ) : null}

      <LoomGroupForm
        isOpen={isAddOpen}
        onClose={() => { setIsAddOpen(false); setEditingGroup(null); }}
        onSubmit={handleAddGroup}
        initialData={editingGroup ? { 
          groupName: editingGroup.groupName, 
          loomRanges: editingGroup.loomRanges,
        } : undefined}
      />

      <LoomGroupTableDialog 
        isOpen={isManageOpen}
        onClose={() => setIsManageOpen(false)}
        onGroupsChange={fetchData}
      />

      <MajorDetentionForm
        isOpen={isDetentionOpen}
        onClose={() => setIsDetentionOpen(false)}
        defaultDate={date}
        onSuccess={fetchData}
      />
    </ReportContainer>
  );
}