import { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Download, Printer } from 'lucide-react';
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

interface SortRPMData {
  id: number;
  date: string;
  machineName: string;
  sortNo: string;
  rpm: number;
  efficiency: number;
  production: number;
  isManualEntry: boolean;
  // properties for chart mapping
  totalMeters?: number;
  avgRpm?: number;
  avgEfficiency?: number;
  loomCount?: number;
  description?: string;
  standardRPM?: number;
  deviation?: number;
}

export default function SortRPMReport() {
  const [data, setData] = useState<SortRPMData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(subDays(getUtcNow(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
  });
  const [searchTerm, setSearchTerm] = useState('');

  const { canAccessReport } = useAuth();

  const fetchData = async () => {
    setLoading(true);
    setError(null);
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

      const res = await api.get(`/api/Reports/sort-rpm?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        // Assuming the API returns { sorts: [...] } based on previous code
        if (json && json.sorts) {
          setData(json.sorts);
        } else if (Array.isArray(json)) {
          setData(json);
        } else {
          setData([]);
        }
      } else {
        const errorData = await res.json();
        setError(errorData.message || "Failed to fetch report data.");
        toast.error(errorData.message || "Failed to fetch report data.");
      }
    } catch (error) {
      console.error(error);
      setError("An unexpected error occurred.");
      toast.error("Failed to fetch report");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange]);

  // Client-side filtering
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.machineName?.toLowerCase().includes(lower) ||
      item.sortNo?.toLowerCase().includes(lower) ||
      item.description?.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'sortNo', header: 'Sort No' },
        { key: 'rpm', header: 'Actual RPM' },
        { key: 'standardRPM', header: 'Standard RPM' },
        { key: 'deviation', header: 'Deviation %' },
      ],
      filename: `sort-rpm-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Sort RPM Analysis Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
  });

  const columns = [
    { key: 'sortNo' as const, header: 'Sort No', sortable: true },
    { key: 'rpm' as const, header: 'Actual RPM', align: 'right' as const, render: (v: unknown) => Number(v || 0).toFixed(1) },
    { key: 'standardRPM' as const, header: 'Standard RPM', align: 'right' as const },
    {
      key: 'deviation' as const,
      header: 'Deviation %',
      align: 'right' as const,
      render: (v: unknown) => {
        const val = Number(v || 0);
        const color = Math.abs(val) > 5 ? 'text-destructive' : Math.abs(val) > 2 ? 'text-amber-500' : 'text-emerald-500';
        return <span className={color}>{val > 0 ? '+' : ''}{val.toFixed(2)}%</span>;
      }
    },
  ];

  return (
    <ReportContainer
      title="Sort RPM Analysis Report"
      description={`RPM analysis by sort • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px] w-full overflow-x-auto">
          <div style={{ minWidth: Math.max(1000, filteredData.length * 60) }} className="h-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="sortNo"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  interval={0}
                  label={{ value: 'Sort No', position: 'insideBottom', offset: -10 }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  domain={['auto', 'auto']}
                  label={{ value: 'RPM', angle: -90, position: 'insideLeft' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                />
                <Legend />
                <Bar dataKey="rpm" fill="hsl(var(--primary))" name="Actual RPM" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="rpm" position="top" />
                </Bar>
                <Bar dataKey="standardRPM" fill="hsl(var(--muted))" name="Standard RPM" radius={[4, 4, 0, 0]}>
                  <LabelList dataKey="standardRPM" position="top" />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
        </div>
      }
      tableView={<DataTable data={filteredData} columns={columns} keyField="sortNo" />}
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          onRefresh={fetchData}
          loading={loading}
          showShift={false}
        />
      </div>

      {error ? (
        <div className="text-destructive p-4 text-center">{error}</div>
      ) : (
        <DataTable data={data} columns={columns} keyField="sortNo" />
      )}
    </ReportContainer>
  );
}
