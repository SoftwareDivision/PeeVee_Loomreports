import { useState, useEffect } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { RefreshCw, Plus, Edit2, Save, X } from 'lucide-react';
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

export default function GroupWiseReport() {
  const [data, setData] = useState<GroupWiseReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  const [shift, setShift] = useState<string>('All');
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isDetentionOpen, setIsDetentionOpen] = useState(false);
  const [searchTerm, setSearchTerm] = useState('');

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

    exportToExcel({
      data: data.groups.map(g => ({
        groupName: g.groupName,
        range: g.loomRanges,
        todayProd: g.totalMeters.today,
        mtdProd: g.totalMeters.upToDate,
        todayEff: g.averageEfficiency.today,
        mtdEff: g.averageEfficiency.upToDate,
        avgEpi: g.avgEPI.today,
        avgPick: g.avgPick.today,
        avgRpm: g.avgRPM.today
      })),
      columns: [
        { key: 'groupName', header: 'Group' },
        { key: 'range', header: 'Range' },
        { key: 'todayProd', header: 'Total Meters (Today)' },
        { key: 'mtdProd', header: 'Total Meters (MTD)' },
        { key: 'todayEff', header: 'Avg Efficiency (Today)' },
        { key: 'mtdEff', header: 'Avg Efficiency (MTD)' },
        { key: 'avgEpi', header: 'Avg EPI' },
        { key: 'avgPick', header: 'Avg Pick' },
        { key: 'avgRpm', header: 'Avg RPM' },
      ],
      filename: `group-wise-report-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Group-wise Production',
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
        fetchData(); 
      }
      else toast.error('Failed to save remarks');
    } catch { 
      toast.error('Error saving remarks'); 
    }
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
        fetchData(); 
      }
      else toast.error('Failed to save plant units');
    } catch { 
      toast.error('Error saving plant units'); 
    }
  };

  // Format time from minutes to HH:MM
  const formatTime = (minutes: number): string => {
    const h = Math.floor(minutes / 60);
    const m = minutes % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  // Calculate total detention time
  const calculateTotalDetention = (key: 'today' | 'upToDate'): string => {
    if (!data?.majorDetentions) return '00:00';
    
    const totalMinutes = data.majorDetentions
      .filter(m => !m.excludeFromTotal)
      .reduce((acc, curr) => {
        const [h, m] = (curr[key] || "0:0").split(':').map(Number);
        return acc + (h || 0) * 60 + (m || 0);
      }, 0);
    
    return formatTime(totalMinutes);
  };

  // Format number with proper decimal places
  const formatNumber = (num: number, decimals: number = 1): string => {
    if (num === undefined || num === null) return '0';
    return num.toLocaleString(undefined, { 
      minimumFractionDigits: decimals, 
      maximumFractionDigits: decimals 
    });
  };

  // Format percentage
  const formatPercent = (num: number, decimals: number = 2): string => {
    if (num === undefined || num === null) return '0%';
    return num.toLocaleString(undefined, { 
      minimumFractionDigits: decimals, 
      maximumFractionDigits: decimals 
    }) + '%';
  };

  return (
    <ReportContainer
      title="Group-wise Production Report"
      description={`Production summary by Group • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : 'Custom Selection'}`}
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-4 flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          shift={shift}
          onShiftChange={setShift}
          onRefresh={fetchData}
          loading={loading}
          showShift={true}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search group or range..."
          className="flex-1 w-full"
        />
        <Button onClick={() => setIsAddOpen(true)} size="sm" className="whitespace-nowrap h-9 px-4 w-full sm:w-auto">
          <Plus className="h-4 w-4 mr-2" /> Add Group
        </Button>
      </div>

      {loading ? (
        <div className="p-12 text-center flex flex-col items-center justify-center border border-dashed rounded-lg bg-muted/5">
          <RefreshCw className="h-8 w-8 animate-spin text-primary mb-3" />
          <p className="text-muted-foreground font-medium">Loading report data...</p>
        </div>
      ) : !data || !data.groups.length ? (
        <div className="p-12 text-center border border-dashed rounded-lg bg-muted/20">
          <p className="text-muted-foreground font-medium text-base">No data available for the selected period</p>
          <p className="text-sm text-muted-foreground mt-2">Try adjusting the date filters or selecting a different shift.</p>
        </div>
      ) : (
        <>
          {/* Chart Section with Horizontal Scroll ONLY for graph */}
          {data?.groups && data.groups.length > 0 && (
            <div className="mb-5 w-full">
              <GlassCard className="p-3 sm:p-4">
                <h3 className="text-xs font-bold uppercase tracking-wider text-slate-500 mb-3">Production by Group & Shift</h3>
                <div className="overflow-x-auto pb-2 -mb-2">
                  <div className="min-w-[800px] lg:min-w-full h-[250px] sm:h-[280px] lg:h-[320px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
                        data={data.groups.map(g => ({
                          name: g.groupName.length > 12 ? g.groupName.substring(0, 10) + '...' : g.groupName,
                          fullName: g.groupName,
                          'Shift A': g.shiftA.production,
                          'Shift B': g.shiftB.production,
                          'Shift C': g.shiftC.production,
                        }))}
                        margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                      >
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                        <XAxis 
                          dataKey="name" 
                          stroke="hsl(var(--muted-foreground))" 
                          fontSize={11} 
                          tick={{ fontSize: 10 }}
                          interval={0}
                          angle={-15}
                          textAnchor="end"
                          height={60}
                        />
                        <YAxis 
                          stroke="hsl(var(--muted-foreground))" 
                          fontSize={11} 
                          tick={{ fontSize: 10 }}
                          tickFormatter={(value) => value.toLocaleString()}
                          width={60}
                        />
                        <Tooltip
                          contentStyle={{ 
                            backgroundColor: 'hsl(var(--card))', 
                            border: '1px solid hsl(var(--border))', 
                            borderRadius: 6,
                            fontSize: '12px',
                            padding: '8px'
                          }}
                          cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
                          formatter={(value: number) => [formatNumber(value, 1), 'Meters']}
                          labelFormatter={(label, payload) => {
                            if (payload && payload.length > 0) {
                              return payload[0]?.payload?.fullName || label;
                            }
                            return label;
                          }}
                        />
                        <Legend 
                          wrapperStyle={{ fontSize: '11px', paddingTop: '10px' }} 
                          iconSize={10}
                          height={36}
                        />
                        <Bar dataKey="Shift A" stackId="a" fill="#3b82f6" name="Shift A" />
                        <Bar dataKey="Shift B" stackId="a" fill="#f59e0b" name="Shift B" />
                        <Bar dataKey="Shift C" stackId="a" fill="#10b981" name="Shift C" />
                      </BarChart>
                    </ResponsiveContainer>
                  </div>
                </div>
              </GlassCard>
            </div>
          )}

          {/* Main Content - No scroll in tables */}
          <div className="flex flex-col lg:flex-row gap-4">
            {/* Groups Section */}
            <div className="w-full lg:w-3/4">
              <div className="space-y-4">
                {data?.groups
                  .filter(group =>
                    group.groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    group.loomRanges.toLowerCase().includes(searchTerm.toLowerCase())
                  )
                  .map((group, idx) => (
                    <div 
                      key={group.groupId || idx} 
                      className="border border-slate-200 dark:border-slate-700 rounded-lg overflow-hidden bg-white dark:bg-slate-900 shadow-sm hover:shadow-md transition-shadow"
                    >
                      {/* Group Header */}
                      <div className="bg-slate-50 dark:bg-slate-800 border-b border-slate-200 dark:border-slate-700 px-4 py-2 flex justify-between items-center">
                        <div className="font-semibold text-sm truncate pr-4">
                          {group.groupName} <span className="text-slate-500 font-normal text-xs">({group.loomRanges})</span>
                        </div>
                        <div className="flex items-center gap-3 text-xs font-medium text-slate-500">
                          <span className="w-16 text-right">Today</span>
                          <span className="w-16 text-right">MTD</span>
                        </div>
                      </div>

                      {/* Group Content - Fixed width tables, no scroll */}
                      <div className="flex flex-col sm:flex-row">
                        {/* Shift Matrix - Fixed widths */}
                        <div className="flex-1 border-b sm:border-b-0 sm:border-r border-slate-200 dark:border-slate-700">
                          <table className="w-full text-xs sm:text-sm table-fixed">
                            <colgroup>
                              <col className="w-24 sm:w-28" />
                              <col className="w-16 sm:w-20" />
                              <col className="w-16 sm:w-20" />
                              <col className="w-16 sm:w-20" />
                            </colgroup>
                            <thead>
                              <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                                <th className="p-2 text-left font-medium text-slate-600 dark:text-slate-300">Shift</th>
                                <th className="p-2 text-right font-medium text-slate-600 dark:text-slate-300">A</th>
                                <th className="p-2 text-right font-medium text-slate-600 dark:text-slate-300">B</th>
                                <th className="p-2 text-right font-medium text-slate-600 dark:text-slate-300">C</th>
                              </tr>
                            </thead>
                            <tbody>
                              <tr className="border-b border-slate-100 dark:border-slate-800">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Production</td>
                                <td className="p-2 text-right font-mono">{formatNumber(group.shiftA.production)}</td>
                                <td className="p-2 text-right font-mono">{formatNumber(group.shiftB.production)}</td>
                                <td className="p-2 text-right font-mono">{formatNumber(group.shiftC.production)}</td>
                              </tr>
                              <tr className="border-b border-slate-100 dark:border-slate-800">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Efficiency</td>
                                <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400">{formatPercent(group.shiftA.efficiency, 2)}</td>
                                <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400">{formatPercent(group.shiftB.efficiency, 2)}</td>
                                <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400">{formatPercent(group.shiftC.efficiency, 2)}</td>
                              </tr>
                              <tr className="border-b border-slate-100 dark:border-slate-800">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Loss Eff</td>
                                <td className="p-2 text-right font-mono text-orange-600 dark:text-orange-400">{formatPercent(group.shiftA.lossEfficiency, 2)}</td>
                                <td className="p-2 text-right font-mono text-orange-600 dark:text-orange-400">{formatPercent(group.shiftB.lossEfficiency, 2)}</td>
                                <td className="p-2 text-right font-mono text-orange-600 dark:text-orange-400">{formatPercent(group.shiftC.lossEfficiency, 2)}</td>
                              </tr>
                              <tr>
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Total</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatPercent(group.shiftA.totalEfficiency, 2)}</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatPercent(group.shiftB.totalEfficiency, 2)}</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatPercent(group.shiftC.totalEfficiency, 2)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>

                        {/* Totals Summary - Fixed widths */}
                        <div className="w-48 bg-slate-50/50 dark:bg-slate-800/20">
                          <table className="w-full text-xs sm:text-sm table-fixed">
                            <colgroup>
                              <col className="w-20" />
                              <col className="w-14" />
                              <col className="w-14" />
                            </colgroup>
                            <tbody>
                              <tr className="border-b border-slate-200 dark:border-slate-700">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Total Mtr</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatNumber(group.totalMeters.today)}</td>
                                <td className="p-2 text-right font-mono text-slate-500">{formatNumber(group.totalMeters.upToDate)}</td>
                              </tr>
                              <tr className="border-b border-slate-200 dark:border-slate-700">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Avg Effi</td>
                                <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400 font-semibold">{formatPercent(group.averageEfficiency.today, 2)}</td>
                                <td className="p-2 text-right font-mono text-slate-500">{formatPercent(group.averageEfficiency.upToDate, 2)}</td>
                              </tr>
                              <tr className="border-b border-slate-200 dark:border-slate-700">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Avg EPI</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatNumber(group.avgEPI.today, 2)}</td>
                                <td className="p-2 text-right font-mono text-slate-500">{formatNumber(group.avgEPI.upToDate, 2)}</td>
                              </tr>
                              <tr className="border-b border-slate-200 dark:border-slate-700">
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Avg Pick</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatNumber(group.avgPick.today, 2)}</td>
                                <td className="p-2 text-right font-mono text-slate-500">{formatNumber(group.avgPick.upToDate, 2)}</td>
                              </tr>
                              <tr>
                                <td className="p-2 font-medium text-slate-600 dark:text-slate-300">Avg RPM</td>
                                <td className="p-2 text-right font-mono font-semibold">{formatNumber(group.avgRPM.today, 2)}</td>
                                <td className="p-2 text-right font-mono text-slate-500">{formatNumber(group.avgRPM.upToDate, 2)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ))}

                {/* Remarks Section */}
                <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg overflow-hidden shadow-sm">
                  <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
                    <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Remarks</h3>
                    {!remarksEditing && (
                      <Button
                        variant="ghost"
                        size="sm"
                        onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}
                        className="h-7 px-2 text-xs"
                      >
                        <Edit2 className="h-3 w-3 mr-1" /> Edit
                      </Button>
                    )}
                  </div>
                  <div className="p-4">
                    {remarksEditing ? (
                      <div className="space-y-3">
                        <textarea
                          autoFocus
                          rows={3}
                          value={remarksDraft}
                          onChange={e => setRemarksDraft(e.target.value)}
                          className="w-full border border-slate-300 dark:border-slate-600 rounded-lg p-3 text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                          placeholder="Enter remarks for this shift..."
                        />
                        <div className="flex gap-2 justify-end">
                          <Button variant="outline" size="sm" onClick={() => setRemarksEditing(false)}>
                            <X className="h-3 w-3 mr-1" /> Cancel
                          </Button>
                          <Button size="sm" onClick={saveRemarks}>
                            <Save className="h-3 w-3 mr-1" /> Save
                          </Button>
                        </div>
                      </div>
                    ) : (
                      <div 
                        className="text-sm text-slate-600 dark:text-slate-300 min-h-[40px] cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 p-2 -m-2 rounded"
                        onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}
                      >
                        {data?.remarks ? (
                          <p className="whitespace-pre-wrap">{data.remarks}</p>
                        ) : (
                          <p className="italic text-slate-400">Click to add remarks…</p>
                        )}
                      </div>
                    )}
                  </div>
                </div>
              </div>
            </div>

            {/* Sidebar Summary - Fixed width tables, no scroll */}
            <div className="w-full lg:w-1/4 space-y-4">
              {/* Shift Summary */}
              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg overflow-hidden shadow-sm">
                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-200 dark:border-slate-700">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Shift Summary</h3>
                </div>
                <table className="w-full text-xs sm:text-sm table-fixed">
                  <colgroup>
                    <col className="w-16" />
                    <col className="w-20" />
                    <col className="w-20" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                      <th className="p-2 text-left font-medium">Shift</th>
                      <th className="p-2 text-right font-medium">Today</th>
                      <th className="p-2 text-right font-medium">MTD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {data?.shiftSummary.map(s => (
                      <tr key={s.shift} className="border-b border-slate-100 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="p-2 font-medium">Shift {s.shift}</td>
                        <td className="p-2 text-right">
                          <div className="font-mono">{formatNumber(s.production.today)}</div>
                          <div className="text-xs text-blue-600 dark:text-blue-400">{formatPercent(s.efficiency.today, 1)}</div>
                        </td>
                        <td className="p-2 text-right">
                          <div className="font-mono text-slate-500">{formatNumber(s.production.upToDate)}</div>
                          <div className="text-xs text-slate-400">{formatPercent(s.efficiency.upToDate, 1)}</div>
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-slate-50 dark:bg-slate-800/50 font-medium">
                      <td className="p-2">Total</td>
                      <td className="p-2 text-right">
                        <div className="font-mono font-semibold">
                          {formatNumber(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0)}
                        </div>
                        <div className="text-xs text-blue-600 dark:text-blue-400 font-semibold">
                          {formatPercent((data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) || 0) / (data?.shiftSummary.length || 1), 1)}
                        </div>
                      </td>
                      <td className="p-2 text-right">
                        <div className="font-mono text-slate-500">
                          {formatNumber(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0)}
                        </div>
                        <div className="text-xs text-slate-400">
                          {formatPercent((data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) || 0) / (data?.shiftSummary.length || 1), 1)}
                        </div>
                      </td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Plant Averages */}
              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg overflow-hidden shadow-sm">
                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-200 dark:border-slate-700">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Plant Averages</h3>
                </div>
                <table className="w-full text-xs sm:text-sm table-fixed">
                  <colgroup>
                    <col className="w-16" />
                    <col className="w-20" />
                    <col className="w-20" />
                  </colgroup>
                  <thead>
                    <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-700">
                      <th className="p-2 text-left font-medium">Metric</th>
                      <th className="p-2 text-right font-medium">Today</th>
                      <th className="p-2 text-right font-medium">MTD</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <td className="p-2 font-medium">Avg Pick</td>
                      <td className="p-2 text-right font-mono">{formatNumber(data?.plantAvg.avgPick.today || 0, 2)}</td>
                      <td className="p-2 text-right font-mono text-slate-500">{formatNumber(data?.plantAvg.avgPick.upToDate || 0, 2)}</td>
                    </tr>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <td className="p-2 font-medium">Avg EPI</td>
                      <td className="p-2 text-right font-mono">{formatNumber(data?.plantAvg.avgEPI.today || 0, 2)}</td>
                      <td className="p-2 text-right font-mono text-slate-500">{formatNumber(data?.plantAvg.avgEPI.upToDate || 0, 2)}</td>
                    </tr>
                    <tr className="border-b border-slate-100 dark:border-slate-800">
                      <td className="p-2 font-medium">Avg RPM</td>
                      <td className="p-2 text-right font-mono">{formatNumber(data?.plantAvg.avgRPM.today || 0, 2)}</td>
                      <td className="p-2 text-right font-mono text-slate-500">{formatNumber(data?.plantAvg.avgRPM.upToDate || 0, 2)}</td>
                    </tr>
                    <tr className="bg-slate-50 dark:bg-slate-800/50">
                      <td className="p-2 font-medium">Total Pick</td>
                      <td className="p-2 text-right font-mono font-semibold">{formatNumber(data?.plantAvg.totalPick.today || 0)}</td>
                      <td className="p-2 text-right font-mono text-slate-500">{formatNumber(data?.plantAvg.totalPick.upToDate || 0)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>

              {/* Plant Units */}
              <div className="border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-lg overflow-hidden shadow-sm">
                <div className="bg-slate-50 dark:bg-slate-800 px-4 py-2 border-b border-slate-200 dark:border-slate-700 flex justify-between items-center">
                  <h3 className="text-sm font-semibold text-slate-700 dark:text-slate-200">Plant Units</h3>
                  {!plantEditing && (
                    <Button
                      variant="ghost"
                      size="sm"
                      onClick={() => { 
                        setPlantTodayDraft(data?.plantUnitToday ?? 0); 
                        setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); 
                        setPlantEditing(true); 
                      }}
                      className="h-7 px-2 text-xs"
                    >
                      <Edit2 className="h-3 w-3 mr-1" /> Edit
                    </Button>
                  )}
                </div>
                <div className="p-3">
                  {plantEditing ? (
                    <div className="space-y-3">
                      <div className="grid grid-cols-2 gap-2">
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">Today</label>
                          <input
                            type="number"
                            value={plantTodayDraft}
                            onChange={e => setPlantTodayDraft(parseFloat(e.target.value) || 0)}
                            className="w-full border border-slate-300 dark:border-slate-600 rounded px-2 py-1.5 text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                          />
                        </div>
                        <div>
                          <label className="block text-xs text-slate-500 mb-1">MTD</label>
                          <input
                            type="number"
                            value={plantUpToDateDraft}
                            onChange={e => setPlantUpToDateDraft(parseFloat(e.target.value) || 0)}
                            className="w-full border border-slate-300 dark:border-slate-600 rounded px-2 py-1.5 text-sm bg-white dark:bg-slate-800 focus:outline-none focus:ring-2 focus:ring-blue-400"
                          />
                        </div>
                      </div>
                      <div className="flex gap-2 justify-end">
                        <Button variant="outline" size="sm" onClick={() => setPlantEditing(false)}>
                          Cancel
                        </Button>
                        <Button size="sm" onClick={savePlantUnits}>
                          Save
                        </Button>
                      </div>
                    </div>
                  ) : (
                    <div 
                      className="grid grid-cols-2 gap-2 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/50 p-2 -m-2 rounded"
                      onClick={() => { 
                        setPlantTodayDraft(data?.plantUnitToday ?? 0); 
                        setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); 
                        setPlantEditing(true); 
                      }}
                    >
                      <div>
                        <div className="text-xs text-slate-500 mb-1">Today</div>
                        <div className="text-lg font-semibold text-blue-600 dark:text-blue-400">
                          {data?.plantUnitToday?.toLocaleString() || '0'}
                        </div>
                      </div>
                      <div>
                        <div className="text-xs text-slate-500 mb-1">MTD</div>
                        <div className="text-lg font-semibold text-slate-500">
                          {data?.plantUnitUpToDate?.toLocaleString() || '0'}
                        </div>
                      </div>
                    </div>
                  )}
                </div>
              </div>

              {/* Major Detentions */}
              <div className="border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 rounded-lg overflow-hidden shadow-sm">
                <div className="bg-red-50 dark:bg-red-950 px-4 py-2 border-b border-red-200 dark:border-red-900 flex justify-between items-center">
                  <h3 className="text-sm font-semibold text-red-600 dark:text-red-400">Major Detentions</h3>
                  <Button
                    variant="ghost"
                    size="sm"
                    onClick={() => setIsDetentionOpen(true)}
                    className="h-7 px-2 text-xs text-red-600 dark:text-red-400 hover:text-red-700 dark:hover:text-red-300"
                  >
                    <Plus className="h-3 w-3 mr-1" /> Add
                  </Button>
                </div>
                <table className="w-full text-xs sm:text-sm table-fixed">
                  <colgroup>
                    <col className="w-24" />
                    <col className="w-14" />
                    <col className="w-14" />
                  </colgroup>
                  <thead>
                    <tr className="bg-red-50/50 dark:bg-red-950/30 border-b border-red-200 dark:border-red-900">
                      <th className="p-2 text-left font-medium">Reason</th>
                      <th className="p-2 text-right font-medium">Today</th>
                      <th className="p-2 text-right font-medium">MTD</th>
                    </tr>
                  </thead>
                  <tbody>
                    {/* Primary Reasons */}
                    {data?.majorDetentions.filter(m => !m.excludeFromTotal).map((m, i) => (
                      <tr key={i} className="border-b border-red-100 dark:border-red-900/50 hover:bg-red-50/50 dark:hover:bg-red-950/30">
                        <td className="p-2 font-medium truncate" title={m.reason}>{m.reason}</td>
                        <td className="p-2 text-right font-mono">{m.today}</td>
                        <td className="p-2 text-right font-mono text-slate-500">{m.upToDate}</td>
                      </tr>
                    ))}

                    {/* Total Row */}
                    {data?.majorDetentions && data.majorDetentions.length > 0 && (
                      <tr className="bg-red-50 dark:bg-red-950/30 font-semibold border-y border-red-200 dark:border-red-900">
                        <td className="p-2 pl-3">Total</td>
                        <td className="p-2 text-right font-mono text-red-600 dark:text-red-400">{calculateTotalDetention('today')}</td>
                        <td className="p-2 text-right font-mono text-slate-500">{calculateTotalDetention('upToDate')}</td>
                      </tr>
                    )}

                    {/* Special Reasons */}
                    {data?.majorDetentions.filter(m => m.excludeFromTotal).map((m, i) => (
                      <tr key={`exc-${i}`} className="border-b border-slate-100 dark:border-slate-800 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="p-2 font-medium italic text-slate-600 dark:text-slate-400 truncate" title={m.reason}>{m.reason}</td>
                        <td className="p-2 text-right font-mono">{m.today}</td>
                        <td className="p-2 text-right font-mono text-slate-500">{m.upToDate}</td>
                      </tr>
                    ))}

                    {(!data?.majorDetentions || data.majorDetentions.length === 0) && (
                      <tr>
                        <td colSpan={3} className="p-4 text-center text-slate-500 italic">
                          No detections recorded
                        </td>
                      </tr>
                    )}
                  </tbody>
                </table>
              </div>
            </div>
          </div>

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
        </>
      )}
    </ReportContainer>
  );
}