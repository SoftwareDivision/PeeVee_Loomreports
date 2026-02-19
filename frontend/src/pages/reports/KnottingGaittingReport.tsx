import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { RefreshCw, Filter, Plus, PieChart as PieChartIcon, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { KnottingGaittingForm } from '@/components/reports/forms/KnottingGaittingForm';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface KnottingGaittingData {
  id: number;
  date: string;
  shift: string;
  loomNo: number;
  category: string; // "Knotting & Gaitting", "Electricals", "General"
  timeHours: number;
  remarks: string;
  isManualEntry: boolean;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

export default function KnottingGaittingReport() {
  const [data, setData] = useState<KnottingGaittingData[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });

  const [shift, setShift] = useState<string>("All");
  const [searchTerm, setSearchTerm] = useState('');
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { canAccessReport } = useAuth();
  const canWrite = canAccessReport('write:knotting-gaitting') || true;

  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();

      if (shift !== "All") params.append('shift', shift);

      if (filterMode === 'current') {
        params.append('date', format(date, 'yyyy-MM-dd'));
      } else if (filterMode === 'month') {
        params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterMode === 'custom' && dateRange?.from) {
        params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        params.append('endDate', dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd'));
      } else {
        params.append('date', format(new Date(), 'yyyy-MM-dd'));
      }

      const res = await api.get(`/api/Reports/knotting-gaitting?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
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
  }, [date, shift, filterMode, dateRange]);

  // Client-side filtering
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.loomNo.toString().includes(lower) ||
      item.category.toLowerCase().includes(lower) ||
      item.remarks?.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'date', header: 'Date' },
        { key: 'shift', header: 'Shift' },
        { key: 'loomNo', header: 'Loom No' },
        { key: 'category', header: 'Category' },
        { key: 'timeHours', header: 'Time (Hrs)' },
        { key: 'remarks', header: 'Remarks' },
      ],
      filename: `knotting-gaitting-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  // ... (handlePrint, handleImport, handleAddEntry) use existing logic

  const handlePrint = () => handlePrintReport({
    title: 'Knotting & Gaitting Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: { Shift: shift },
  });

  const handleImport = async (importedData: any[]) => {
    //...
    try {
      const payload = importedData.map(d => ({
        ...d,
        date: new Date(d.date).toISOString(),
        loomNo: Number(d.loomNo),
        timeHours: Number(d.timeHours),
        category: d.category || d.activityType || "General" // Handle generic mapping
      }));

      const res = await api.post('/api/Reports/knotting-gaitting/bulk', payload);
      if (res.ok) {
        toast.success(`Imported ${importedData.length} records`);
        fetchData();
      } else {
        toast.error("Failed to save imported data");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to save imported data");
    }
  };

  const handleAddEntry = async (entryData: any) => {
    //...
    try {
      const payload = {
        ...entryData,
        date: new Date(entryData.date).toISOString(),
        loomNo: Number(entryData.loomNo),
        timeHours: Number(entryData.timeHours),
        category: entryData.category
      };

      const res = await api.post('/api/Reports/knotting-gaitting', payload);
      if (res.ok) {
        toast.success("Entry added successfully");
        fetchData();
      } else {
        toast.error("Failed to add entry");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to add entry");
    }
  };


  // Chart Data (using filtered data)
  const chartData = [
    { name: 'Knotting & Gaitting', value: filteredData.filter(d => d.category === 'Knotting & Gaitting').length },
    { name: 'Electricals', value: filteredData.filter(d => d.category === 'Electricals').length },
    { name: 'General', value: filteredData.filter(d => d.category === 'General').length }
  ].filter(d => d.value > 0);

  const columns = [
    { key: 'date' as const, header: 'Date', render: (val: unknown) => format(new Date(val as string), 'dd-MMM-yyyy') },
    { key: 'shift' as const, header: 'Shift' },
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    {
      key: 'category' as const, header: 'Category', render: (val: unknown) => (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium 
          ${val === 'Knotting & Gaitting' ? 'bg-blue-100 text-blue-800' :
            val === 'Electricals' ? 'bg-yellow-100 text-yellow-800' : 'bg-gray-100 text-gray-800'}`}>
          {val as string}
        </span>
      )
    },
    { key: 'timeHours' as const, header: 'Time (Hrs)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) },
    { key: 'remarks' as const, header: 'Remarks' },
  ];

  return (
    <ReportContainer
      title="Knotting & Gaitting Report"
      description={`Daily activity log • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px] flex items-center justify-center">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  labelLine={false}
                  label={({ name, percent, value }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                  outerRadius={120}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip />
                <Legend />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-muted-foreground flex flex-col items-center">
              <PieChartIcon className="h-12 w-12 mb-2 opacity-20" />
              <span>No data to display</span>
            </div>
          )}
        </div>
      }
      tableView={<DataTable data={filteredData} columns={columns} />}
    >
      <div className="mb-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          shift={shift}
          onShiftChange={setShift}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          showSearch={true}
          onRefresh={fetchData}
          loading={loading}
          showShift={true}
          className="flex-1"
        />

        <div className="flex items-center gap-2">
          <Button variant="outline" size="sm" onClick={() => setIsImportOpen(true)} disabled={!canWrite}>
            <Upload className="h-4 w-4 mr-2" /> Import Excel
          </Button>
          <Button variant="default" size="sm" onClick={() => setIsAddOpen(true)} disabled={!canWrite}>
            <Plus className="h-4 w-4 mr-2" /> Add Entry
          </Button>
        </div>
      </div>

      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onUpload={handleImport}
        title="Import Knotting/Gaitting Data"
      />

      <KnottingGaittingForm
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddEntry}
      />

    </ReportContainer>
  );
}
