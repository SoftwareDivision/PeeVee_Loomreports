import { useState, useEffect } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { GlassCard } from '@/components/ui/glass-card';
import { DateRange } from 'react-day-picker';
import { Loader2 } from 'lucide-react';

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
}

export default function EShedJacquardReport() {
  const [data, setData] = useState<GroupWiseReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  // Filters
  const [shift, setShift] = useState<string>('All');
  const [frameFilter, setFrameFilter] = useState('');
  const [sortFilter, setSortFilter] = useState('');
  const [searchTerm, setSearchTerm] = useState('');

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
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search Loom Type..."
          extraFilters={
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
          }
        />
      </div>

      <div className="space-y-8">
        {filteredGroups.map((group, idx) => (
          <GlassCard key={idx} className="p-0 overflow-hidden border border-slate-300 dark:border-slate-700 shadow-sm print:break-inside-avoid">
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
                <div className="border border-red-200 dark:border-red-900 rounded-sm overflow-hidden">
                  <div className="bg-red-50 dark:bg-red-950/50 px-3 py-2 border-b border-red-200 dark:border-red-900 font-semibold text-sm text-red-700 dark:text-red-400">
                    Major Detentions
                  </div>
                  <table className="w-full text-xs">
                    <thead>
                      <tr className="bg-red-50/30 dark:bg-slate-800/30 border-b border-red-100 dark:border-slate-800">
                        <th className="p-2 text-left">Reason</th>
                        <th className="p-2 text-right">Today</th>
                        <th className="p-2 text-right">UpTo Date</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.detentions?.map((d, i) => (
                        <tr key={i} className="border-b border-slate-100 dark:border-slate-800/50 last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/30">
                          <td className="p-2 font-medium">{d.reason}</td>
                          <td className="p-2 text-right font-mono">{d.today}</td>
                          <td className="p-2 text-right font-mono text-slate-500">{d.upToDate}</td>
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
                  <div className="grid grid-cols-2 text-xs">
                    <div className="p-2 border-b border-r border-blue-100 dark:border-blue-900/50">
                      <div className="text-slate-500 mb-1">Total Production</div>
                      <div className="font-bold text-sm">
                        {group.totalMeters.today.toLocaleString()} <span className="text-xs font-normal text-slate-400">/ {group.totalMeters.upToDate.toLocaleString()}</span>
                      </div>
                    </div>
                    <div className="p-2 border-b border-blue-100 dark:border-blue-900/50">
                      <div className="text-slate-500 mb-1">Avg Efficiency</div>
                      <div className="font-bold text-sm text-blue-600 dark:text-blue-400">
                        {group.averageEfficiency.today.toFixed(1)}% <span className="text-xs font-normal text-slate-400">/ {group.averageEfficiency.upToDate.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="p-2 border-b border-r border-blue-100 dark:border-blue-900/50">
                      <div className="text-slate-500 mb-1">Avg RPM</div>
                      <div className="font-bold">
                        {group.avgRPM.today.toFixed(0)} <span className="text-xs font-normal text-slate-400">/ {group.avgRPM.upToDate.toFixed(0)}</span>
                      </div>
                    </div>
                    <div className="p-2 border-b border-blue-100 dark:border-blue-900/50">
                      <div className="text-slate-500 mb-1">Avg EPI / Pick</div>
                      <div className="font-bold">
                        {group.avgEPI.today.toFixed(1)} / {group.avgPick.today.toFixed(1)}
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
                          <td className="p-2 text-right font-mono font-semibold">{s.todayMeters.toLocaleString()}</td>
                          <td className="p-2 text-right font-mono text-slate-500">{s.upToDateMeters.toLocaleString()}</td>
                        </tr>
                      ))}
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

        {!loading && (!data?.groups || data.groups.length === 0) && (
          <div className="text-center p-8 border border-dashed rounded-lg bg-muted/20">
            <p className="text-muted-foreground font-medium">No data found for the selected filters.</p>
            <p className="text-xs text-muted-foreground mt-1">Try adjusting the filters or selecting a different date.</p>
          </div>
        )}
      </div>
    </ReportContainer>
  );
}
