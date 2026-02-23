import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { RefreshCw, Filter, Printer, Download, Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { MachineWiseForm } from '@/components/reports/forms/MachineWiseForm';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { Label } from '@/components/ui/label';
import { Input } from '@/components/ui/input';

interface MachineProductionData {
  id: number;
  date: string;
  machineName: string;
  shiftA: number;
  shiftB: number;
  shiftC: number;
  totalProduction: number;
  remarks?: string;
  isManualEntry: boolean;
}

export default function MachineWiseReport() {
  const [data, setData] = useState<MachineProductionData[]>([]);
  const [summary, setSummary] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  const [searchTerm, setSearchTerm] = useState('');

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { canAccessReport } = useAuth();
  const canWrite = canAccessReport('write:machine-wise') || true;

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
        // Fallback or invalid state
        queryParams = `date=${format(new Date(), 'yyyy-MM-dd')}`;
      }

      const [res, summaryRes] = await Promise.all([
        api.get(`/api/Reports/machine-wise?${queryParams}`),
        api.get(`/api/Reports/machine-production/summary?month=${date.getMonth() + 1}&year=${date.getFullYear()}`)
      ]);

      if (res.ok) {
        const json = await res.json();
        setData(json.machines || []);
      }
      if (summaryRes.ok) {
        const summaryJson = await summaryRes.json();
        setSummary(summaryJson);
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
  }, [date, filterMode, dateRange]); // Refetch on any filter change

  // Filter Data Client-Side
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.machineName.toLowerCase().includes(lower) ||
      item.remarks?.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  // Group Data by Remarks
  const groupedData = useMemo(() => {
    const groups: Record<string, MachineProductionData[]> = {};
    filteredData.forEach(item => {
      const remark = item.remarks || 'No Remarks';
      if (!groups[remark]) groups[remark] = [];
      groups[remark].push(item);
    });
    // Sort keys: No Remarks at the end, others alphabetically
    return Object.fromEntries(
      Object.entries(groups).sort(([a], [b]) => {
        if (a === 'No Remarks') return 1;
        if (b === 'No Remarks') return -1;
        return a.localeCompare(b);
      })
    );
  }, [filteredData]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'machineName', header: 'Machine Name' },
        { key: 'shiftA', header: 'Shift A' },
        { key: 'shiftB', header: 'Shift B' },
        { key: 'shiftC', header: 'Shift C' },
        { key: 'totalProduction', header: 'Total' },
        { key: 'remarks', header: 'Remarks' },
      ],
      filename: `machine-wise-${format(date, 'yyyy-MM-dd')}`,
    });
  };
  // ... existing print/import/add handlers ...

  const handlePrint = () => handlePrintReport({
    title: 'Machine Production Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
  });

  const handleImport = async (importedData: any[]) => {
    // ... existing logic
    try {
      const payload = importedData.map(d => ({
        ...d,
        date: new Date(d.date).toISOString(),
        shiftA: Number(d.shiftA || 0),
        shiftB: Number(d.shiftB || 0),
        shiftC: Number(d.shiftC || 0),
        remarks: d.remarks || "",
      }));

      const res = await api.post('/api/Reports/machine-wise/bulk', payload);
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
    try {
      const payload = {
        ...entryData,
        date: new Date(entryData.date).toISOString(),
        shiftA: Number(entryData.shiftA || 0),
        shiftB: Number(entryData.shiftB || 0),
        shiftC: Number(entryData.shiftC || 0),
      };

      const res = await api.post('/api/Reports/machine-wise', payload);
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

  // Chart Data: Summarize Production by Shift (using filtered data)
  const chartData = [
    { name: 'Shift A', Production: filteredData.reduce((acc, curr) => acc + (curr.shiftA || 0), 0) },
    { name: 'Shift B', Production: filteredData.reduce((acc, curr) => acc + (curr.shiftB || 0), 0) },
    { name: 'Shift C', Production: filteredData.reduce((acc, curr) => acc + (curr.shiftC || 0), 0) },
  ];

  const columns = [
    { key: 'machineName' as const, header: 'Machine Name', sortable: true },
    { key: 'shiftA' as const, header: 'Shift A', align: 'right' as const, render: (v: unknown) => (v as number)?.toLocaleString() },
    { key: 'shiftB' as const, header: 'Shift B', align: 'right' as const, render: (v: unknown) => (v as number)?.toLocaleString() },
    { key: 'shiftC' as const, header: 'Shift C', align: 'right' as const, render: (v: unknown) => (v as number)?.toLocaleString() },
    {
      key: 'totalProduction' as const, header: 'Total', align: 'right' as const, render: (v: unknown, row: MachineProductionData) =>
        (v as number || ((row.shiftA || 0) + (row.shiftB || 0) + (row.shiftC || 0))).toLocaleString()
    },
    { key: 'remarks' as const, header: 'Remarks' },
  ];

  return (
    <ReportContainer
      title="Machine Production Report"
      description={`Production details per machine • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis
                dataKey="name"
                stroke="hsl(var(--muted-foreground))"
                fontSize={12}
                label={{ value: 'Shift', position: 'insideBottom', offset: -10 }}
              /><YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
              />
              <Legend />
              <Bar dataKey="Production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={80} >
                <LabelList dataKey="Production" position="top" />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={
        <div className="space-y-8">
          {Object.entries(groupedData).map(([remark, groupItems]) => {
            // Calculate Summaries for this group
            const grandTotal = groupItems.reduce((acc, curr) => acc + (curr.totalProduction || ((curr.shiftA || 0) + (curr.shiftB || 0) + (curr.shiftC || 0))), 0);

            // Match UpToDate from summary state
            const machineNames = new Set(groupItems.map(i => i.machineName));
            const groupSummary = summary.filter(s => machineNames.has(s.machineName));
            const upToDate = groupSummary.reduce((acc, curr) => acc + (curr.upToDateTotal || 0), 0);
            const daysCount = groupSummary[0]?.daysCount || 1;
            const avgPerDay = upToDate / (daysCount || 1);

            return (
              <div key={remark} className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-1 bg-primary rounded-full" />
                  <h3 className="text-lg font-bold text-foreground">
                    {remark}
                  </h3>
                  <span className="text-sm text-muted-foreground ml-2">
                    ({groupItems.length} Machines)
                  </span>
                </div>

                <DataTable data={groupItems} columns={columns} pageSize={100} />

                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 bg-muted/30 p-4 rounded-xl border border-border/50">
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Grand Total</Label>
                    <Input
                      readOnly
                      value={grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      className="bg-background font-mono font-bold text-primary border-primary/20"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">UpToDate</Label>
                    <Input
                      readOnly
                      value={upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      className="bg-background font-mono font-bold text-blue-600 border-blue-600/20"
                    />
                  </div>
                  <div className="space-y-1.5">
                    <Label className="text-xs font-semibold uppercase tracking-wider text-muted-foreground">Avg Per Day</Label>
                    <Input
                      readOnly
                      value={avgPerDay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                      className="bg-background font-mono font-bold text-success border-success/20"
                    />
                  </div>
                </div>
              </div>
            );
          })}
        </div>
      }
    >
      <div className="space-y-4">
        <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
          {summary.length > 0 && (
            <>
              <div className="bg-card border rounded-lg p-4 shadow-sm">
                <p className="text-sm font-medium text-muted-foreground">Highest Production</p>
                <p className="text-2xl font-bold">
                  {Math.max(...summary.map(s => s.upToDateTotal)).toLocaleString()}
                </p>
              </div>
              <div className="bg-card border rounded-lg p-4 shadow-sm">
                <p className="text-sm font-medium text-muted-foreground">Total Month Production</p>
                <p className="text-2xl font-bold">
                  {summary.reduce((acc, curr) => acc + curr.upToDateTotal, 0).toLocaleString()}
                </p>
              </div>
              <div className="bg-card border rounded-lg p-4 shadow-sm">
                <p className="text-sm font-medium text-muted-foreground">Avg Production / Day</p>
                <p className="text-2xl font-bold">
                  {(summary.reduce((acc, curr) => acc + curr.upToDateTotal, 0) / (summary[0]?.daysCount || 1)).toLocaleString(undefined, { maximumFractionDigits: 0 })}
                </p>
              </div>
            </>
          )}
        </div>

        <div className="flex flex-col sm:flex-row items-center justify-between gap-4">
          <ReportFilterBar
            filterMode={filterMode}
            onFilterModeChange={setFilterMode}
            date={date}
            onDateChange={setDate}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            showSearch={true}
            onRefresh={fetchData}
            loading={loading}
            showShift={false}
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
      </div>

      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onUpload={handleImport}
        title="Import Machine Production Data"
      />

      <MachineWiseForm
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddEntry}
      />
    </ReportContainer>
  );
}
