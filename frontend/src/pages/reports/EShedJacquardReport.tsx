import { useState, useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { DateRange } from 'react-day-picker';

// Consolidated Shift Metrics Interface
interface ShiftMetrics {
  production: number;
  efficiency: number;
  lossEfficiency: number;
  totalEfficiency: number;
}

// Consolidated Date-wise Metrics Interface
interface MetricPair {
  today: number;
  upToDate: number;
}

// Complex Shed Production DTO based on API response
interface ShedProductionDto {
  id?: number;
  groupName?: string; // Sometimes called shed, sometimes groupName
  shed?: string;      // The field we expect
  loomRanges?: string;
  shiftA: ShiftMetrics;
  shiftB: ShiftMetrics;
  shiftC: ShiftMetrics;
  totalMeters: MetricPair;
  averageEfficiency: MetricPair;
  avgEPI?: MetricPair;
  avgRPM: MetricPair;
}

// Flattened Interface for Table
interface ShedProductionTable {
  id: string; // Composite ID
  shed: string;
  loomCount: string; // from loomRanges or calculated? API might return "48 Looms" string
  production: number;
  efficiency: number;
  avgRPM: number;
  todayProduction: number;
  todayEfficiency: number;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d'];

export default function EShedJacquardReport() {
  const [data, setData] = useState<ShedProductionDto[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  const [shift, setShift] = useState<string>("All");
  const [searchTerm, setSearchTerm] = useState('');

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange, shift]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();

      if (filterMode === 'current') {
        params.append('date', format(date, 'yyyy-MM-dd'));
      } else if (filterMode === 'month') {
        params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterMode === 'custom' && dateRange?.from) {
        params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        if (dateRange.to) params.append('endDate', format(dateRange.to, 'yyyy-MM-dd'));
      }

      if (shift && shift !== 'All') {
        params.append('shift', shift);
      }

      const res = await api.get(`/api/Reports/e-shed-jacquard?${params.toString()}`);
      if (!res.ok) throw new Error('Failed to fetch E-Shed reports');
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      const json: any = await res.json();

      console.log('E-Shed API Response:', json); // Debugging

      if (Array.isArray(json)) {
        setData(json);
      } else if (json && json.sheds) {
        setData(json.sheds);
      } else if (json && json.groups) {
        setData(json.groups);
      } else if (json && json.machines) {
        setData(json.machines);
      } else if (json && (json.shiftA || json.totalMeters)) {
        setData([json]);
      } else {
        setData([]);
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  // Flatten Data for Table
  const tableData: ShedProductionTable[] = useMemo(() => {
    if (!data) return [];
    return data.map((item, index) => ({
      id: (item.id || index).toString(),
      shed: item.shed || item.groupName || 'Unknown',
      loomCount: item.loomRanges || '0', // Mapping loomRanges string to loomCount column
      production: item.totalMeters?.today || 0,
      efficiency: item.averageEfficiency?.today || 0,
      avgRPM: item.avgRPM?.today || 0,

      // Additional fields for display if needed
      todayProduction: item.totalMeters?.today || 0,
      todayEfficiency: item.averageEfficiency?.today || 0,
    }));
  }, [data]);

  // Client-side search filtering
  const filteredData = useMemo(() => {
    if (!tableData) return [];
    if (!searchTerm) return tableData;
    const term = searchTerm.toLowerCase();
    return tableData.filter(r =>
      (r.shed && r.shed.toLowerCase().includes(term))
    );
  }, [tableData, searchTerm]);

  const handleExport = () => {
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'shed', header: 'Loom Type / Shed' },
        { key: 'loomCount', header: 'Loom Count' },
        { key: 'production', header: 'Total Production' },
        { key: 'efficiency', header: 'Avg Efficiency' },
        { key: 'avgRPM', header: 'Avg RPM' },
      ],
      filename: `e-shed-report-${format(date, 'yyyy-MM-dd')}`,
      sheetName: 'E-Shed Jacquard',
    });
  };

  const handlePrint = () => {
    handlePrintReport({
      title: 'E-Shed & Jacquard Report',
      dateLabel: filterMode === 'current' ? `Date: ${format(date, 'dd MMM yyyy')}` : filterMode === 'month' ? `Month: ${format(date, 'MMMM yyyy')}` : 'Custom Range',
      filters: shift !== 'All' ? { Shift: shift } : undefined,
    });
  };

  if (loading && !data.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading...</span>
      </div>
    );
  }

  const columns = [
    { key: 'shed' as const, header: 'Loom Type / Shed' },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const },
    { key: 'production' as const, header: 'Total Production', align: 'right' as const, render: (v: unknown) => Number(v).toLocaleString(undefined, { maximumFractionDigits: 1 }) },
    { key: 'efficiency' as const, header: 'Avg Efficiency', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v)) },
    { key: 'avgRPM' as const, header: 'Avg RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
  ];

  return (
    <ReportContainer
      title="E-Shed & Jacquard Report"
      description={`Production summary by Loom Type • ${format(date, 'MMM d, yyyy')}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="shed" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
              <Bar dataKey="production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Production" />
            </BarChart>
          </ResponsiveContainer>

          <ResponsiveContainer width="100%" height="100%">
            <PieChart>
              <Pie
                data={filteredData}
                cx="50%"
                cy="50%"
                innerRadius={60}
                outerRadius={100}
                paddingAngle={5}
                dataKey="production"
                nameKey="shed"
              >
                {filteredData.map((entry: any, index: number) => (
                  <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                ))}
              </Pie>
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
            </PieChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={<DataTable data={filteredData} columns={columns} keyField="id" />}
    >
      <div className="mb-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          showShift={true}
          shift={shift}
          onShiftChange={setShift}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search shed..."
          onRefresh={fetchData}
          loading={loading}
        />
      </div>

      {error && (
        <div className="text-destructive p-4 text-center">{error}</div>
      )}
    </ReportContainer>
  );
}
