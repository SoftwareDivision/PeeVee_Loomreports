import { useState, useEffect } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { RefreshCw, Plus } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { LoomGroupForm } from '@/components/reports/forms/LoomGroupForm';
import { MajorDetentionForm } from '@/components/reports/forms/MajorDetentionForm';
import { DateRange } from 'react-day-picker';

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

interface GroupWiseReportData {
  groups: GroupProductionDto[];
  shiftSummary: ShiftSummary[];
  plantAvg: PlantAvg;
  majorDetentions: DetentionMetric[];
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
  const [isDetentionOpen, setIsDetentionOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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
  }, [date, filterMode, dateRange, shift]);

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

    // Export using the utility
    exportToExcel({
      data: data.groups.map(g => ({
        groupName: g.groupName,
        range: g.loomRanges,
        todayProd: g.totalMeters.today,
        UPDTProd: g.totalMeters.upToDate,
        todayEff: g.averageEfficiency.today,
        UPDTEff: g.averageEfficiency.upToDate,
        avgEpi: g.avgEPI.today,
        avgPick: g.avgPick.today,
        avgRpm: g.avgRPM.today
      })),
      columns: [
        { key: 'groupName', header: 'Group' },
        { key: 'range', header: 'Range' },
        { key: 'todayProd', header: 'Total Meters (Today)' },
        { key: 'UPDTProd', header: 'Total Meters (UPDT)' },
        { key: 'todayEff', header: 'Avg Efficiency (Today)' },
        { key: 'UPDTEff', header: 'Avg Efficiency (UPDT)' },
        { key: 'avgEpi', header: 'Avg EPI' },
        { key: 'avgPick', header: 'Avg Pick' },
        { key: 'avgRpm', header: 'Avg RPM' },
      ],
      filename: `group-wise-report-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Loom Production Report (Group-wise)',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: shift !== 'All' ? { Shift: shift } : undefined
  });

  const handleAddGroup = async (groupData: any) => {
    try {
      const res = await api.post('/api/LoomGroups', groupData);
      if (res.ok) {
        toast.success("Group added successfully");
        fetchData();
      } else {
        toast.error("Failed to add group");
      }
    } catch (e) {
      console.error(e);
      toast.error("Error adding group");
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
  const chartWidth = Math.max(
    MIN_CHART_WIDTH,
    (data?.groups?.length ?? 0) * BAR_GROUP_WIDTH
  );

  const chartView = data?.groups && data.groups.length > 0 ? (
    <div className="mb-4 w-full no-print">
      <GlassCard className="p-2 sm:p-3">
        <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Production by Group & Shift</h3>
        {/* Scrollable chart wrapper */}
        <div className="overflow-x-auto pb-2 -mb-2">
          <div
            style={{ width: chartWidth, minWidth: MIN_CHART_WIDTH }}
            className="h-[220px] sm:h-[260px] lg:h-[300px]"
          >
            <BarChart
              width={chartWidth}
              height={300}
              data={data.groups.map(g => ({
                name: g.groupName,
                'Shift A': g.shiftA.production,
                'Shift B': g.shiftB.production,
                'Shift C': g.shiftC.production,
              }))}
              margin={{ top: 15, right: 15, left: 10, bottom: 5 }}
            >
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} tick={{ fontSize: 9 }} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tick={{ fontSize: 9 }} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
              />
              <Legend wrapperStyle={{ fontSize: '10px' }} />
              <Bar dataKey="Shift A" stackId="a" fill="#3b82f6" >
                <LabelList
                  dataKey="Shift A"
                  position="center"
                  fill="white"
                  fontSize={11}
                  formatter={(val: number) => val > 0 ? val.toFixed(2) : ''}
                />
              </Bar>
              <Bar dataKey="Shift B" stackId="a" fill="#f59e0b" >
                <LabelList
                  dataKey="Shift B"
                  position="center"
                  fill="white"
                  fontSize={11}
                  formatter={(val: number) => val > 0 ? val.toFixed(2) : ''}
                />
              </Bar>
              <Bar dataKey="Shift C" stackId="a" fill="#10b981" >
                <LabelList
                  dataKey="Shift C"
                  position="center"
                  fill="white"
                  fontSize={11}
                  formatter={(val: number) => val > 0 ? Number(val.toFixed(4)).toString() : ''}
                />
              </Bar>
            </BarChart>
          </div>
        </div>
      </GlassCard>
    </div>
  ) : null;
  const tableView = data?.groups && data.groups.length > 0 ? (
    <div className="space-y-6">
      {/* Top KPI Dashboard Row - Hidden in Print */}
      <div className="no-print mb-6">
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-4">
          {/* Shift Summary */}
          <div className="lg:col-span-12 xl:col-span-5 border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col">
            <div className="bg-gradient-to-r from-muted/50 to-muted/10 border-b border-border/50 px-3 py-2 flex justify-between items-center">
              <span className="font-bold text-xs tracking-tight text-foreground uppercase">Shift Summary</span>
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
            <div className="bg-gradient-to-r from-muted/50 to-muted/10 border-b border-border/50 px-3 py-2 flex justify-between items-center">
              <span className="font-bold text-xs tracking-tight text-foreground uppercase">Plant Averages</span>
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
                <div className="bg-gradient-to-r from-muted/50 to-muted/10 border-b border-border/50 px-4 py-2 flex justify-between items-center">
                  <span className="font-bold text-[13px] tracking-tight text-foreground truncate">{group.groupName} ({group.loomRanges})</span>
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
      </div>      {/* PRINT VIEW - Compact 4-Table Row Layout */}
      <div className="hidden print:block print:overflow-visible">
        <style dangerouslySetInnerHTML={{
          __html: `
          @media print {
            * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
            body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
            .print\\:block { display: block !important; }
            .break-inside-avoid { break-inside: avoid !important; }
            @page { size: landscape !important; margin: 0.1cm !important; }
            .print-text { font-size: 5.5pt !important; }
            .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
            .print-table th, .print-table td { border: 0.5pt solid black; padding: 1px 2px; line-height: 1.1; }
            /* Extra tightening */
            .space-y-6 > * + * { margin-top: 0 !important; }
            [class*="ReportContainer"] div.print\\:block { margin-top: 0.1cm !important; }
          }
        `}} />

        {/* Global Summaries Row - 4 Columns */}
        <div className="grid grid-cols-4 gap-1 mb-2">
          {/* 1. Shift Summary */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left w-6">Shift</th>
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
              <tr className="bg-gray-100 font-bold">
                <td className="text-center">Total</td>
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
              <tr className="bg-gray-200">
                <th className="text-left"> </th>
                <th className="text-right">Today's</th>
                <th className="text-right">Upto Date</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-medium bg-gray-50">Avg Pick</td>
                <td className="text-right font-bold">{data?.plantAvg.avgPick.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgPick.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg EPI</td>
                <td className="text-right font-bold">{data?.plantAvg.avgEPI.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgEPI.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg RPM</td>
                <td className="text-right font-bold">{data?.plantAvg.avgRPM.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgRPM.upToDate.toFixed(2)}</td>
              </tr>
              <tr className="bg-gray-100 font-bold">
                <td>Total Pick</td>
                <td className="text-right">{data?.plantAvg.totalPick.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                <td className="text-right">{data?.plantAvg.totalPick.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
              </tr>
            </tbody>
          </table>

          {/* 3. Major Detentions */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left">Major Detentions</th>
                <th className="text-right">Today</th>
                <th className="text-right">Upto Date</th>
              </tr>
            </thead>
            <tbody>
              {data?.majorDetentions.filter(m => !m.excludeFromTotal).map((m, i) => (
                <tr key={i}>
                  <td className="">{m.reason}</td>
                  <td className="text-right">{formatMinsToTime(m.today)}</td>
                  <td className="text-right">{formatMinsToTime(m.upToDate)}</td>
                </tr>
              ))}
              <tr className="bg-gray-100 font-bold">
                <td className="">Total</td>
                <td className="text-right">
                  {formatMinsToTime(data?.majorDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.today) || 0), 0) || 0)}
                </td>
                <td className="text-right">
                  {formatMinsToTime(data?.majorDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.upToDate) || 0), 0) || 0)}
                </td>
              </tr>
            </tbody>
          </table>

          {/* 4. Units & Remarks */}
          <div className="flex flex-col gap-1">
            <table className="print-table print-text">
              <thead>
                <tr className="bg-gray-200">
                  <th className="text-left w-1/2">UNITS</th>
                  <th className="text-center">WVG PLANT</th>
                </tr>
              </thead>
              <tbody>
                <tr>
                  <td className="font-medium bg-gray-50 uppercase">TDSY</td>
                  <td className="text-center font-bold">{data?.plantUnitToday?.toLocaleString() || '0'}</td>
                </tr>
                <tr>
                  <td className="font-medium bg-gray-50 uppercase">UPDT</td>
                  <td className="text-center font-bold">{data?.plantUnitUpToDate?.toLocaleString() || '0'}</td>
                </tr>
              </tbody>
            </table>
            {data?.remarks && (
              <div className="border border-black p-0.5 print-text leading-tight">
                <span className="font-bold uppercase">Remarks:</span> {data.remarks}
              </div>
            )}
            {/* Non-total detention metrics like No of Power Failures */}
            {data?.majorDetentions.some(m => m.excludeFromTotal) && (
              <table className="print-table print-text mt-auto">
                <tbody>
                  {data.majorDetentions.filter(m => m.excludeFromTotal).map((m, i) => (
                    <tr key={`exc-${i}`} className="italic text-gray-700">
                      <td>{m.reason}</td>
                      <td className="text-right">{m.today}</td>
                      <td className="text-right">{m.upToDate}</td>
                    </tr>
                  ))}
                </tbody>
              </table>
            )}
          </div>
        </div>

        {/* Groups Grid - 3 Groups per row in landscape for vertical space optimization */}
        <div className="grid grid-cols-3 gap-x-1 gap-y-1">
          {data?.groups.map((group, idx) => (
            <div key={group.groupId || idx} className="grid grid-cols-2 gap-0.5 border border-black/20 p-0.5 relative">
              <div className="absolute top-[-4px] left-1 bg-white px-1 print-text font-bold z-10 border border-black leading-none">
                {group.groupName} ({group.loomRanges})
              </div>

              {/* Table 1: Shift Matrix */}
              <table className="print-table print-text mt-1.5">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="w-12"></th>
                    <th className="text-center">A</th>
                    <th className="text-center">B</th>
                    <th className="text-center">C</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-medium bg-gray-50">Total Mtrs</td>
                    <td className="text-right">{group.shiftA.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="text-right">{group.shiftB.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="text-right">{group.shiftC.production.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                  <tr>
                    <td className="font-medium bg-gray-50">Efficiency</td>
                    <td className="text-right">{group.shiftA.efficiency.toFixed(2)}</td>
                    <td className="text-right">{group.shiftB.efficiency.toFixed(2)}</td>
                    <td className="text-right">{group.shiftC.efficiency.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="font-medium bg-gray-50">Loss Eff</td>
                    <td className="text-right">{group.shiftA.lossEfficiency.toFixed(2)}</td>
                    <td className="text-right">{group.shiftB.lossEfficiency.toFixed(2)}</td>
                    <td className="text-right">{group.shiftC.lossEfficiency.toFixed(2)}</td>
                  </tr>
                  <tr className="bg-gray-100 font-bold">
                    <td>Total</td>
                    <td className="text-right">{group.shiftA.totalEfficiency.toFixed(2)}</td>
                    <td className="text-right">{group.shiftB.totalEfficiency.toFixed(2)}</td>
                    <td className="text-right">{group.shiftC.totalEfficiency.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>

              {/* Table 2: Group Summary Metrics */}
              <table className="print-table print-text mt-1.5">
                <thead>
                  <tr className="bg-gray-50">
                    <th className="text-left w-14">Metric</th>
                    <th className="text-right">Today</th>
                    <th className="text-right">Upto Date</th>
                  </tr>
                </thead>
                <tbody>
                  <tr>
                    <td className="font-medium">Total Mtr</td>
                    <td className="text-right font-bold">{group.totalMeters.today.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                    <td className="text-right">{group.totalMeters.upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Avg Effi</td>
                    <td className="text-right font-bold">{group.averageEfficiency.today.toFixed(2)}</td>
                    <td className="text-right">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Avg EPI</td>
                    <td className="text-right font-bold">{group.avgEPI.today.toFixed(2)}</td>
                    <td className="text-right">{group.avgEPI.upToDate.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Avg Pick</td>
                    <td className="text-right font-bold">{group.avgPick.today.toFixed(2)}</td>
                    <td className="text-right">{group.avgPick.upToDate.toFixed(2)}</td>
                  </tr>
                  <tr>
                    <td className="font-medium">Avg RPM</td>
                    <td className="text-right font-bold">{group.avgRPM.today.toFixed(2)}</td>
                    <td className="text-right">{group.avgRPM.upToDate.toFixed(2)}</td>
                  </tr>
                </tbody>
              </table>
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
      <div className="mb-3 flex flex-col sm:flex-row items-center justify-between gap-2">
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
          className="flex-1"
        />
        {!isPrintHub && (
          <div className="flex flex-wrap items-center gap-2">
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
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddGroup}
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