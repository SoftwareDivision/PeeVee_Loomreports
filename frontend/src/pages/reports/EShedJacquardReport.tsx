import { useState, useEffect } from 'react';
import { ReportProps } from '@/types/reports';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { GlassCard } from '@/components/ui/glass-card';
import { DateRange } from 'react-day-picker';
import { Loader2, ArrowLeft, ArrowRight, Plus, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { MajorDetentionForm } from '@/components/reports/forms/MajorDetentionForm';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LabelList
} from 'recharts';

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

interface DetentionMetric {
  reason: string;
  today: string;
  upToDate: string;
  excludeFromTotal?: boolean;
}

interface SortProductionItem {
  sortName: string;
  avgSpeed: number;
  todayMeters: number;
  upToDateMeters: number;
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
  detentions: DetentionMetric[];
  sortProduction: SortProductionItem[];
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

interface GroupWiseReportData {
  groups: GroupProductionDto[];
  shiftSummary: ShiftSummary[];
  plantAvg: PlantAvg;
  majorDetentions: DetentionMetric[];
  remarks?: string;
  plantUnitToday?: number;
  plantUnitUpToDate?: number;
}

const MIN_CHART_WIDTH = 800;

export default function EShedJacquardReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<GroupWiseReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(propDate || subDays(new Date(), 1));
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  // Filters
  const [shift, setShift] = useState<string>(propShift || 'All');

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);
  const [frameFilter, setFrameFilter] = useState('');
  const [sortFilter, setSortFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroupName, setSelectedGroupName] = useState<string | null>(null);

  const [isDetentionOpen, setIsDetentionOpen] = useState(false);
  const [remarksEditing, setRemarksEditing] = useState(false);
  const [remarksDraft, setRemarksDraft] = useState('');
  const [plantEditing, setPlantEditing] = useState(false);
  const [plantTodayDraft, setPlantTodayDraft] = useState<number>(0);
  const [plantUpToDateDraft, setPlantUpToDateDraft] = useState<number>(0);
  
  const formatMinsToTime = (minsStr: string) => {
    const mins = parseInt(minsStr, 10);
    if (isNaN(mins)) return minsStr;
    const h = Math.floor(mins / 60);
    const m = mins % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  const fetchData = async () => {
    setLoading(true);
    try {
      let url = `/api/Reports/e-shed-jacquard?`;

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
      if (frameFilter) url += `&frame=${frameFilter}`;
      if (sortFilter) url += `&sort=${sortFilter}`;

      const res = await api.get(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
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

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange, shift, frameFilter, sortFilter]);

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

  const handleExport = () => {
    if (!data?.groups?.length) return;

    // Flatten for export - maybe create separate sheets or one big list?
    // Let's simplified export for now
    exportToExcel({
      data: data.groups.map(g => ({
        groupName: g.groupName,
        loomCount: g.loomRanges,
        todayProd: g.totalMeters.today,
        mtdProd: g.totalMeters.upToDate,
        todayEff: g.averageEfficiency.today,
        mtdEff: g.averageEfficiency.upToDate,
      })),
      columns: [
        { key: 'groupName', header: 'Loom Type' },
        { key: 'loomCount', header: 'Looms' },
        { key: 'todayProd', header: 'Total Prod (Today)' },
        { key: 'mtdProd', header: 'Total Prod (MTD)' },
        { key: 'todayEff', header: 'Avg Eff (Today)' },
        { key: 'mtdEff', header: 'Avg Eff (MTD)' },
      ],
      filename: `eshed-jacquard-report-${format(date, 'yyyy-MM-dd')}`,
      sheetName: 'E-Shed & Jacquard',
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'E-Shed & Jacquard Production',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: shift !== 'All' ? { Shift: shift } : undefined
  });

  // Filter groups if search term exists
  const filteredGroups = data?.groups.filter(g =>
    searchTerm ? g.groupName.toLowerCase().includes(searchTerm.toLowerCase()) : true
  ) || [];

  return (
    <ReportContainer
      title="E-Shed & Jacquard Report"
      description={`Production summary by Loom Type • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : 'Custom Selection'}`}
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-6">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={isPrintHub ? undefined : setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          shift={shift}
          onShiftChange={setShift}
          onRefresh={fetchData}
          loading={loading}
          showShift={!isPrintHub}
          showSearch={!isPrintHub}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search Loom Type..."
          extraFilters={!isPrintHub ? (
            <div className="flex gap-2">
              <input
                placeholder="Frame No"
                value={frameFilter}
                onChange={e => setFrameFilter(e.target.value)}
                className="h-8 w-24 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
              <input
                placeholder="Sort No"
                value={sortFilter}
                onChange={e => setSortFilter(e.target.value)}
                className="h-8 w-24 rounded-md border border-input bg-background px-3 py-1 text-sm shadow-sm transition-colors placeholder:text-muted-foreground focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
              />
            </div>
          ) : null}
        />
      </div>

      <div className="space-y-8 no-print">
        {/* Top KPI Dashboard Row */}
        {data?.shiftSummary && data.shiftSummary.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-6">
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
                    {data.shiftSummary.map(s => (
                      <tr key={s.shift} className="hover:bg-muted/5 transition-colors">
                        <td className="px-2 py-2 font-bold text-foreground bg-muted/5 text-center">{s.shift}</td>
                        <td className="px-2 py-2 text-right font-mono text-emerald-600 dark:text-emerald-500 font-medium">{s.production.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="px-2 py-2 text-right font-mono text-muted-foreground">{s.production.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="px-2 py-2 text-right font-mono text-blue-600 dark:text-blue-400 font-bold">{s.efficiency.today.toFixed(2)}</td>
                        <td className="px-2 py-2 text-right font-mono text-muted-foreground">{s.efficiency.upToDate.toFixed(2)}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/10 font-bold border-t-2 border-border/30">
                      <td className="px-2 py-2 text-foreground text-center">Total</td>
                      <td className="px-2 py-2 text-right font-mono text-emerald-600 dark:text-emerald-500">{(data.shiftSummary.reduce((acc, s) => acc + s.production.today, 0)).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      <td className="px-2 py-2 text-right font-mono text-foreground">{(data.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0)).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      <td className="px-2 py-2 text-right font-mono text-blue-600 dark:text-blue-400">{(data.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data.shiftSummary.length || 1)).toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-foreground">{(data.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data.shiftSummary.length || 1)).toFixed(2)}</td>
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
                      <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg?.avgPick.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg?.avgPick.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr className="hover:bg-muted/5 transition-colors">
                      <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg EPI</td>
                      <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg?.avgEPI.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg?.avgEPI.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr className="hover:bg-muted/5 transition-colors">
                      <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg RPM</td>
                      <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg?.avgRPM.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg?.avgRPM.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-muted/10 border-t-2 border-border/30">
                      <td className="px-3 py-2 font-bold text-foreground border-r border-border/30">Total Pick</td>
                      <td className="px-2 py-2 text-right font-mono font-bold text-primary">{data?.plantAvg?.totalPick.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      <td className="px-2 py-2 text-right font-mono font-medium text-muted-foreground">{data?.plantAvg?.totalPick.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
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
                                onChange={e => setPlantTodayDraft(parseFloat(e.target.value) || 0)}
                                className="w-full text-right border border-border/60 rounded px-1 min-w-[60px] py-1 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-primary/50" />
                            </td>
                            <td className="px-1 py-1">
                              <input type="number" value={plantUpToDateDraft}
                                onChange={e => setPlantUpToDateDraft(parseFloat(e.target.value) || 0)}
                                className="w-full text-right border border-border/60 rounded px-1 min-w-[60px] py-1 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-primary/50" />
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

              {/* Loom Wise Details Card */}
              <div
                className="group relative border border-primary/20 bg-gradient-to-br from-primary/5 to-primary/10 rounded-xl p-4 cursor-pointer hover:border-primary/40 hover:shadow-lg transition-all"
                onClick={() => window.location.href = '/reports/loom-program'}
              >
                <div className="flex justify-between items-center mb-2">
                  <h3 className="font-bold text-sm text-primary group-hover:underline">Loom Wise Report</h3>
                  <ArrowRight className="h-4 w-4 text-primary transform group-hover:translate-x-1 transition-transform" />
                </div>
                <p className="text-[10px] text-muted-foreground">Click to view detailed production status, RPM, and efficiency for every loom individually.</p>
              </div>
            </div>
          </div>
        )}
        {!selectedGroupName && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-6">
            {filteredGroups.map((group, idx) => (
              <GlassCard
                key={idx}
                className="p-5 overflow-hidden border border-slate-300 dark:border-slate-700 shadow-sm transition-all hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer group flex flex-col justify-between"
                onClick={() => setSelectedGroupName(group.groupName)}
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="font-bold text-xl text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{group.groupName}</h3>
                    <span className="text-xs font-semibold px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded-md text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {group.loomRanges}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="p-3 rounded-lg bg-blue-50/50 dark:bg-blue-900/20 border border-blue-100/50 dark:border-blue-800/30">
                      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Efficiency</div>
                      <div className="font-bold text-lg text-blue-700 dark:text-blue-400">
                        {group.averageEfficiency.today.toFixed(1)}% <span className="text-xs font-normal text-slate-400">/ {group.averageEfficiency.upToDate.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-900/20 border border-emerald-100/50 dark:border-emerald-800/30">
                      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Production (m)</div>
                      <div className="font-bold text-lg text-emerald-700 dark:text-emerald-400">
                        {(group.totalMeters.today / 1000).toFixed(1)}k <span className="text-xs font-normal text-slate-400">/ {(group.totalMeters.upToDate / 1000).toFixed(1)}k</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end items-center text-sm font-medium text-blue-600 dark:text-blue-400 opacity-80 group-hover:opacity-100 transition-opacity">
                  View Detailed Report <ArrowRight className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        {selectedGroupName && (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-300">
            <button
              onClick={() => setSelectedGroupName(null)}
              className="flex items-center text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors bg-white dark:bg-slate-800 px-4 py-2 rounded-md shadow-sm border border-slate-200 dark:border-slate-700"
            >
              <ArrowLeft className="w-4 h-4 mr-2" />
              Back to All Loom Types
            </button>

            {filteredGroups.filter(g => g.groupName === selectedGroupName).map((group, idx) => (
              <GlassCard key={idx} className="p-0 overflow-hidden border border-slate-300 dark:border-slate-700 shadow-sm">
                {/* Header */}
                <div className="bg-slate-100 dark:bg-slate-800 px-4 py-3 border-b border-slate-300 dark:border-slate-700 flex justify-between items-center">
                  <h3 className="font-bold text-lg text-slate-800 dark:text-slate-100">{group.groupName}</h3>
                  <span className="text-sm font-medium px-3 py-1 bg-white dark:bg-slate-700 rounded-full border border-slate-200 dark:border-slate-600 shadow-sm">
                    {group.loomRanges}
                  </span>
                </div>

                <div className="p-4 grid grid-cols-1 lg:grid-cols-2 gap-6">

                  {/* Left Column: Shift Wise & Detentions */}
                  <div className="space-y-6">
                    {/* Shift Wise Table */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-sm overflow-hidden">
                      <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm">
                        Shift Summary
                      </div>
                      <table className="w-full text-xs">
                        <thead>
                          <tr className="bg-slate-50/50 dark:bg-slate-800/30 border-b border-slate-200 dark:border-slate-800">
                            <th className="p-2 text-left w-20">Metric</th>
                            <th className="p-2 text-right border-l border-slate-200 dark:border-slate-800">Shift A</th>
                            <th className="p-2 text-right border-l border-slate-200 dark:border-slate-800">Shift B</th>
                            <th className="p-2 text-right border-l border-slate-200 dark:border-slate-800">Shift C</th>
                          </tr>
                        </thead>
                        <tbody>
                          <tr className="border-b border-slate-100 dark:border-slate-800/50">
                            <td className="p-2 font-medium">Production</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftA.production.toLocaleString()}</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftB.production.toLocaleString()}</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftC.production.toLocaleString()}</td>
                          </tr>
                          <tr className="border-b border-slate-100 dark:border-slate-800/50">
                            <td className="p-2 font-medium">Efficiency</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftA.efficiency.toFixed(1)}%</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftB.efficiency.toFixed(1)}%</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftC.efficiency.toFixed(1)}%</td>
                          </tr>
                          <tr className="border-b border-slate-100 dark:border-slate-800/50">
                            <td className="p-2 font-medium">Loss Eff</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftA.lossEfficiency.toFixed(1)}%</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftB.lossEfficiency.toFixed(1)}%</td>
                            <td className="p-2 text-right border-l border-slate-100 dark:border-slate-800/50">{group.shiftC.lossEfficiency.toFixed(1)}%</td>
                          </tr>
                          <tr className="bg-slate-50/30 dark:bg-slate-800/20 font-semibold">
                            <td className="p-2">Total Eff</td>
                            <td className="p-2 text-right border-l border-slate-200 dark:border-slate-800">{group.shiftA.totalEfficiency.toFixed(1)}%</td>
                            <td className="p-2 text-right border-l border-slate-200 dark:border-slate-800">{group.shiftB.totalEfficiency.toFixed(1)}%</td>
                            <td className="p-2 text-right border-l border-slate-200 dark:border-slate-800">{group.shiftC.totalEfficiency.toFixed(1)}%</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>

                    {/* Major Detentions */}
                    <div className="border border-rose-200/60 dark:border-rose-900/40 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
                      <div
                        className="bg-rose-50 dark:bg-rose-950/50 px-3 py-2 border-b border-rose-200/60 dark:border-rose-900/40 cursor-pointer hover:bg-rose-100/50 transition-colors flex items-center justify-between"
                        onClick={() => setIsDetentionOpen(true)}
                      >
                        <span className="text-sm font-bold text-rose-600 dark:text-rose-400">Major Detentions</span>
                        <div className="flex items-center gap-1.5">
                          <span className="text-[10px] opacity-80 font-bold text-rose-600/80">(Min.)</span>
                          <Plus className="h-4 w-4 text-rose-500 opacity-70" />
                        </div>
                      </div>
                      <table className="w-full text-[11px] sm:text-xs">
                        <thead>
                          <tr className="bg-rose-50/30 dark:bg-rose-900/10 border-b border-rose-100 dark:border-rose-800/50">
                            <th className="px-3 py-1.5 text-left font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Reason</th>
                            <th className="px-3 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today</th>
                            <th className="px-3 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">UpTo Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-border/20">
                          {group.detentions?.filter(m => !m.excludeFromTotal).map((d, i) => (
                            <tr key={i} className="hover:bg-muted/5 transition-colors">
                              <td className="px-3 py-2 font-medium text-foreground">{d.reason}</td>
                              <td className="px-3 py-2 text-right font-mono text-rose-600 dark:text-rose-400">{formatMinsToTime(d.today)}</td>
                              <td className="px-3 py-2 text-right font-mono text-slate-500">{formatMinsToTime(d.upToDate)}</td>
                            </tr>
                          ))}

                          {/* Total Row */}
                          {group.detentions && group.detentions.length > 0 && (() => {
                            const calculateTotal = (key: 'today' | 'upToDate') => {
                              const totalMinutes = group.detentions
                                .filter(m => !m.excludeFromTotal)
                                .reduce((acc, curr) => {
                                  const val = parseInt(curr[key] || "0", 10);
                                  return acc + (isNaN(val) ? 0 : val);
                                }, 0);
                              return formatMinsToTime(totalMinutes.toString());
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
                          {group.detentions?.filter(m => m.excludeFromTotal).map((m, i) => (
                            <tr key={`exc-${i}`} className="hover:bg-muted/5 transition-colors">
                              <td className="px-3 py-1.5 font-medium italic text-muted-foreground">{m.reason}</td>
                              <td className="px-3 py-1.5 text-right font-mono text-muted-foreground">{m.today}</td>
                              <td className="px-3 py-1.5 text-right font-mono text-muted-foreground/70">{m.upToDate}</td>
                            </tr>
                          ))}

                          {!group.detentions?.length && (
                            <tr><td colSpan={3} className="p-4 text-center text-slate-400">No detention data</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                  {/* Right Column: Summary & Sort Wise */}
                  <div className="space-y-6">
                    {/* Overall Summary */}
                    <div className="border border-blue-200 dark:border-blue-900 rounded-sm overflow-hidden bg-blue-50/10 dark:bg-blue-950/10">
                      <div className="bg-blue-50 dark:bg-blue-950/50 px-3 py-2 border-b border-blue-200 dark:border-blue-900 font-semibold text-sm text-blue-700 dark:text-blue-400">
                        Performance Summary
                      </div>
                      <div className="grid grid-cols-2 gap-px text-xs bg-blue-100 dark:bg-blue-900/50">
                        <div className="p-3 bg-blue-50/50 dark:bg-blue-950/50 flex flex-col justify-center">
                          <div className="text-slate-500 mb-1 font-medium">Total Production</div>
                          <div className="font-bold text-sm">
                            {group.totalMeters.today.toLocaleString()} <span className="text-[10px] font-normal text-slate-400 block sm:inline sm:ml-1">Today</span>
                          </div>
                          <div className="font-bold text-sm text-slate-600 dark:text-slate-400 mt-1">
                            {group.totalMeters.upToDate.toLocaleString()} <span className="text-[10px] font-normal text-slate-400 block sm:inline sm:ml-1">UpToDate</span>
                          </div>
                        </div>
                        <div className="p-3 bg-blue-50/50 dark:bg-blue-950/50 flex flex-col justify-center">
                          <div className="text-slate-500 mb-1 font-medium">Avg Efficiency</div>
                          <div className="font-bold text-sm text-blue-600 dark:text-blue-400">
                            {group.averageEfficiency.today.toFixed(1)}% <span className="text-[10px] font-normal text-slate-400 block sm:inline sm:ml-1">Today</span>
                          </div>
                          <div className="font-bold text-sm text-blue-600/70 dark:text-blue-400/70 mt-1">
                            {group.averageEfficiency.upToDate.toFixed(1)}% <span className="text-[10px] font-normal text-slate-400 block sm:inline sm:ml-1">UpToDate</span>
                          </div>
                        </div>
                        <div className="p-3 bg-blue-50/50 dark:bg-blue-950/50 flex flex-col justify-center">
                          <div className="text-slate-500 mb-1 font-medium">Avg RPM</div>
                          <div className="font-bold">
                            {group.avgRPM.today.toFixed(0)} <span className="text-[10px] font-normal text-slate-400">Today</span>
                          </div>
                          <div className="font-bold text-slate-600 dark:text-slate-400 mt-1">
                            {group.avgRPM.upToDate.toFixed(0)} <span className="text-[10px] font-normal text-slate-400">UpToDate</span>
                          </div>
                        </div>
                        <div className="p-3 bg-blue-50/50 dark:bg-blue-950/50 flex flex-col justify-center">
                          <div className="text-slate-500 mb-1 font-medium">Avg EPI / Pick</div>
                          <div className="font-bold">
                            {group.avgEPI.today.toFixed(1)} / {group.avgPick.today.toFixed(1)} <span className="text-[10px] font-normal text-slate-400">Today</span>
                          </div>
                        </div>
                      </div>
                    </div>

                    {/* Sort Wise Production */}
                    <div className="border border-slate-200 dark:border-slate-800 rounded-sm overflow-hidden max-h-[400px] overflow-y-auto">
                      <div className="bg-slate-50 dark:bg-slate-800/50 px-3 py-2 border-b border-slate-200 dark:border-slate-800 font-semibold text-sm sticky top-0">
                        Sort Wise Production
                      </div>
                      <table className="w-full text-xs">
                        <thead className="sticky top-[37px] bg-slate-50 dark:bg-slate-800 z-10 shadow-sm">
                          <tr className="border-b border-slate-200 dark:border-slate-800 text-xs">
                            <th className="p-2 text-left">Sort No</th>
                            <th className="p-2 text-right">Avg Speed</th>
                            <th className="p-2 text-right">Today Mtr</th>
                            <th className="p-2 text-right">UpTo Date</th>
                          </tr>
                        </thead>
                        <tbody>
                          {group.sortProduction?.map((s, i) => (
                            <tr key={i} className="border-b border-slate-100 dark:border-slate-800/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                              <td className="p-2 font-medium">{s.sortName}</td>
                              <td className="p-2 text-right">{s.avgSpeed}</td>
                              <td className="p-2 text-right font-mono font-semibold text-emerald-600 dark:text-emerald-400">{s.todayMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              <td className="p-2 text-right font-mono text-slate-500">{s.upToDateMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                            </tr>
                          ))}
                          {group.sortProduction && group.sortProduction.length > 0 && (
                            <tr className="bg-slate-100 dark:bg-slate-800/60 font-bold border-t border-slate-200 dark:border-slate-700">
                              <td className="p-2 text-left" colSpan={2}>Total</td>
                              <td className="p-2 text-right font-mono text-emerald-700 dark:text-emerald-400">
                                {group.sortProduction.reduce((acc, s) => acc + s.todayMeters, 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}
                              </td>
                              <td className="p-2 text-right font-mono text-slate-600 dark:text-slate-400">
                                {group.sortProduction.reduce((acc, s) => acc + s.upToDateMeters, 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}
                              </td>
                            </tr>
                          )}
                          {!group.sortProduction?.length && (
                            <tr><td colSpan={4} className="p-4 text-center text-slate-400">No sort data</td></tr>
                          )}
                        </tbody>
                      </table>
                    </div>
                  </div>

                </div>
              </GlassCard>
            ))}
          </div>
        )}

        {!loading && (!data?.groups || data.groups.length === 0) && (
          <div className="text-center p-8 border border-dashed rounded-lg bg-muted/20">
            <p className="text-muted-foreground font-medium">No data found for the selected filters.</p>
            <p className="text-xs text-muted-foreground mt-1">Try adjusting the filters or selecting a different date.</p>
          </div>
        )}
      </div>

      {/* PRINT VIEW - Compact Layout */}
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

        {/* Global Summaries Row - 3 Columns */}
        <div className="grid grid-cols-3 gap-1 mb-2">
          {/* 1. Shift Summary */}
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left w-6">Shift</th>
                <th className="text-right">Today's Prod</th>
                <th className="text-right">Upto Date Prod</th>
                <th className="text-right">Today's Effi</th>
                <th className="text-right">Upto Dt Effi</th>
              </tr>
            </thead>
            <tbody>
              {data?.shiftSummary.map(s => (
                <tr key={s.shift}>
                  <td className="font-bold text-center bg-gray-50">{s.shift}</td>
                  <td className="text-right">{s.production.today.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right">{s.production.upToDate.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right font-bold">{s.efficiency.today.toFixed(2)}</td>
                  <td className="text-right">{s.efficiency.upToDate.toFixed(2)}</td>
                </tr>
              ))}
              {data?.shiftSummary && data.shiftSummary.length > 0 && (
                <tr className="bg-gray-100 font-bold">
                  <td className="text-center">Total</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                </tr>
              )}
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
                <td className="text-right font-bold">{data?.plantAvg?.avgPick.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg?.avgPick.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg EPI</td>
                <td className="text-right font-bold">{data?.plantAvg?.avgEPI.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg?.avgEPI.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg RPM</td>
                <td className="text-right font-bold">{data?.plantAvg?.avgRPM.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg?.avgRPM.upToDate.toFixed(2)}</td>
              </tr>
              <tr className="bg-gray-100 font-bold">
                <td>Total Pick</td>
                <td className="text-right">{data?.plantAvg?.totalPick.today.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                <td className="text-right">{data?.plantAvg?.totalPick.upToDate.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
              </tr>
            </tbody>
          </table>

          {/* 3. Units & Remarks */}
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
              <div className="border border-black p-0.5 print-text leading-tight w-full mt-auto">
                <span className="font-bold uppercase">Remarks:</span> {data.remarks}
              </div>
            )}
          </div>
        </div>

        {/* Groups Grid - 1 Group per row sequentially */}
        <div className="flex flex-col gap-4 mt-2">
          {filteredGroups.map((group, idx) => (
            <div key={idx} className="border border-black/20 p-2 relative">
              <div className="absolute top-[-10px] left-2 bg-white px-2 print-text font-bold z-10 border border-black text-sm">
                {group.groupName} ({group.loomRanges})
              </div>

              {/* 4 Tables side-by-side within the group for optimal landscape packing */}
              <div className="flex flex-row flex-wrap items-start gap-4 mt-2 w-full">
                {/* Table 1: Shift Matrix */}
                <table className="print-table print-text self-start min-w-[150px] max-w-fit">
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
                      <td className="font-medium bg-gray-50">Prod.</td>
                      <td className="text-right">{group.shiftA.production.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                      <td className="text-right">{group.shiftB.production.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                      <td className="text-right">{group.shiftC.production.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                    </tr>
                    <tr>
                      <td className="font-medium bg-gray-50">Effi.</td>
                      <td className="text-right">{group.shiftA.efficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftB.efficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftC.efficiency.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium bg-gray-50">Loss Eff</td>
                      <td className="text-right">{group.shiftA.lossEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftB.lossEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftC.lossEfficiency.toFixed(1)}</td>
                    </tr>
                    <tr className="bg-gray-100 font-bold">
                      <td>Total</td>
                      <td className="text-right">{group.shiftA.totalEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftB.totalEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftC.totalEfficiency.toFixed(1)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Table 2: Group Summary Metrics */}
                <table className="print-table print-text self-start min-w-[150px] max-w-fit">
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
                      <td className="text-right font-bold">{group.totalMeters.today.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                      <td className="text-right">{group.totalMeters.upToDate.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg Effi</td>
                      <td className="text-right font-bold">{group.averageEfficiency.today.toFixed(1)}</td>
                      <td className="text-right">{group.averageEfficiency.upToDate.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg EPI</td>
                      <td className="text-right font-bold">{group.avgEPI.today.toFixed(1)}</td>
                      <td className="text-right">{group.avgEPI.upToDate.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg Pick</td>
                      <td className="text-right font-bold">{group.avgPick.today.toFixed(1)}</td>
                      <td className="text-right">{group.avgPick.upToDate.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg RPM</td>
                      <td className="text-right font-bold">{group.avgRPM.today.toFixed(0)}</td>
                      <td className="text-right">{group.avgRPM.upToDate.toFixed(0)}</td>
                    </tr>
                  </tbody>
                </table>

                {/* Table 3: Sort Wise Production */}
                {group.sortProduction && group.sortProduction.length > 0 && (() => {
                  const ROWS_PER_COL = 10;
                  const chunks: any[][] = [];
                  for (let i = 0; i < group.sortProduction.length; i += ROWS_PER_COL) {
                    chunks.push(group.sortProduction.slice(i, i + ROWS_PER_COL));
                  }
                  
                  return (
                    <div className="w-full">
                      <table className="print-table print-text self-start mt-2">
                        <thead>
                          <tr className="bg-gray-50">
                            {chunks.map((_, chunkIdx) => [
                              <th key={`th1-${chunkIdx}`} className="text-left w-24 overflow-hidden text-ellipsis whitespace-nowrap">Sort</th>,
                              <th key={`th2-${chunkIdx}`} className="text-right">Spd</th>,
                              <th key={`th3-${chunkIdx}`} className="text-right">Tdy</th>,
                              <th key={`th4-${chunkIdx}`} className="text-right">UPDT</th>
                            ])}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: Math.min(ROWS_PER_COL, Math.max(...chunks.map(c => c.length))) }).map((_, rowIdx) => (
                            <tr key={`tr-${rowIdx}`}>
                              {chunks.map((chunk, chunkIdx) => {
                                const s = chunk[rowIdx];
                                if (s) {
                                  return [
                                    <td key={`td1-${chunkIdx}-${rowIdx}`} className="w-24 max-w-[96px] overflow-hidden text-ellipsis whitespace-nowrap" title={s.sortName}>{s.sortName}</td>,
                                    <td key={`td2-${chunkIdx}-${rowIdx}`} className="text-right">{s.avgSpeed}</td>,
                                    <td key={`td3-${chunkIdx}-${rowIdx}`} className="text-right font-bold">{s.todayMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>,
                                    <td key={`td4-${chunkIdx}-${rowIdx}`} className="text-right">{s.upToDateMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                  ];
                                } else {
                                  return [
                                    <td key={`tde1-${chunkIdx}-${rowIdx}`}></td>,
                                    <td key={`tde2-${chunkIdx}-${rowIdx}`}></td>,
                                    <td key={`tde3-${chunkIdx}-${rowIdx}`}></td>,
                                    <td key={`tde4-${chunkIdx}-${rowIdx}`}></td>
                                  ];
                                }
                              })}
                            </tr>
                          ))}
                          <tr className="bg-gray-100 font-bold">
                            {chunks.map((_, chunkIdx) => {
                              if (chunkIdx === chunks.length - 1) {
                                return [
                                  <td key={`total1-${chunkIdx}`} colSpan={2}>Total</td>,
                                  <td key={`total2-${chunkIdx}`} className="text-right">{group.sortProduction.reduce((acc, s) => acc + s.todayMeters, 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>,
                                  <td key={`total3-${chunkIdx}`} className="text-right">{group.sortProduction.reduce((acc, s) => acc + s.upToDateMeters, 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                ];
                              } else {
                                return [
                                  <td key={`totale1-${chunkIdx}`} colSpan={4}></td>
                                ];
                              }
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* Table 4: Major Detentions */}
                {group.detentions && group.detentions.length > 0 && (
                  <table className="print-table print-text self-start min-w-[150px] max-w-fit">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="text-left">Reason</th>
                        <th className="text-right">Tdy</th>
                        <th className="text-right">UPDT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.detentions.filter(m => !m.excludeFromTotal).map((d, i) => (
                        <tr key={i}>
                          <td>{d.reason}</td>
                          <td className="text-right">{formatMinsToTime(d.today)}</td>
                          <td className="text-right">{formatMinsToTime(d.upToDate)}</td>
                        </tr>
                      ))}
                      {group.detentions.some(m => !m.excludeFromTotal) && (
                        <tr className="bg-gray-100 font-bold">
                          <td>Total</td>
                          <td className="text-right">{(() => {
                            const total = group.detentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.today || "0", 10)), 0);
                            return formatMinsToTime(total.toString());
                          })()}</td>
                          <td className="text-right">{(() => {
                            const total = group.detentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.upToDate || "0", 10)), 0);
                            return formatMinsToTime(total.toString());
                          })()}</td>
                        </tr>
                      )}
                      {group.detentions.filter(m => m.excludeFromTotal).map((m, i) => (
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
          ))}
        </div>
      </div>

      <MajorDetentionForm
        isOpen={isDetentionOpen}
        onClose={() => setIsDetentionOpen(false)}
        defaultDate={date}
        onSuccess={fetchData}
        mode="loomType"
        loomTypes={data?.groups?.map(g => g.groupName) || []}
      />
    </ReportContainer>
  );
}
