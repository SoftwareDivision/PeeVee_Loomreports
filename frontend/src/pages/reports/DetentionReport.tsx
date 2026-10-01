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
  loomNo: string;
  beamKnotting: number;
  beamGaitting: number;
  reedChange: number;
  electrical: number;
  maintenance: number;
  reKnotting: number;
  other: number;
  totalDetention: number;
  remarks: string;
  isManualEntry: boolean;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

import { ReportProps } from '@/types/reports';

export default function DetentionReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<DetentionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loomGroups, setLoomGroups] = useState<any[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(propDate || subDays(new Date(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  const [shift, setShift] = useState<string>(propShift || "All");
  const [searchTerm, setSearchTerm] = useState('');

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);

  useEffect(() => {
    const fetchLoomGroups = async () => {
      try {
        const res = await api.get('/api/LoomGroups');
        if (res.ok) {
          const json = await res.json();
          setLoomGroups(Array.isArray(json) ? json : []);
        }
      } catch (err) {
        console.error(err);
      }
    };
    fetchLoomGroups();
  }, []);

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

      if (selectedGroupIds.length > 0) {
        params.append('groupIds', selectedGroupIds.join(','));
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
  }, [date, shift, filterMode, dateRange, selectedGroupIds]);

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
    if (!aggregatedData.length) return;

    // 1. Prepare Export Data (Converted to Hours)
    const exportData = aggregatedData.map(row => ({
      loomNo: row.loomNo,
      beamKnotting: (row.beamKnotting / 60).toFixed(1),
      beamGaitting: (row.beamGaitting / 60).toFixed(1),
      reedChange: (row.reedChange / 60).toFixed(1),
      electrical: (row.electrical / 60).toFixed(1),
      maintenance: (row.maintenance / 60).toFixed(1),
      reKnotting: ((row.reKnotting || 0) / 60).toFixed(1),
      remarks: row.remarks || ""
    }));

    // 2. Add Grand Total Row
    const totalRow = {
      loomNo: 'TOTAL',
      beamKnotting: (aggregatedData.reduce((s, r) => s + r.beamKnotting, 0) / 60).toFixed(1),
      beamGaitting: (aggregatedData.reduce((s, r) => s + r.beamGaitting, 0) / 60).toFixed(1),
      reedChange: (aggregatedData.reduce((s, r) => s + r.reedChange, 0) / 60).toFixed(1),
      electrical: (aggregatedData.reduce((s, r) => s + r.electrical, 0) / 60).toFixed(1),
      maintenance: (aggregatedData.reduce((s, r) => s + r.maintenance, 0) / 60).toFixed(1),
      reKnotting: (aggregatedData.reduce((s, r) => s + (r.reKnotting || 0), 0) / 60).toFixed(1),
      remarks: ''
    };
    exportData.push(totalRow);

    exportToExcel({
      data: exportData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'loomNo', header: 'Loom' },
        { key: 'beamKnotting', header: 'Ktg (Hrs)' },
        { key: 'beamGaitting', header: 'Gtg (Hrs)' },
        { key: 'reedChange', header: 'Reed (Hrs)' },
        { key: 'electrical', header: 'Elec. (Hrs)' },
        { key: 'maintenance', header: 'Maint. (Hrs)' },
        { key: 'reKnotting', header: 'Re-Ktg (Hrs)' },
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
        const rawDate = d.date || d.Date;
        if (rawDate instanceof Date) {
          dateStr = format(rawDate, 'yyyy-MM-dd');
        } else if (typeof rawDate === 'string' && rawDate.includes('T')) {
          dateStr = rawDate.split('T')[0];
        } else {
          dateStr = rawDate || format(date, 'yyyy-MM-dd');
        }

        // Support both old and new headers
        const loom = d.loomNo || d.Loom || d['Loom No'];
        const ktg = d.beamKnotting || d['Ktg (Hrs)'] || d.Ktg;
        const gtg = d.beamGaitting || d['Gtg (Hrs)'] || d.Gtg;
        const reed = d.reedChange || d['Reed (Hrs)'] || d['Reed Change'];
        const elec = d.electrical || d['Elec. (Hrs)'] || d.Electrical;
        const maint = d.maintenance || d['Maint. (Hrs)'] || d.Maintenance;
        const rektg = d.reKnotting || d['Re-Ktg (Hrs)'] || d['Re-Ktg'] || d['Re-Knotting'] || d.ReKnotting || d['ReKtg (Hrs)'] || d.ReKtg;
        const other = d.other || d['Other (Hrs)'] || d.Other;

        return {
          date: dateStr,
          loomNo: String(loom || '').trim(),
          beamKnotting: Math.round(Number(ktg || 0) * 60), // Convert Hours to Minutes
          beamGaitting: Math.round(Number(gtg || 0) * 60),
          reedChange: Math.round(Number(reed || 0) * 60),
          electrical: Math.round(Number(elec || 0) * 60),
          maintenance: Math.round(Number(maint || 0) * 60),
          reKnotting: Math.round(Number(rektg || 0) * 60),
          other: Math.round(Number(other || 0) * 60),
          remarks: d.remarks || d.Remarks || "",
          isManualEntry: false,
        };
      });

      // Validation Loop
      for (let i = 0; i < payload.length; i++) {
        const row = payload[i];
        if (row.loomNo === 'TOTAL') continue; // Skip total row if present
        if (!row.loomNo || !validLooms.has(row.loomNo)) {
          toast.error(`Invalid Loom No '${row.loomNo}' at row ${i + 1}`);
          return;
        }
      }

      // Filter out total row before sending to API
      const finalPayload = payload.filter(r => r.loomNo !== 'TOTAL');

      const res = await api.post('/api/Reports/detentions/bulk', finalPayload);
      if (res.ok) {
        toast.success(`Imported ${finalPayload.length} records`);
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
        reKnotting: Number(entryData.reKnotting || 0),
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
    setShowDeleteSheetDialog(true);
  };

  const confirmDeleteSheet = async () => {
    const dateStr = format(date, 'yyyy-MM-dd');
    try {
      setLoading(true);
      const res = await api.delete(`/api/Reports/detentions/sheet?date=${dateStr}`);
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
        reKnotting: Number(entryData.reKnotting || 0),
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
    { name: 'Re-Ktg', value: filteredData.reduce((acc, curr) => acc + (curr.reKnotting || 0), 0) },
    { name: 'Other', value: filteredData.reduce((acc, curr) => acc + curr.other, 0) },
  ].filter(d => d.value > 0);

  // Aggregate data by Loom No
  const aggregatedData = useMemo(() => {
    const groups: Record<string, any> = {};
    
    filteredData.forEach(item => {
      const key = item.loomNo;
      if (!groups[key]) {
        groups[key] = { 
          ...item, 
          beamKnotting: 0, 
          beamGaitting: 0, 
          reedChange: 0, 
          electrical: 0, 
          maintenance: 0, 
          reKnotting: 0,
          totalDetention: 0 
        };
      }
      groups[key].beamKnotting += (item.beamKnotting || 0);
      groups[key].beamGaitting += (item.beamGaitting || 0);
      groups[key].reedChange += (item.reedChange || 0);
      groups[key].electrical += (item.electrical || 0);
      groups[key].maintenance += (item.maintenance || 0);
      groups[key].reKnotting += (item.reKnotting || 0);
      groups[key].totalDetention += (item.totalDetention || 0);
    });

    return Object.values(groups).sort((a, b) => {
      const aNo = parseInt(a.loomNo) || 0;
      const bNo = parseInt(b.loomNo) || 0;
      return aNo - bNo;
    });
  }, [filteredData]);

  const columns = [
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    { key: 'beamKnotting' as const, header: 'Ktg (Hrs)', align: 'right' as const, render: (val: unknown) => ((val as number) / 60).toFixed(1) },
    { key: 'beamGaitting' as const, header: 'Gtg (Hrs)', align: 'right' as const, render: (val: unknown) => ((val as number) / 60).toFixed(1) },
    { key: 'reedChange' as const, header: 'Reed Change (Hrs)', align: 'right' as const, render: (val: unknown) => ((val as number) / 60).toFixed(1) },
    { key: 'electrical' as const, header: 'Ele. (Hrs)', align: 'right' as const, render: (val: unknown) => ((val as number) / 60).toFixed(1) },
    { key: 'maintenance' as const, header: 'Maint. (Hrs)', align: 'right' as const, render: (val: unknown) => ((val as number) / 60).toFixed(1) },
    { key: 'reKnotting' as const, header: 'Re-Ktg (Hrs)', align: 'right' as const, render: (val: unknown) => (((val as number) || 0) / 60).toFixed(1) },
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
  const totalHours = totalMins / 60;
  const topReason = [...chartData].sort((a, b) => b.value - a.value)[0]?.name || "N/A";
  const totalRecords = aggregatedData.length;

  return (
    <ReportContainer
      title="Monthly Detention Report"
      description={`Loom-wise detention analysis • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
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
                  label={({ name, percent, value }) => `${name}: ${(value / 60).toFixed(1)}h`}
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
                  formatter={(value: number) => [`${(value / 60).toFixed(1)} hrs`, 'Detention']}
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
                @page { size: portrait !important; margin: 0.5cm !important; }
                .print-text { font-size: 7pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
                .print-table th, .print-table td { border: 0.5pt solid black; padding: 3px 5px; line-height: 1.2; }
                .space-y-4 > * + * { margin-top: 0 !important; }
              }
            `}} />
          </div>
          <div className="print:hidden">
            <DataTable data={aggregatedData} columns={columns} className="print-compact" />
          </div>

          <div className="hidden print:block">
            <table className="print-table print-text">
              <thead>
                <tr className="bg-gray-100 uppercase font-bold">
                  <th className="text-center w-16">Loom</th>
                  <th className="text-right w-20">Ktg (Hrs)</th>
                  <th className="text-right w-20">Gtg (Hrs)</th>
                  <th className="text-right w-20">Reed (Hrs)</th>
                  <th className="text-right w-20">Elec. (Hrs)</th>
                  <th className="text-right w-20">Maint. (Hrs)</th>
                  <th className="text-right w-20">Re-Ktg (Hrs)</th>
                  <th className="text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {aggregatedData.map((row, i) => (
                  <tr key={i}>
                    <td className="text-center">{row.loomNo}</td>
                    <td className="text-right">{(row.beamKnotting / 60).toFixed(1)}</td>
                    <td className="text-right">{(row.beamGaitting / 60).toFixed(1)}</td>
                    <td className="text-right">{(row.reedChange / 60).toFixed(1)}</td>
                    <td className="text-right">{(row.electrical / 60).toFixed(1)}</td>
                    <td className="text-right">{(row.maintenance / 60).toFixed(1)}</td>
                    <td className="text-right">{((row.reKnotting || 0) / 60).toFixed(1)}</td>
                    <td>{row.remarks}</td>
                  </tr>
                ))}
                <tr className="bg-gray-100 font-bold border-t-2">
                  <td className="text-right uppercase">Total:</td>
                  <td className="text-right">{(aggregatedData.reduce((s, r) => s + r.beamKnotting, 0) / 60).toFixed(1)}</td>
                  <td className="text-right">{(aggregatedData.reduce((s, r) => s + r.beamGaitting, 0) / 60).toFixed(1)}</td>
                  <td className="text-right">{(aggregatedData.reduce((s, r) => s + r.reedChange, 0) / 60).toFixed(1)}</td>
                  <td className="text-right">{(aggregatedData.reduce((s, r) => s + r.electrical, 0) / 60).toFixed(1)}</td>
                  <td className="text-right">{(aggregatedData.reduce((s, r) => s + r.maintenance, 0) / 60).toFixed(1)}</td>
                  <td className="text-right">{(aggregatedData.reduce((s, r) => s + (r.reKnotting || 0), 0) / 60).toFixed(1)}</td>
                  <td></td>
                </tr>
              </tbody>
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
            <span className="text-2xl font-bold font-mono text-amber-600">{totalHours.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })} <span className="text-sm font-normal text-muted-foreground">Hrs</span></span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Top Reason</span>
            <span className="text-lg font-bold truncate text-primary">{topReason}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Total Looms</span>
            <span className="text-2xl font-bold font-mono">{totalRecords.toLocaleString()}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Avg per Loom</span>
            <span className="text-2xl font-bold font-mono text-blue-600">{totalRecords > 0 ? (totalHours / totalRecords).toFixed(1) : 0} <span className="text-sm font-normal text-muted-foreground">Hrs</span></span>
          </div>
        </div>

        {/* Filters and Actions */}
        <div className="flex flex-col xl:flex-row items-center justify-between gap-4 p-4 bg-muted/30 rounded-xl border border-border/50">
          <ReportFilterBar
            filterMode={filterMode}
            onFilterModeChange={isPrintHub ? undefined : setFilterMode}
            date={date}
            onDateChange={setDate}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            shift={shift}
            onShiftChange={setShift}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            showSearch={!isPrintHub}
            onRefresh={fetchData}
            loading={loading}
            showShift={false}
            showMultiGroup={!isPrintHub}
            groupIds={selectedGroupIds}
            onGroupIdsChange={setSelectedGroupIds}
            availableGroups={loomGroups}
            className="flex-1 w-full"
          />

          {!isPrintHub && (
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
          )}
        </div>
      </div>

      {/* Modals are kept outside the tab content but inside ReportContainer */}
      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onUpload={handleImport}
        title="Import Detention Data"
        sampleFileLink="/templates/Detention_Report_Template.xlsx"
        expectedColumns={['Date', 'Loom', 'Ktg (Hrs)', 'Gtg (Hrs)', 'Reed (Hrs)', 'Elec. (Hrs)', 'Maint. (Hrs)', 'Re-Ktg (Hrs)', 'Remarks']}
        validationRules={[
          "File cannot be empty.",
          "Loom numbers must be valid and exist in the system.",
          "Detention values (e.g. Ktg, Elec) must be in Hours (e.g., 1.5 for 90 mins).",
          "If a 'TOTAL' row is included, it will be automatically ignored."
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
              Date: <span className="font-semibold text-foreground">{format(date, 'yyyy-MM-dd')}</span>? This action cannot be undone.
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
