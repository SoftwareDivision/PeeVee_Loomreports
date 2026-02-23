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

    // Export using the utility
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

  return (
    <ReportContainer
      title="Group-wise Production Report"
      description={`Production summary by Group • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : 'Custom Selection'}`}
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-3 flex flex-col sm:flex-row items-center justify-between gap-2">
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
          searchPlaceholder="Search group..."
          className="flex-1"
        />
        <Button onClick={() => setIsAddOpen(true)} size="sm" className="whitespace-nowrap h-8">
          <Plus className="h-3 w-3 mr-1" /> Add Group
        </Button>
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
      ) : (
        <>
          {/* Chart Section with Horizontal Scroll */}
          {data?.groups && data.groups.length > 0 && (
            <div className="mb-4 w-full">
              <GlassCard className="p-2 sm:p-3">
                <h3 className="text-[11px] font-bold uppercase tracking-wider text-slate-500 mb-2">Production by Group & Shift</h3>
                <div className="overflow-x-auto pb-2 -mb-2">
                  <div className="min-w-[600px] lg:min-w-full h-[220px] sm:h-[260px] lg:h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                      <BarChart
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
                    </ResponsiveContainer>
                  </div>
                </div>
              </GlassCard>
            </div>
          )}

          {/* Main Content - Groups stacked vertically */}
          <div className="flex flex-col lg:flex-row gap-3">
            {/* Groups Section - Full width on mobile, 3/4 on desktop */}
            <div className="w-full lg:w-3/4">
              <div className="space-y-3">
                {data?.groups
                  .filter(group =>
                    group.groupName.toLowerCase().includes(searchTerm.toLowerCase()) ||
                    group.loomRanges.toLowerCase().includes(searchTerm.toLowerCase())
                  )
                  .map((group, idx) => (
                    <div key={group.groupId || idx} className="border border-slate-300 dark:border-slate-700 rounded-sm overflow-hidden bg-white dark:bg-slate-900 shadow-sm print:break-inside-avoid">
                      {/* Group Header */}
                      <div className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700 px-3 py-1 flex justify-between items-center">
                        <span className="font-bold text-[10px] truncate max-w-[120px] sm:max-w-[200px]">{group.groupName} ({group.loomRanges})</span>
                        <div className="grid grid-cols-2 gap-2 text-[9px] font-bold text-slate-500 uppercase tracking-tighter">
                          <span className="text-right pr-1">Today</span>
                          <span className="text-right">MTD</span>
                        </div>
                      </div>

                      <div className="flex flex-col sm:flex-row h-full">
                        {/* Left: Shift Matrix */}
                        <div className="flex-1 border-b sm:border-b-0 sm:border-r border-slate-300 dark:border-slate-700">
                          <div className="overflow-x-auto">
                            <table className="w-full text-[10px] border-collapse min-w-[200px]">
                              <thead>
                                <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-300 dark:border-slate-700">
                                  <th className="w-16"></th>
                                  <th className="p-1 border-r border-slate-300 dark:border-slate-700 text-center font-bold">A</th>
                                  <th className="p-1 border-r border-slate-300 dark:border-slate-700 text-center font-bold">B</th>
                                  <th className="p-1 text-center font-bold">C</th>
                                </tr>
                              </thead>
                              <tbody>
                                <tr className="border-b border-slate-200 dark:border-slate-800">
                                  <td className="px-1.5 py-0.5 font-bold bg-slate-50/50 dark:bg-slate-800/30 text-[9px]">Total Mtrs</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800">{group.shiftA.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800">{group.shiftB.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                  <td className="p-0.5 text-right">{group.shiftC.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                </tr>
                                <tr className="border-b border-slate-200 dark:border-slate-800">
                                  <td className="px-1.5 py-0.5 font-bold bg-slate-50/50 dark:bg-slate-800/30 text-[9px]">Efficiency</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800">{group.shiftA.efficiency.toFixed(2)}</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800">{group.shiftB.efficiency.toFixed(2)}</td>
                                  <td className="p-0.5 text-right">{group.shiftC.efficiency.toFixed(2)}</td>
                                </tr>
                                <tr className="border-b border-slate-200 dark:border-slate-800">
                                  <td className="px-1.5 py-0.5 font-bold bg-slate-50/50 dark:bg-slate-800/30 text-[9px]">Loss Eff</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800">{group.shiftA.lossEfficiency.toFixed(2)}</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800">{group.shiftB.lossEfficiency.toFixed(2)}</td>
                                  <td className="p-0.5 text-right">{group.shiftC.lossEfficiency.toFixed(2)}</td>
                                </tr>
                                <tr>
                                  <td className="px-1.5 py-0.5 font-bold bg-slate-50/50 dark:bg-slate-800/30 text-[9px]">Total</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800 font-semibold">{group.shiftA.totalEfficiency.toFixed(2)}</td>
                                  <td className="p-0.5 text-right border-r border-slate-200 dark:border-slate-800 font-semibold">{group.shiftB.totalEfficiency.toFixed(2)}</td>
                                  <td className="p-0.5 text-right font-semibold">{group.shiftC.totalEfficiency.toFixed(2)}</td>
                                </tr>
                              </tbody>
                            </table>
                          </div>
                        </div>

                        {/* Right: Totals/Averages Summary */}
                        <div className="w-full sm:w-[120px] bg-slate-50/30 dark:bg-slate-800/10">
                          <table className="w-full text-[10px]">
                            <tbody>
                              <tr className="border-b border-slate-200 dark:border-slate-800">
                                <td className="px-2 py-1 font-bold bg-slate-100/50 dark:bg-slate-800/50">Total Mtr</td>
                                <td className="p-1 text-right border-r border-slate-200 dark:border-slate-800 font-bold">{group.totalMeters.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                <td className="p-1 text-right font-bold text-slate-500">{group.totalMeters.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              </tr>
                              <tr className="border-b border-slate-200 dark:border-slate-800">
                                <td className="px-2 py-1 font-bold bg-slate-100/50 dark:bg-slate-800/50">Avg Effi</td>
                                <td className="p-1 text-right border-r border-slate-200 dark:border-slate-800 font-bold text-blue-600 dark:text-blue-400">{group.averageEfficiency.today.toFixed(2)}</td>
                                <td className="p-1 text-right font-bold text-slate-500">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                              </tr>
                              <tr className="border-b border-slate-200 dark:border-slate-800">
                                <td className="px-2 py-1 font-bold bg-slate-100/50 dark:bg-slate-800/50">Avg EPI</td>
                                <td className="p-1 text-right border-r border-slate-200 dark:border-slate-800 font-bold">{group.avgEPI.today.toFixed(2)}</td>
                                <td className="p-1 text-right font-bold text-slate-500">{group.avgEPI.upToDate.toFixed(2)}</td>
                              </tr>
                              <tr className="border-b border-slate-200 dark:border-slate-800">
                                <td className="px-2 py-1 font-bold bg-slate-100/50 dark:bg-slate-800/50">Avg Pick</td>
                                <td className="p-1 text-right border-r border-slate-200 dark:border-slate-800 font-bold">{group.avgPick.today.toFixed(2)}</td>
                                <td className="p-1 text-right font-bold text-slate-500">{group.avgPick.upToDate.toFixed(2)}</td>
                              </tr>
                              <tr>
                                <td className="px-2 py-1 font-bold bg-slate-100/50 dark:bg-slate-800/50">Avg RPM</td>
                                <td className="p-1 text-right border-r border-slate-200 dark:border-slate-800 font-bold">{group.avgRPM.today.toFixed(2)}</td>
                                <td className="p-1 text-right font-bold text-slate-500">{group.avgRPM.upToDate.toFixed(2)}</td>
                              </tr>
                            </tbody>
                          </table>
                        </div>
                      </div>
                    </div>
                  ))}

                {/* Remarks Table — click to edit */}
                <div className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-sm overflow-hidden shadow-sm">
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                        <th className="p-2 text-left font-bold uppercase tracking-wider text-[10px] text-slate-500">Remarks</th>
                        <th className="p-2 text-right">
                          {!remarksEditing && (
                            <button onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}
                              className="text-blue-500 hover:underline text-[10px] font-normal">Edit</button>
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr>
                        <td colSpan={2} className="p-3">
                          {remarksEditing ? (
                            <div className="flex flex-col gap-2">
                              <textarea
                                autoFocus
                                rows={3}
                                value={remarksDraft}
                                onChange={e => setRemarksDraft(e.target.value)}
                                className="w-full border border-slate-300 dark:border-slate-600 rounded p-2 text-xs bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-400"
                                placeholder="Enter remarks for this shift..."
                              />
                              <div className="flex gap-2 justify-end">
                                <button onClick={() => setRemarksEditing(false)} className="px-3 py-1 text-xs rounded border border-slate-300 hover:bg-slate-100">Cancel</button>
                                <button onClick={saveRemarks} className="px-3 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600">Save</button>
                              </div>
                            </div>
                          ) : (
                            <span className="italic text-slate-500 cursor-pointer" onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}>
                              {data?.remarks || 'Click to add remarks…'}
                            </span>
                          )}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            </div>

            {/* Sidebar Summary (Right Panel) */}
            <div className="w-full lg:w-1/4 space-y-3">
              {/* Shift Summary Table (Combined Production and Efficiency) */}
              <div className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-sm overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-full">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                        <th className="p-2 text-left w-12">Shift</th>
                        <th className="p-2 text-right">Today's<br />Prod</th>
                        <th className="p-2 text-right">Upto Date<br />Prod</th>
                        <th className="p-2 text-right">Today's<br />Effi</th>
                        <th className="p-2 text-right">Upto Date<br />Effi</th>
                      </tr>
                    </thead>
                    <tbody>
                      {data?.shiftSummary.map(s => (
                        <tr key={s.shift} className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="p-2 font-bold">{s.shift}</td>
                          <td className="p-2 text-right font-mono">{s.production.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                          <td className="p-2 text-right font-mono text-slate-500">{s.production.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                          <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400 font-bold">{s.efficiency.today.toFixed(2)}</td>
                          <td className="p-2 text-right font-mono text-slate-500">{s.efficiency.upToDate.toFixed(2)}</td>
                        </tr>
                      ))}
                      <tr className="bg-slate-50 dark:bg-slate-800/50 font-bold">
                        <td className="p-2">Total</td>
                        <td className="p-2 text-right font-mono">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="p-2 text-right font-mono">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                        <td className="p-2 text-right font-mono">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Plant Averages Table */}
              <div className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-sm overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-full">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                        <th className="p-2 text-left">Plant Avg</th>
                        <th className="p-2 text-right">Today</th>
                        <th className="p-2 text-right">Upto Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      <tr className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="p-2 font-bold">Avg Pick</td>
                        <td className="p-2 text-right font-mono">{data?.plantAvg.avgPick.today.toFixed(2)}</td>
                        <td className="p-2 text-right font-mono text-slate-500">{data?.plantAvg.avgPick.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="p-2 font-bold">Avg EPI</td>
                        <td className="p-2 text-right font-mono">{data?.plantAvg.avgEPI.today.toFixed(2)}</td>
                        <td className="p-2 text-right font-mono text-slate-500">{data?.plantAvg.avgEPI.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr className="border-b border-slate-200 dark:border-slate-800 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="p-2 font-bold">Avg RPM</td>
                        <td className="p-2 text-right font-mono">{data?.plantAvg.avgRPM.today.toFixed(2)}</td>
                        <td className="p-2 text-right font-mono text-slate-500">{data?.plantAvg.avgRPM.upToDate.toFixed(2)}</td>
                      </tr>
                      <tr className="hover:bg-slate-50 dark:hover:bg-slate-800/30">
                        <td className="p-2 font-bold bg-slate-50 dark:bg-slate-800/50">Total Pick</td>
                        <td className="p-2 text-right font-mono bg-slate-50 dark:bg-slate-800/50 font-bold">{data?.plantAvg.totalPick.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="p-2 text-right font-mono bg-slate-50 dark:bg-slate-800/50 font-bold text-slate-500">{data?.plantAvg.totalPick.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Plant Units Table — click to edit */}
              <div className="border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 rounded-sm overflow-hidden shadow-sm">
                <div className="overflow-x-auto">
                  <table className="w-full text-xs min-w-full border-collapse">
                    <thead>
                      <tr className="bg-slate-100 dark:bg-slate-800 border-b border-slate-300 dark:border-slate-700">
                        <th className="p-2 text-left">UNITS</th>
                        <th className="p-2 text-right">TDSY</th>
                        <th className="p-2 text-right">UPDT</th>
                        <th className="p-2 text-right w-8">
                          {!plantEditing && (
                            <button onClick={() => { setPlantTodayDraft(data?.plantUnitToday ?? 0); setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); setPlantEditing(true); }}
                              className="text-blue-500 hover:underline text-[10px] font-normal">Edit</button>
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody>
                      {plantEditing ? (
                        <>
                          <tr className="border-b border-slate-200 dark:border-slate-800">
                            <td className="p-2 font-bold">WVG PLANT</td>
                            <td className="p-1">
                              <input type="number" value={plantTodayDraft}
                                onChange={e => setPlantTodayDraft(parseFloat(e.target.value) || 0)}
                                className="w-full text-right border border-slate-300 rounded px-1 py-0.5 text-xs bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                            </td>
                            <td className="p-1">
                              <input type="number" value={plantUpToDateDraft}
                                onChange={e => setPlantUpToDateDraft(parseFloat(e.target.value) || 0)}
                                className="w-full text-right border border-slate-300 rounded px-1 py-0.5 text-xs bg-white dark:bg-slate-800 focus:outline-none focus:ring-1 focus:ring-blue-400" />
                            </td>
                            <td></td>
                          </tr>
                          <tr>
                            <td colSpan={4} className="p-2">
                              <div className="flex gap-2 justify-end">
                                <button onClick={() => setPlantEditing(false)} className="px-3 py-1 text-xs rounded border border-slate-300 hover:bg-slate-100">Cancel</button>
                                <button onClick={savePlantUnits} className="px-3 py-1 text-xs rounded bg-blue-500 text-white hover:bg-blue-600">Save</button>
                              </div>
                            </td>
                          </tr>
                        </>
                      ) : (
                        <tr className="border-b border-slate-200 dark:border-slate-800 cursor-pointer hover:bg-slate-50 dark:hover:bg-slate-800/30"
                          onClick={() => { setPlantTodayDraft(data?.plantUnitToday ?? 0); setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); setPlantEditing(true); }}>
                          <td className="p-2 font-bold">WVG PLANT</td>
                          <td className="p-2 text-right font-mono text-blue-600 dark:text-blue-400 font-bold">{data?.plantUnitToday?.toLocaleString() || '0'}</td>
                          <td className="p-2 text-right font-mono text-slate-500">{data?.plantUnitUpToDate?.toLocaleString() || '0'}</td>
                          <td></td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              {/* Major Detentions */}
              <div className="border border-red-200 dark:border-red-900 bg-white dark:bg-slate-900 rounded-sm overflow-hidden shadow-sm">
                <div
                  className="bg-red-50 dark:bg-red-950 p-2 border-b border-red-200 dark:border-red-900 cursor-pointer hover:bg-red-100 dark:hover:bg-red-900/50 transition-colors"
                  onClick={() => setIsDetentionOpen(true)}
                >
                  <h3 className="text-xs font-bold text-red-600 dark:text-red-400 flex items-center justify-between">
                    Major Detentions (HH:MM)
                    <Plus className="h-3 w-3" />
                  </h3>
                </div>
                <div className="overflow-x-auto">
                  <table className="w-full text-[10px] min-w-full">
                    <thead>
                      <tr className="bg-slate-50 dark:bg-slate-800/50 border-b border-slate-200 dark:border-slate-800">
                        <th className="p-1 text-left">Reason</th>
                        <th className="p-1 text-right">Today</th>
                        <th className="p-1 text-right">Upto Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {/* Primary Reasons (Calculated in Total) */}
                      {data?.majorDetentions.filter(m => !m.excludeFromTotal).map((m, i) => (
                        <tr key={i} className="border-b border-slate-100 dark:border-slate-900 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="p-1 font-medium">{m.reason}</td>
                          <td className="p-1 text-right font-mono">{m.today}</td>
                          <td className="p-1 text-right font-mono text-slate-500">{m.upToDate}</td>
                        </tr>
                      ))}

                      {/* Total Row */}
                      {data?.majorDetentions && data.majorDetentions.length > 0 && (() => {
                        const calculateTotal = (key: 'today' | 'upToDate') => {
                          const totalMinutes = data!.majorDetentions
                            .filter(m => !m.excludeFromTotal)
                            .reduce((acc, curr) => {
                              const [h, m] = (curr[key] || "0:0").split(':').map(Number);
                              return acc + (h || 0) * 60 + (m || 0);
                            }, 0);
                          const h = Math.floor(totalMinutes / 60);
                          const m = totalMinutes % 60;
                          return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
                        };

                        return (
                          <tr className="bg-red-50 dark:bg-red-950/30 font-bold border-y border-red-200 dark:border-red-900">
                            <td className="p-1 pl-2">Total</td>
                            <td className="p-1 text-right font-mono text-red-600 dark:text-red-400">{calculateTotal('today')}</td>
                            <td className="p-1 text-right font-mono text-slate-500">{calculateTotal('upToDate')}</td>
                          </tr>
                        );
                      })()}

                      {/* Special Reasons (Excluded from Total) */}
                      {data?.majorDetentions.filter(m => m.excludeFromTotal).map((m, i) => (
                        <tr key={`exc-${i}`} className="border-b border-slate-100 dark:border-slate-900 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="p-1 font-medium italic text-slate-600 dark:text-slate-400">{m.reason}</td>
                          <td className="p-1 text-right font-mono">{m.today}</td>
                          <td className="p-1 text-right font-mono text-slate-500">{m.upToDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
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