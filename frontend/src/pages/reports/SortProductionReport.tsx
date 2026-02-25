import { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Download, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface SortProductionData {
  id: number;
  date: string;
  machineName: string;
  sortNo: string;
  rpm: number;
  efficiency: number;
  production: number;
  isManualEntry: boolean;
  // properties for chart mapping if needed, though usually we map from these
  totalMeters?: number;
  loomCount?: number;
  averageEfficiency?: number;
  pick?: number;
  description?: string;
}

export default function SortProductionReport() {
  const [data, setData] = useState<SortProductionData[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  const [searchTerm, setSearchTerm] = useState('');

  const { canAccessReport } = useAuth();

  const fetchData = async () => {
    setLoading(true);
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
        queryParams = `date=${format(new Date(), 'yyyy-MM-dd')}`;
      }

      const res = await api.get(`/api/Reports/sort-production?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        // The API returns { sorts: [...] } or just [...]? 
        // Based on previous code: const json: any = await res.json(); if (json && json.sorts) setData(json.sorts);
        // Let's stick to that pattern if valid, or check the response structure.
        // Similar files used: setData(json.machines || []) or setData(json).
        // Let's assume the API returns the list directly or in a property.
        // Previous view_file said:
        // if (json && json.sorts) { setData(json.sorts); } else { setData([]); }
        if (json && json.sorts) {
          setData(json.sorts);
        } else if (Array.isArray(json)) {
          setData(json);
        } else {
          setData([]);
        }
      }
    } catch (error) {
      console.error(error);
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
        { key: 'description', header: 'Description' },
        { key: 'totalMeters', header: 'Total Meters' },
        { key: 'loomCount', header: 'Loom Count' },
        { key: 'averageEfficiency', header: 'Avg Efficiency' },
        { key: 'pick', header: 'Pick' },
      ],
      filename: `sort-production-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Sort Production Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
  });

  const columns = [
    { key: 'sortNo' as const, header: 'Sort No', sortable: true },
    { key: 'description' as const, header: 'Description' },
    { key: 'totalMeters' as const, header: 'Total Meters', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const },
    { key: 'averageEfficiency' as const, header: 'Avg Efficiency', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v || 0)) },
    { key: 'pick' as const, header: 'Pick', align: 'right' as const },
  ];

  return (
    <ReportContainer
      title="Sort Production Report"
      description={`Production analysis by sort • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="print-landscape">
        <div className="no-print">
          <div className="h-[350px] w-full overflow-x-auto">
            <div style={{ minWidth: Math.max(1000, filteredData.length * 60) }} className="h-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 50 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="sortNo"
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    angle={-45}
                    textAnchor="end"
                    interval={0}
                    label={{ value: 'Sort No', position: 'insideBottom', offset: -10 }}
                  />
                  <YAxis
                    stroke="hsl(var(--muted-foreground))"
                    fontSize={12}
                    label={{ value: 'Total Meters', angle: -90, position: 'insideLeft' }}
                  />
                  <Tooltip
                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                  />
                  <Legend />
                  <Bar dataKey="totalMeters" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Total Meters">
                    <LabelList dataKey="totalMeters" position="top" />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>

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
              searchTerm={searchTerm}
              onSearchChange={setSearchTerm}
              showSearch={true}
              className="flex-1"
            />
          </div>
        </div>

        <div className="print-break-inside-avoid">
          <DataTable
            data={filteredData}
            columns={[
              { key: 'srNo', header: 'Sr No.', align: 'center', render: (_, __, index) => index + 1 },
              { key: 'sortNo', header: 'Sort No', sortable: true },
              { key: 'description', header: 'Description' },
              { key: 'totalMeters', header: 'Production', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
            ]}
            keyField="sortNo"
            className="print-compact"
          />
          <div className="mt-4 p-4 bg-muted/50 rounded-lg flex justify-between items-center font-semibold border border-border">
            <span>Total Production</span>
            <span>
              {filteredData.reduce((acc, curr) => acc + (curr.totalMeters || 0), 0).toLocaleString()} mtrs
            </span>
          </div>
        </div>
      </div>
    </ReportContainer>
  );
}
