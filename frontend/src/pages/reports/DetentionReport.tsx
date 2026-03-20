import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcPayloadDateString } from '@/utils/dateUtils';
import { RefreshCw, Filter, Plus, PieChart as PieChartIcon, Upload, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { DetentionForm } from '@/components/reports/forms/DetentionForm';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface DetentionData {
  id: number;
  date: string;
  shift: string;
  loomNo: string;
  beamKnotting: number;
  beamGaitting: number;
  reedChange: number;
  electrical: number;
  maintenance: number;
  general: number;
  powerFailure: number;
  compressor: number;
  labourShort: number;
  other: number;
  totalDetention: number;
  remarks: string;
  isManualEntry: boolean;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

export default function DetentionReport() {
  const [data, setData] = useState<DetentionData[]>([]);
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

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<DetentionData | null>(null);

  // Deletion Dialog States
  const [deleteEntryId, setDeleteEntryId] = useState<number | null>(null);
  const [showDeleteSheetDialog, setShowDeleteSheetDialog] = useState(false);

  const { canAccessReport } = useAuth();
  const canWrite = canAccessReport('write:detention') || true;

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

      const res = await api.get(`/api/Reports/detentions?${params.toString()}`);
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
        { key: 'beamKnotting', header: 'Ktg' },
        { key: 'beamGaitting', header: 'Gtg' },
        { key: 'reedChange', header: 'Reed Change' },
        { key: 'electrical', header: 'Ele.' },
        { key: 'maintenance', header: 'Maint.' },
        { key: 'other', header: 'Other' },
        { key: 'totalDetention', header: 'Total' },
        { key: 'remarks', header: 'Remarks' },
      ],
      filename: `monthly-detention-report-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Monthly Detention Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: { Shift: shift },
  });

  const handleImport = async (importedData: any[]) => {
    if (!importedData || importedData.length === 0) {
      toast.error("Blank Excel upload not allowed");
      return;
    }

    try {
      // Fetch Loom Master to validate Loom Numbers
      const loomRes = await api.get('/api/LoomMaster');
      let validLooms = new Set<string>();
      if (loomRes.ok) {
        const looms = await loomRes.json();
        validLooms = new Set(looms.map((l: any) => String(l.loomNo).trim()));
      }

      const payload = importedData.map(d => {
        // Normalize date: avoid UTC timezone shift
        let dateStr: string;
        if (d.date instanceof Date) {
          dateStr = format(d.date, 'yyyy-MM-dd'); // date-fns uses local time
        } else if (typeof d.date === 'string' && d.date.includes('T')) {
          dateStr = d.date.split('T')[0];
        } else {
          dateStr = d.date || '';
        }
        return {
          ...d,
          date: dateStr,
          loomNo: String(d.loomNo).trim(),
          shift: String(d.shift || '').trim().toUpperCase(),
          beamKnotting: Number(d.beamKnotting || 0),
          beamGaitting: Number(d.beamGaitting || 0),
          reedChange: Number(d.reedChange || 0),
          electrical: Number(d.electrical || 0),
          maintenance: Number(d.maintenance || 0),
          general: Number(d.general || 0),
          powerFailure: Number(d.powerFailure || 0),
          compressor: Number(d.compressor || 0),
          labourShort: Number(d.labourShort || 0),
          other: Number(d.other || 0),
          remarks: d.remarks || "",
          isManualEntry: false,
        };
      });

      // Validation Loop
      for (let i = 0; i < payload.length; i++) {
        const row = payload[i];
        if (!row.loomNo || !validLooms.has(row.loomNo)) {
          toast.error(`Invalid Loom No '${row.loomNo}' at row ${i + 1}`);
          return;
        }
        if (!['A', 'B', 'C'].includes(row.shift)) {
          toast.error(`Invalid Shift '${row.shift}' at row ${i + 1}. Must be A, B, or C.`);
          return;
        }
      }

      const res = await api.post('/api/Reports/detentions/bulk', payload);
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

  const handleUpdateEntry = async (entryData: any) => {
    if (!editingEntry) return;
    try {
      const payload = {
        ...entryData,
        id: editingEntry.id,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
        loomNo: String(entryData.loomNo),
        beamKnotting: Number(entryData.beamKnotting || 0),
        beamGaitting: Number(entryData.beamGaitting || 0),
        reedChange: Number(entryData.reedChange || 0),
        electrical: Number(entryData.electrical || 0),
        maintenance: Number(entryData.maintenance || 0),
        general: Number(entryData.general || 0),
        powerFailure: Number(entryData.powerFailure || 0),
        compressor: Number(entryData.compressor || 0),
        labourShort: Number(entryData.labourShort || 0),
        other: Number(entryData.other || 0),
      };

      const res = await api.put(`/api/Reports/detentions/${editingEntry.id}`, payload);
      if (res.ok) {
        toast.success("Entry updated successfully");
        fetchData();
      } else {
        toast.error("Failed to update entry");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to update entry");
    }
  };

  const handleDelete = (id: number) => {
    setDeleteEntryId(id);
  };

  const confirmDeleteEntry = async () => {
    if (!deleteEntryId) return;
    try {
      const res = await api.delete(`/api/Reports/detentions/${deleteEntryId}`);
      if (res.ok) {
        toast.success("Entry deleted successfully");
        fetchData();
      } else {
        toast.error("Failed to delete entry");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete entry");
    } finally {
      setDeleteEntryId(null);
    }
  };

  const handleEdit = (entry: DetentionData) => {
    setEditingEntry(entry);
    setIsEditOpen(true);
  };

  const handleDeleteSheet = async () => {
    if (shift === "All") {
      toast.error("Please select a specific shift to delete sheet data.");
      return;
    }

    setShowDeleteSheetDialog(true);
  };

  const confirmDeleteSheet = async () => {
    const dateStr = format(date, 'yyyy-MM-dd');
    try {
      setLoading(true);
      const res = await api.delete(`/api/Reports/detentions/sheet?date=${dateStr}&shift=${shift}`);
      if (res.ok) {
        toast.success("Sheet data deleted successfully");
        fetchData();
      } else {
        const errorData = await res.json();
        toast.error(errorData.message || "Failed to delete sheet data");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete sheet data");
    } finally {
      setLoading(false);
      setShowDeleteSheetDialog(false);
    }
  };

  const handleAddEntry = async (entryData: any) => {
    try {
      const payload = {
        ...entryData,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
        loomNo: String(entryData.loomNo),
        beamKnotting: Number(entryData.beamKnotting || 0),
        beamGaitting: Number(entryData.beamGaitting || 0),
        reedChange: Number(entryData.reedChange || 0),
        electrical: Number(entryData.electrical || 0),
        maintenance: Number(entryData.maintenance || 0),
        general: Number(entryData.general || 0),
        powerFailure: Number(entryData.powerFailure || 0),
        compressor: Number(entryData.compressor || 0),
        labourShort: Number(entryData.labourShort || 0),
        other: Number(entryData.other || 0),
        isManualEntry: true,
      };

      const res = await api.post('/api/Reports/detentions', payload);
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
    { name: 'Ktg', value: filteredData.reduce((acc, curr) => acc + curr.beamKnotting, 0) },
    { name: 'Gtg', value: filteredData.reduce((acc, curr) => acc + curr.beamGaitting, 0) },
    { name: 'Reed Change', value: filteredData.reduce((acc, curr) => acc + curr.reedChange, 0) },
    { name: 'Ele.', value: filteredData.reduce((acc, curr) => acc + curr.electrical, 0) },
    { name: 'Maint.', value: filteredData.reduce((acc, curr) => acc + curr.maintenance, 0) },
    { name: 'General', value: filteredData.reduce((acc, curr) => acc + curr.general, 0) },
    { name: 'Power Failure', value: filteredData.reduce((acc, curr) => acc + curr.powerFailure, 0) },
    { name: 'Compressor', value: filteredData.reduce((acc, curr) => acc + curr.compressor, 0) },
    { name: 'Labour Short', value: filteredData.reduce((acc, curr) => acc + curr.labourShort, 0) },
    { name: 'Other', value: filteredData.reduce((acc, curr) => acc + curr.other, 0) },
  ].filter(d => d.value > 0);

  const columns = [
    { key: 'date' as const, header: 'Date', render: (val: unknown) => format(new Date((val as string).includes('T') ? val as string : `${val}T00:00:00`), 'dd-MMM-yyyy') },
    { key: 'shift' as const, header: 'Shift' },
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    { key: 'beamKnotting' as const, header: 'Ktg', align: 'right' as const },
    { key: 'beamGaitting' as const, header: 'Gtg', align: 'right' as const },
    { key: 'reedChange' as const, header: 'Reed Change', align: 'right' as const },
    { key: 'electrical' as const, header: 'Ele.', align: 'right' as const },
    { key: 'maintenance' as const, header: 'Maint.', align: 'right' as const },
    { key: 'general' as const, header: 'Gen.', align: 'right' as const },
    { key: 'powerFailure' as const, header: 'Power', align: 'right' as const },
    { key: 'compressor' as const, header: 'Comp.', align: 'right' as const },
    { key: 'labourShort' as const, header: 'Labour', align: 'right' as const },
    { key: 'other' as const, header: 'Other', align: 'right' as const },
    { key: 'totalDetention' as const, header: 'Total (Min)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(0) },
    { key: 'remarks' as const, header: 'Remarks' },
    {
      key: 'actions' as const,
      header: 'Actions',
      align: 'center' as const,
      render: (_: unknown, row: any) => (
        <div className="flex items-center justify-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => handleEdit(row as DetentionData)}>
            <Edit className="h-4 w-4 text-blue-600" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDelete((row as DetentionData).id)}>
            <Trash2 className="h-4 w-4 text-red-600" />
          </Button>
        </div>
      )
    }
  ];

  // Summary Stats
  const totalMins = filteredData.reduce((acc, curr) => acc + (curr.totalDetention || 0), 0);
  const topReason = [...chartData].sort((a, b) => b.value - a.value)[0]?.name || "N/A";
  const totalRecords = filteredData.length;

  return (
    <ReportContainer
      title="Monthly Detention Report"
      description={`Shift-wise detention analysis • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[400px] flex items-center justify-center p-4 bg-card rounded-xl border border-border/50">
          {chartData.length > 0 ? (
            <ResponsiveContainer width="100%" height="100%">
              <PieChart>
                <Pie
                  data={chartData}
                  cx="50%"
                  cy="50%"
                  labelLine={true}
                  label={({ name, percent, value }) => `${name}: ${value}m`}
                  outerRadius={120}
                  innerRadius={60}
                  paddingAngle={5}
                  fill="#8884d8"
                  dataKey="value"
                >
                  {chartData.map((entry, index) => (
                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                  ))}
                </Pie>
                <RechartsTooltip
                  contentStyle={{
                    backgroundColor: 'hsl(var(--card))',
                    border: '1px solid hsl(var(--border))',
                    borderRadius: 12,
                    boxShadow: '0 4px 12px rgba(0,0,0,0.1)'
                  }}
                />
                <Legend verticalAlign="bottom" height={36} />
              </PieChart>
            </ResponsiveContainer>
          ) : (
            <div className="text-muted-foreground flex flex-col items-center">
              <PieChartIcon className="h-12 w-12 mb-2 opacity-20" />
              <span>No data to display in chart</span>
            </div>
          )}
        </div>
      }
      tableView={
        <div className="space-y-4">
          <div className="hidden print:block print:overflow-visible">
            <style dangerouslySetInnerHTML={{
              __html: `
              @media print {
                * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
                body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
                .print\\:block { display: block !important; }
                .break-inside-avoid { break-inside: avoid !important; }
                @page { size: landscape !important; margin: 0.5cm !important; }
                .print-text { font-size: 6pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
                .print-table th, .print-table td { border: 0.5pt solid black; padding: 2px 4px; line-height: 1.15; }
                .space-y-4 > * + * { margin-top: 0 !important; }
              }
            `}} />
          </div>
          <div className="print:hidden">
            <DataTable data={filteredData} columns={columns} className="print-compact" />
          </div>

          <div className="hidden print:block break-inside-avoid">
            <table className="print-table print-text">
              <thead>
                <tr className="bg-gray-100 uppercase font-bold">
                  <th className="text-left w-24">Date</th>
                  <th className="text-center w-12">Shift</th>
                  <th className="text-center w-16">Loom</th>
                  <th className="text-right w-16">Ktg</th>
                  <th className="text-right w-16">Gtg</th>
                  <th className="text-right w-16">Reed</th>
                  <th className="text-right w-16">Elec.</th>
                  <th className="text-right w-16">Maint.</th>
                  <th className="text-right w-16">Gen.</th>
                  <th className="text-right w-16">Power</th>
                  <th className="text-right w-16">Comp.</th>
                  <th className="text-right w-16">Labour</th>
                  <th className="text-right font-bold w-16">Total</th>
                  <th className="text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, i) => (
                  <tr key={i}>
                    <td>{format(new Date(row.date.includes('T') ? row.date : `${row.date}T00:00:00`), 'dd-MMM-yy')}</td>
                    <td className="text-center">{row.shift}</td>
                    <td className="text-center">{row.loomNo}</td>
                    <td className="text-right">{row.beamKnotting}</td>
                    <td className="text-right">{row.beamGaitting}</td>
                    <td className="text-right">{row.reedChange}</td>
                    <td className="text-right">{row.electrical}</td>
                    <td className="text-right">{row.maintenance}</td>
                    <td className="text-right">{row.general}</td>
                    <td className="text-right">{row.powerFailure}</td>
                    <td className="text-right">{row.compressor}</td>
                    <td className="text-right">{row.labourShort}</td>
                    <td className="text-right font-bold">{row.totalDetention.toFixed(0)}</td>
                    <td>{row.remarks}</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-100 font-bold border-t-2">
                  <td colSpan={3} className="text-right uppercase">Total:</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.beamKnotting, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.beamGaitting, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.reedChange, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.electrical, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.maintenance, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.general, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.powerFailure, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.compressor, 0)}</td>
                  <td className="text-right">{filteredData.reduce((s, r) => s + r.labourShort, 0)}</td>
                  <td className="text-right bg-yellow-100">{totalMins.toFixed(0)}</td>
                  <td></td>
                </tr>
              </tfoot>
            </table>
          </div>
        </div>
      }
    >
      <div className="space-y-6 mb-6 print:hidden">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Total Detention</span>
            <span className="text-2xl font-bold font-mono text-amber-600">{totalMins.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">Min</span></span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Top Reason</span>
            <span className="text-lg font-bold truncate text-primary">{topReason}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Record Count</span>
            <span className="text-2xl font-bold font-mono">{totalRecords.toLocaleString()}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Avg per Record</span>
            <span className="text-2xl font-bold font-mono text-blue-600">{totalRecords > 0 ? (totalMins / totalRecords).toFixed(1) : 0} <span className="text-sm font-normal text-muted-foreground">Min</span></span>
          </div>
        </div>

        {/* Filters and Actions */}
        <div className="flex flex-col xl:flex-row items-center justify-between gap-4 p-4 bg-muted/30 rounded-xl border border-border/50">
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
            className="flex-1 w-full"
          />

          <div className="flex items-center gap-2 w-full xl:w-auto justify-end">
            {filterMode === 'current' && (
              <Button variant="destructive" size="sm" onClick={handleDeleteSheet} disabled={!canWrite} className="whitespace-nowrap">
                <Trash2 className="h-4 w-4 mr-2" /> Delete Sheet
              </Button>
            )}
            <Button variant="outline" size="sm" onClick={() => setIsImportOpen(true)} disabled={!canWrite} className="whitespace-nowrap">
              <Upload className="h-4 w-4 mr-2" /> Import Excel
            </Button>
            <Button variant="default" size="sm" onClick={() => setIsAddOpen(true)} disabled={!canWrite} className="whitespace-nowrap">
              <Plus className="h-4 w-4 mr-2" /> Add Entry
            </Button>
          </div>
        </div>
      </div>

      {/* Modals are kept outside the tab content but inside ReportContainer */}
      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onUpload={handleImport}
        title="Import Detention Data"
        sampleFileLink="/templates/Detention_Report_Template.xlsx"
        expectedColumns={['date', 'shift', 'loomNo', 'beamKnotting', 'beamGaitting', 'reedChange', 'electrical', 'maintenance', 'general', 'powerFailure', 'compressor', 'labourShort', 'other', 'remarks']}
        validationRules={[
          "File cannot be empty.",
          "Loom numbers must be valid and exist in the system.",
          "Shift must exclusively be 'A', 'B', or 'C'.",
          "Breakdown categories (e.g. Beam Knotting, Electrical) require numerical values in Minutes."
        ]}
      />

      <DetentionForm
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddEntry}
      />

      <DetentionForm
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setEditingEntry(null);
        }}
        initialData={editingEntry}
        onSubmit={handleUpdateEntry}
      />

      {/* Delete Single Entry Confirmation */}
      <AlertDialog open={deleteEntryId !== null} onOpenChange={(open) => !open && setDeleteEntryId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this detention entry. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteEntry}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Sheet Confirmation */}
      <AlertDialog open={showDeleteSheetDialog} onOpenChange={setShowDeleteSheetDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Entire Sheet?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <span className="font-bold">ALL</span> detention records for 
              Date: <span className="font-semibold text-foreground">{format(date, 'yyyy-MM-dd')}</span> and 
              Shift: <span className="font-semibold text-foreground">{shift}</span>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteSheet}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ReportContainer>
  );
}
