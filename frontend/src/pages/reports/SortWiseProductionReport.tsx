import { useState, useEffect, useMemo } from 'react';
import { ReportProps } from '@/types/reports';
import { RefreshCw, Download, Printer, BarChart3, LayoutGrid, TrendingUp, Layers, Cpu, Activity, Sigma } from 'lucide-react';
import { getUtcNow, getUtcPayloadDateString } from '@/utils/dateUtils';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface SortWiseComparisonData {
  name: string;
  sortCount: number;
  loomCount: number;
  totalMeters: number;
  upToDateMeters?: number;
  avgEfficiency: number;
}

interface SortWiseProductionItem {
  sortName: string;
  avgSpeed: number;
  todayMeters: number;
  upToDateMeters: number;
  avgMeter: number;
  avgEfficiency: number;
  loomCount: number;
}

export default function SortWiseProductionReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<SortWiseProductionItem[]>([]);
  const [groupComparison, setGroupComparison] = useState<SortWiseComparisonData[]>([]);
  const [shedComparison, setShedComparison] = useState<SortWiseComparisonData[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalTodayMeters, setTotalTodayMeters] = useState<number>(0);
  const [totalUpToDateMeters, setTotalUpToDateMeters] = useState<number>(0);
  const [totalLoomCount, setTotalLoomCount] = useState<number>(0);
  const [runningSortCount, setRunningSortCount] = useState<number>(0);
  const [stoppedSortCount, setStoppedSortCount] = useState<number>(0);
  const [totalSortCount, setTotalSortCount] = useState<number>(0);
  const [avgSpeed, setAvgSpeed] = useState<number>(0);
  const [avgEfficiency, setAvgEfficiency] = useState<number>(0);
  const [apiMessage, setApiMessage] = useState<string | null>(null);
  
  const [date, setDate] = useState<Date>(propDate || subDays(getUtcNow(), 1));
  const [shift, setShift] = useState<string>(propShift || 'All');
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
  const [availableGroups, setAvailableGroups] = useState<{groupId: number, groupName: string}[]>([]);

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);

  // Fetch groups
  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const res = await api.get('/api/LoomGroups');
        if (res.ok) {
          setAvailableGroups(await res.json());
        }
      } catch (err) {
        console.error("Failed to fetch groups", err);
      }
    };
    fetchGroups();
  }, []);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
  });
  const [searchTerm, setSearchTerm] = useState('');

  const { canAccessReport } = useAuth();

  const fetchData = async () => {
    setLoading(true);
    setApiMessage(null);
    try {
      let queryParams = '';
      if (filterMode === 'current') {
        queryParams = `date=${format(date, 'yyyy-MM-dd')}`;
      } else if (filterMode === 'month') {
        queryParams = `startDate=${format(startOfMonth(date), 'yyyy-MM-dd')}&endDate=${format(endOfMonth(date), 'yyyy-MM-dd')}`;
      } else if (filterMode === 'custom' && dateRange?.from) {
        const start = format(dateRange.from, 'yyyy-MM-dd');
        const end = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : start;
        queryParams = `startDate=${start}&endDate=${end}`;
      } else {
        queryParams = `date=${getUtcPayloadDateString(getUtcNow())}`;
      }

      if (shift && shift !== 'All') queryParams += `&shift=${shift}`;
      if (selectedGroupIds.length > 0) queryParams += `&groupIds=${selectedGroupIds.join(',')}`;

      const res = await api.get(`/api/Reports/sort-wise-production?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        const items: SortWiseProductionItem[] = json.data || [];
        setData(items);
        setGroupComparison(json.groupWiseComparison || []);
        setShedComparison(json.shedWiseComparison || []);
        setTotalTodayMeters(json.totalTodayMeters || 0);
        setTotalUpToDateMeters(json.totalUpToDateMeters || 0);
        setTotalLoomCount(json.totalLoomCount || items.reduce((s, x) => s + (x.loomCount || 0), 0));
        setRunningSortCount(json.runningSortCount ?? items.filter(x => x.todayMeters > 0).length);
        setStoppedSortCount(json.stoppedSortCount ?? items.filter(x => x.todayMeters === 0).length);
        setTotalSortCount(json.totalSortCount || items.length);
        setAvgSpeed(json.avgSpeed || 0);
        setAvgEfficiency(json.avgEfficiency || 0);
        setApiMessage(json.message || null);
      } else {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to fetch report data');
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to fetch report");
      setData([]);
      setGroupComparison([]);
      setShedComparison([]);
      setTotalTodayMeters(0);
      setTotalUpToDateMeters(0);
      setTotalLoomCount(0);
      setRunningSortCount(0);
      setStoppedSortCount(0);
      setTotalSortCount(0);
      setAvgSpeed(0);
      setAvgEfficiency(0);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange, shift, selectedGroupIds]);

  // Client-side filtering
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.sortName.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const effectiveLoomCount = useMemo(() => {
    return totalLoomCount || data.reduce((s, x) => s + (x.loomCount || 0), 0);
  }, [totalLoomCount, data]);

  // Split data into paginated pages for 4-column print layout
  const printPages = useMemo(() => {
    const ROWS_PER_COLUMN = 48;
    const SORTS_PER_PAGE = ROWS_PER_COLUMN * 4; // 192 sorts per page
    const pages = [];

    for (let pageStart = 0; pageStart < filteredData.length; pageStart += SORTS_PER_PAGE) {
      const pageData = filteredData.slice(pageStart, pageStart + SORTS_PER_PAGE);
      const itemsPerCol = Math.ceil(pageData.length / 4);
      const columns = [];
      for (let col = 0; col < 4; col++) {
        columns.push(pageData.slice(col * itemsPerCol, (col + 1) * itemsPerCol));
      }
      pages.push({
        columns,
        isLastPage: pageStart + SORTS_PER_PAGE >= filteredData.length
      });
    }

    if (!pages.length) {
      pages.push({ columns: [[], [], [], []], isLastPage: true });
    }

    return pages;
  }, [filteredData]);

  const handleExport = () => {
    if (!filteredData.length) return;
    const exportData: Record<string, unknown>[] = [
      ...filteredData.map(item => ({
        sortName: item.sortName,
        avgSpeed: item.avgSpeed || 0,
        loomCount: item.loomCount || 0,
        todayMeters: item.todayMeters || 0,
        upToDateMeters: item.upToDateMeters || 0,
        avgMeter: item.avgMeter || 0,
        avgEfficiency: item.avgEfficiency ? `${item.avgEfficiency.toFixed(2)}%` : '0%',
      })),
      {
        sortName: 'GRAND TOTAL',
        avgSpeed: avgSpeed || 0,
        loomCount: effectiveLoomCount,
        todayMeters: totalTodayMeters,
        upToDateMeters: totalUpToDateMeters,
        avgMeter: effectiveLoomCount > 0 ? Math.round(totalTodayMeters / effectiveLoomCount) : 0,
        avgEfficiency: avgEfficiency ? `${avgEfficiency.toFixed(2)}%` : '0%',
      }
    ];

    exportToExcel({
      data: exportData,
      columns: [
        { key: 'sortName', header: 'Sort Name' },
        { key: 'avgSpeed', header: 'Avg Speed (RPM)' },
        { key: 'loomCount', header: 'Loom Count' },
        { key: 'todayMeters', header: "Today's Meter" },
        { key: 'upToDateMeters', header: 'Uptodate Meter' },
        { key: 'avgMeter', header: 'Avg Meter' },
        { key: 'avgEfficiency', header: 'Avg Efficiency (%)' },
      ],
      filename: `sort-wise-production-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Sort Wise Production Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
  });

  const columns = [
    { key: 'srNo' as const, header: 'Sr No.', align: 'center' as const, render: (_:any, __:any, index:number) => index + 1, className: 'print:hidden' },
    { key: 'sortName' as const, header: 'Sort Name', sortable: true },
    { key: 'avgSpeed' as const, header: 'Avg. Speed', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'center' as const, className: 'print:hidden' },
    { key: 'todayMeters' as const, header: "Today's Meter", align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'upToDateMeters' as const, header: 'Uptodate Meter', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'avgMeter' as const, header: 'Avg Meter', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString(), className: 'print:hidden' },
    { key: 'avgEfficiency' as const, header: 'Avg Eff %', align: 'right' as const, render: (v: unknown) => Number(v || 0).toFixed(2) + '%', className: 'print:hidden' },
  ];

  const comparisonCols = [
    { key: 'name' as const, header: 'Group Name', sortable: true },
    { key: 'sortCount' as const, header: 'Sorts', align: 'center' as const },
    { key: 'loomCount' as const, header: 'Looms', align: 'center' as const },
    { key: 'totalMeters' as const, header: "Today's Meter", align: 'right' as const, render: (v: any) => Number(v || 0).toLocaleString() },
    { key: 'upToDateMeters' as const, header: 'Uptodate Meter', align: 'right' as const, render: (v: any) => Number(v || 0).toLocaleString() },
    { key: 'avgEfficiency' as const, header: 'Avg Eff %', align: 'right' as const, render: (v: any) => Number(v || 0).toFixed(2) + '%' },
  ];

  return (
    <ReportContainer
      title="Sort Wise Production Report"
      description={`Production analysis by sort categories • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="space-y-12">
          {/* Main Sort-wise Chart */}
          <div className="space-y-4">
            <h4 className="text-lg font-bold flex items-center gap-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Production by Sort
            </h4>
            <div className="h-[400px] w-full overflow-x-auto">
              <div style={{ minWidth: Math.max(800, filteredData.length * 80) }} className="h-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="sortName"
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                      angle={-45}
                      textAnchor="end"
                      interval={0}
                      height={60}
                    />
                    <YAxis
                      stroke="hsl(var(--muted-foreground))"
                      fontSize={12}
                    />
                    <Tooltip
                      contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                      formatter={(value: number) => [value.toLocaleString(), 'Meters']}
                    />
                    <Legend />
                    <Bar dataKey="todayMeters" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Production (Meters)">
                      <LabelList dataKey="todayMeters" position="top" formatter={(value: number) => value.toLocaleString()} />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
          {/* Comparison Charts */}
          <div className="max-w-4xl mx-auto">
            <div className="space-y-4 bg-muted/30 p-4 rounded-xl border border-border">
              <h4 className="text-md font-bold text-center">Group-wise Comparison</h4>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={groupComparison}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={11} />
                    <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={11} unit="%" />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: 8 }} />
                    <Legend iconType="circle" />
                    <Bar yAxisId="left" dataKey="totalMeters" fill="hsl(var(--primary))" name="Meters" radius={[4, 4, 0, 0]} />
                    <Bar yAxisId="right" dataKey="avgEfficiency" fill="hsl(var(--secondary))" name="Eff %" radius={[4, 4, 0, 0]} />
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </div>
          </div>
        </div>
      }
      tableView={
        <div className="space-y-8">
          <div className="hidden print:block print:overflow-visible">
            <style dangerouslySetInnerHTML={{
              __html: `
              @media print {
                * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
                body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
                .print\\:block { display: block !important; }
                .print\\:page-break { break-after: page !important; page-break-after: always !important; }
                .break-inside-avoid { break-inside: avoid !important; }
                @page { size: landscape !important; margin: 0.3cm !important; }
                .print-text { font-size: 8pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.4pt solid black; }
                .print-table th, .print-table td { border: 0.4pt solid black; padding: 1px 3px !important; line-height: 1.1; font-size: 7.5pt !important; }
                .print-hide { display: none !important; }
                .print-grid-4 { display: grid !important; grid-template-columns: repeat(4, 1fr) !important; gap: 4px !important; align-items: start !important; }
              }
            `}} />
          </div>

          {/* Top KPI Summary Cards */}
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4 print:hidden">
            <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-muted-foreground text-xs uppercase font-semibold">
                <span>Today's Total</span>
                <TrendingUp className="h-4 w-4 text-primary" />
              </div>
              <div className="text-2xl font-bold text-primary tracking-tight">
                {totalTodayMeters.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">mtrs</span>
              </div>
              <div className="text-xs text-muted-foreground">Selected day production</div>
            </div>

            <div className="p-4 rounded-xl border border-primary/20 bg-primary/5 shadow-sm space-y-1">
              <div className="flex items-center justify-between text-muted-foreground text-xs uppercase font-semibold">
                <span>Up-to-Date (MTD)</span>
                <Layers className="h-4 w-4 text-primary" />
              </div>
              <div className="text-2xl font-bold text-primary tracking-tight">
                {totalUpToDateMeters.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">mtrs</span>
              </div>
              <div className="text-xs text-muted-foreground">Month cumulative total</div>
            </div>
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-bold flex items-center gap-2 print:text-sm print:mb-2">
              <BarChart3 className="h-5 w-5 text-primary" />
              Sort-wise Production
            </h3>
            
            {/* Main view for screen */}
            <div className="print:hidden">
              <DataTable
                data={filteredData}
                columns={columns}
                keyField="sortName"
                message={apiMessage}
              />
            </div>

            {/* Side-by-side view for print (Paginated across pages so no sorts are cut off) */}
            <div className="hidden print:block space-y-4">
              {printPages.map((page, pIdx) => (
                <div 
                  key={pIdx} 
                  className={pIdx < printPages.length - 1 ? "print:page-break" : ""}
                  style={pIdx < printPages.length - 1 ? { breakAfter: 'page', pageBreakAfter: 'always' } : {}}
                >
                  {pIdx > 0 && (
                    <div className="text-[7pt] font-bold uppercase mb-1 pb-0.5 border-b border-black flex justify-between items-center">
                      <span>Sort-wise Production (Contd.)</span>
                      <span>Page {pIdx + 1} of {printPages.length}</span>
                    </div>
                  )}
                  <div className="print-grid-4">
                    {page.columns.map((chunk, idx) => (
                      <table key={idx} className="print-table">
                        <thead>
                          <tr>
                            <th className="text-left">Sort Name</th>
                            <th className="text-right">Avg. Speed</th>
                            <th className="text-right">Today's</th>
                            <th className="text-right">Uptodate</th>
                          </tr>
                        </thead>
                        <tbody>
                          {chunk.map((item, i) => (
                            <tr key={i}>
                              <td className="text-left font-medium">{item.sortName}</td>
                              <td className="text-right">{Number(item.avgSpeed || 0).toLocaleString()}</td>
                              <td className="text-right">{Number(item.todayMeters || 0).toLocaleString()}</td>
                              <td className="text-right">{Number(item.upToDateMeters || 0).toLocaleString()}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    ))}
                  </div>

                  {page.isLastPage && (
                    <div className="mt-2 border border-black p-1.5 bg-gray-100 flex justify-between items-center text-[7pt] font-bold break-inside-avoid">
                      <span>GRAND TOTAL</span>
                      <span>Active Looms: {effectiveLoomCount}</span>
                      <span>Today's Production: {totalTodayMeters.toLocaleString()} mtrs</span>
                      <span>Upto-date Production: {totalUpToDateMeters.toLocaleString()} mtrs</span>
                    </div>
                  )}
                </div>
              ))}
            </div>
          </div>

          <div className="max-w-4xl mx-auto space-y-4 print-hide">
            <h3 className="text-lg font-bold flex items-center gap-2 print:text-sm">
              <LayoutGrid className="h-5 w-5 text-primary" />
              Group-wise Comparison
            </h3>
            <DataTable
              data={groupComparison}
              columns={comparisonCols}
              keyField="name"
              renderFooter={() => {
                const totalGroupLooms = groupComparison.reduce((s, g) => s + (g.loomCount || 0), 0);
                const totalGroupToday = groupComparison.reduce((s, g) => s + (g.totalMeters || 0), 0);
                const totalGroupUpto = groupComparison.reduce((s, g) => s + (g.upToDateMeters || 0), 0);
                const validEff = groupComparison.filter(g => g.avgEfficiency > 0);
                const groupAvgEff = validEff.length > 0 
                  ? (validEff.reduce((s, g) => s + g.avgEfficiency, 0) / validEff.length).toFixed(2) + '%'
                  : '-';

                return (
                  <tr className="bg-primary/10 font-bold border-t-2 border-primary/30 text-foreground">
                    <td className="px-4 py-3 text-left font-bold text-primary">TOTAL</td>
                    <td className="px-4 py-3 text-center">-</td>
                    <td className="px-4 py-3 text-center font-bold">{totalGroupLooms}</td>
                    <td className="px-4 py-3 text-right text-primary font-bold">{totalGroupToday.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-primary font-bold">{totalGroupUpto.toLocaleString()}</td>
                    <td className="px-4 py-3 text-right text-primary font-bold">{groupAvgEff}</td>
                  </tr>
                );
              }}
            />
          </div>

          <div className="mt-4 p-4 bg-muted/50 rounded-lg border border-border print:hidden">
            <div className="flex flex-col sm:flex-row justify-between items-center gap-4 font-bold text-lg">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-sm uppercase tracking-wider">Total Production:</span>
                <span className="text-primary">{totalTodayMeters.toLocaleString()} mtrs</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground text-sm uppercase tracking-wider">Upto-date Total:</span>
                <span className="text-primary">{totalUpToDateMeters.toLocaleString()} mtrs</span>
              </div>
            </div>
          </div>
        </div>
      }
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={isPrintHub ? undefined : setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          onRefresh={fetchData}
          loading={loading}
          showShift={true}
          shift={shift}
          onShiftChange={setShift}
          showMultiGroup={!isPrintHub}
          groupIds={selectedGroupIds}
          onGroupIdsChange={setSelectedGroupIds}
          availableGroups={availableGroups}
          showSearch={!isPrintHub}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          className="flex-1"
        />
      </div>
    </ReportContainer>
  );
}