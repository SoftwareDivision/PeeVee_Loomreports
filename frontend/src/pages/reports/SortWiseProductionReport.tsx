import { useState, useEffect, useMemo } from 'react';
import { ReportProps } from '@/types/reports';
import { RefreshCw, Download, Printer, BarChart3, LayoutGrid } from 'lucide-react';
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
  const [apiMessage, setApiMessage] = useState<string | null>(null);
  
  const [date, setDate] = useState<Date>(propDate || subDays(getUtcNow(), 1));
  const [shift, setShift] = useState<string>(propShift || 'All');
  const [groupId, setGroupId] = useState<number | undefined>(undefined);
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
      if (groupId) queryParams += `&groupId=${groupId}`;

      const res = await api.get(`/api/Reports/sort-wise-production?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.data || []);
        setGroupComparison(json.groupWiseComparison || []);
        setShedComparison(json.shedWiseComparison || []);
        setTotalTodayMeters(json.totalTodayMeters || 0);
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
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange, shift, groupId]);

  // Client-side filtering
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.sortName.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'sortName', header: 'Sort Name' },
        { key: 'avgSpeed', header: 'Avg Speed (RPM)' },
        { key: 'loomCount', header: 'Loom Count' },
        { key: 'todayMeters', header: 'Total Meters' },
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
    { key: 'srNo' as const, header: 'Sr No.', align: 'center' as const, render: (_:any, __:any, index:number) => index + 1 },
    { key: 'sortName' as const, header: 'Sort Name', sortable: true },
    { key: 'avgSpeed' as const, header: 'Avg Speed (RPM)', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'center' as const },
    { key: 'todayMeters' as const, header: 'Total Meters', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'avgMeter' as const, header: 'Avg Meter', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'avgEfficiency' as const, header: 'Avg Eff %', align: 'right' as const, render: (v: unknown) => Number(v || 0).toFixed(2) + '%' },
  ];

  const comparisonCols = [
    { key: 'name' as const, header: 'Name', sortable: true },
    { key: 'sortCount' as const, header: 'Sorts', align: 'center' as const },
    { key: 'loomCount' as const, header: 'Looms', align: 'center' as const },
    { key: 'totalMeters' as const, header: 'Meters', align: 'right' as const, render: (v: any) => Number(v || 0).toLocaleString() },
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
          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8">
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

            <div className="space-y-4 bg-muted/30 p-4 rounded-xl border border-border">
              <h4 className="text-md font-bold text-center">Shed-wise Comparison</h4>
              <div className="h-[300px] w-full">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={shedComparison}>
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
                .break-inside-avoid { break-inside: avoid !important; }
                @page { size: landscape !important; margin: 0.3cm !important; }
                .print-text { font-size: 8pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.4pt solid black; }
                .print-table th, .print-table td { border: 0.4pt solid black; padding: 4px 6px !important; line-height: 1.2; }
              }
            `}} />
          </div>

          <div className="space-y-4">
            <h3 className="text-lg font-bold flex items-center gap-2 print:text-sm">
              <BarChart3 className="h-5 w-5 text-primary" />
              Sort-wise Production
            </h3>
            <DataTable
              data={filteredData}
              columns={columns}
              keyField="sortName"
              message={apiMessage}
            />
          </div>

          <div className="grid grid-cols-1 lg:grid-cols-2 gap-8 print:grid-cols-2 print:gap-4">
            <div className="space-y-4">
              <h3 className="text-lg font-bold flex items-center gap-2 print:text-sm">
                <LayoutGrid className="h-5 w-5 text-primary" />
                Group-wise Comparison
              </h3>
              <DataTable
                data={groupComparison}
                columns={comparisonCols}
                keyField="name"
              />
            </div>

            <div className="space-y-4">
              <h3 className="text-lg font-bold flex items-center gap-2 print:text-sm">
                <LayoutGrid className="h-5 w-5 text-primary" />
                Shed-wise Comparison
              </h3>
              <DataTable
                data={shedComparison}
                columns={comparisonCols}
                keyField="name"
              />
            </div>
          </div>

          <div className="mt-4 p-4 bg-muted/50 rounded-lg border border-border print:hidden">
            <div className="flex justify-between items-center font-bold text-lg">
              <span>Grand Total Production:</span>
              <span className="text-primary">{totalTodayMeters.toLocaleString()} mtrs</span>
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
          showGroup={true}
          groupId={groupId}
          onGroupIdChange={setGroupId}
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