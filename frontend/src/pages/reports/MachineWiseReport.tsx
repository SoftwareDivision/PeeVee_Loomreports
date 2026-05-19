import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcNow, getUtcPayloadDateString } from '@/utils/dateUtils';
import { RefreshCw, Filter, Printer, Download, Plus, Upload, Edit, Trash2 } from 'lucide-react';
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

import { ReportProps } from '@/types/reports';

export default function MachineWiseReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<MachineProductionData[]>([]);
  const [summary, setSummary] = useState<any[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(propDate || subDays(getUtcNow(), 1));
  const [shift, setShift] = useState<string>(propShift || 'All');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
  });
  const [searchTerm, setSearchTerm] = useState('');

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<MachineProductionData | null>(null);

  // Deletion Dialog States
  const [deleteEntryId, setDeleteEntryId] = useState<number | null>(null);
  const [showDeleteSheetDialog, setShowDeleteSheetDialog] = useState(false);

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
        queryParams = `date=${getUtcPayloadDateString(getUtcNow())}`;
      }

      // Calculate the date up to which we need the MTD summary
      let summaryDate = date;
      if (filterMode === 'month') {
        summaryDate = endOfMonth(date);
      } else if (filterMode === 'custom' && dateRange?.to) {
        summaryDate = dateRange.to;
      }

      const [res, summaryRes] = await Promise.all([
        api.get(`/api/Reports/machine-wise?${queryParams}`),
        api.get(`/api/Reports/machine-production/summary?date=${format(summaryDate, 'yyyy-MM-dd')}`)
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
    title: 'Sizing & Warping Production',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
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

      const payload = importedData.map(d => ({
        ...d,
        machineName: String(d.machineName || "").trim(),
        date: typeof d.date === 'string' && d.date.includes('T') ? d.date.split('T')[0] :
          d.date instanceof Date ? format(d.date, 'yyyy-MM-dd') : d.date,
        shiftA: Number(d.shiftA || 0),
        shiftB: Number(d.shiftB || 0),
        shiftC: Number(d.shiftC || 0),
        remarks: d.remarks || "",
      }));

      // Validation Loop
      for (let i = 0; i < payload.length; i++) {
        const row = payload[i];
        if (!row.machineName) {
          toast.error(`Machine Name is required at row ${i + 1}`);
          return;
        }
      }

      const res = await api.post('/api/Reports/machine-wise/bulk', payload);
      if (res.ok) {
        toast.success(`Imported ${importedData.length} records`);
        fetchData();
      } else {
        toast.error("Failed to save imported data");
      }
    } catch (e) {
      console.error(e);
      toast.error("An error occurred during import validation.");
    }
  };

  const handleAddEntry = async (entryData: any) => {
    try {
      const payload = {
        ...entryData,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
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

  const handleUpdateEntry = async (entryData: any) => {
    if (!editingEntry) return;
    try {
      const payload = {
        ...entryData,
        id: editingEntry.id,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
        shiftA: Number(entryData.shiftA || 0),
        shiftB: Number(entryData.shiftB || 0),
        shiftC: Number(entryData.shiftC || 0),
      };

      const res = await api.put(`/api/Reports/machine-wise/${editingEntry.id}`, payload);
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
      const res = await api.delete(`/api/Reports/machine-wise/${deleteEntryId}`);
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

  const handleEdit = (entry: MachineProductionData) => {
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
      const res = await api.delete(`/api/Reports/machine-wise/sheet?date=${dateStr}`);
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

  // Chart Data: Production by Machine with shift breakdown
  const chartData = useMemo(() => {
    return filteredData.map(item => ({
      name: item.machineName,
      'Shift A': item.shiftA || 0,
      'Shift B': item.shiftB || 0,
      'Shift C': item.shiftC || 0,
      total: item.totalProduction || ((item.shiftA || 0) + (item.shiftB || 0) + (item.shiftC || 0))
    })).sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [filteredData]);

  const sizingChartData = useMemo(() => {
    return filteredData
      .filter(d => d.machineName.toLowerCase().includes('sizing'))
      .map(item => ({
        name: item.machineName,
        'Shift A': item.shiftA || 0,
        'Shift B': item.shiftB || 0,
        'Shift C': item.shiftC || 0,
        total: item.totalProduction || ((item.shiftA || 0) + (item.shiftB || 0) + (item.shiftC || 0))
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [filteredData]);

  const warpingChartData = useMemo(() => {
    return filteredData
      .filter(d => d.machineName.toLowerCase().includes('warping'))
      .map(item => ({
        name: item.machineName,
        'Shift A': item.shiftA || 0,
        'Shift B': item.shiftB || 0,
        'Shift C': item.shiftC || 0,
        total: item.totalProduction || ((item.shiftA || 0) + (item.shiftB || 0) + (item.shiftC || 0))
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [filteredData]);

  const othersChartData = useMemo(() => {
    return filteredData
      .filter(d => {
        const machineName = d.machineName.toLowerCase();
        return !machineName.includes('sizing') && !machineName.includes('warping');
      })
      .map(item => ({
        name: item.machineName,
        'Shift A': item.shiftA || 0,
        'Shift B': item.shiftB || 0,
        'Shift C': item.shiftC || 0,
        total: item.totalProduction || ((item.shiftA || 0) + (item.shiftB || 0) + (item.shiftC || 0))
      }))
      .sort((a, b) => a.name.localeCompare(b.name, undefined, { numeric: true, sensitivity: 'base' }));
  }, [filteredData]);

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
    {
      key: 'actions' as const,
      header: 'Actions',
      align: 'center' as const,
      render: (_: unknown, row: any) => (
        <div className="flex items-center justify-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => handleEdit(row as MachineProductionData)}>
            <Edit className="h-4 w-4 text-blue-600" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDelete((row as MachineProductionData).id)}>
            <Trash2 className="h-4 w-4 text-red-600" />
          </Button>
        </div>
      )
    }
  ];

  // Global Summary Stats
  const totalProduction = filteredData.reduce((acc, curr) => acc + (curr.totalProduction || ((curr.shiftA || 0) + (curr.shiftB || 0) + (curr.shiftC || 0))), 0);
  const highestProd = filteredData.length > 0 ? Math.max(...filteredData.map(d => d.totalProduction || ((d.shiftA || 0) + (d.shiftB || 0) + (d.shiftC || 0)))) : 0;
  const avgProd = filteredData.length > 0 ? totalProduction / filteredData.length : 0;

  const SHIFT_COLORS = {
    'Shift A': 'hsl(217, 91%, 60%)',
    'Shift B': 'hsl(142, 71%, 45%)',
    'Shift C': 'hsl(38, 92%, 50%)'
  };

  const renderMachineChart = (title: string, data: { name: string; 'Shift A': number; 'Shift B': number; 'Shift C': number; total: number }[]) => (
    <div className="bg-card rounded-xl border border-border/50 p-4">
      <h3 className="text-lg font-bold text-foreground mb-4">{title}</h3>
      <div className="h-[380px]">
        {data.length > 0 ? (
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={data} margin={{ top: 20, right: 30, left: 60, bottom: 90 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
              <XAxis
                dataKey="name"
                stroke="#000000"
                fontSize={10}
                tick={{ fill: '#000000', fontWeight: 'bold' }}
                angle={-45}
                textAnchor="end"
                interval={0}
                height={80}
                label={{ value: 'Machine Name', position: 'insideBottom', offset: -60, style: { fill: '#000000', fontSize: 11, fontWeight: 'bold' } }}
              />
              <YAxis
                stroke="#000000"
                fontSize={11}
                tickFormatter={(value) => value.toLocaleString('en-IN')}
                tick={{ fill: '#000000', fontWeight: 'bold' }}
                width={70}
                label={{
                  value: 'Production (Mtrs)',
                  angle: -90,
                  position: 'insideLeft',
                  dx: -45,
                  style: { fill: '#000000', fontSize: 11, textAnchor: 'middle', fontWeight: 'bold' }
                }}
              />
              <Tooltip
                contentStyle={{
                  backgroundColor: 'hsl(var(--card))',
                  border: '1px solid hsl(var(--border))',
                  borderRadius: 12,
                  boxShadow: '0 4px 12px rgba(0,0,0,0.1)',
                  fontWeight: 'bold',
                  color: '#000000'
                }}
                cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
                formatter={(value: number, name: string) => [value.toLocaleString('en-IN') + ' Mtrs', name]}
              />
              <Legend verticalAlign="top" iconType="circle" wrapperStyle={{ paddingBottom: 8, fontWeight: 'bold', color: '#000000' }} />
              <Bar dataKey="Shift A" stackId="shifts" fill={SHIFT_COLORS['Shift A']} barSize={Math.max(10, 300 / (data.length || 1))} />
              <Bar dataKey="Shift B" stackId="shifts" fill={SHIFT_COLORS['Shift B']} barSize={Math.max(10, 300 / (data.length || 1))} />
              <Bar dataKey="Shift C" stackId="shifts" fill={SHIFT_COLORS['Shift C']} radius={[4, 4, 0, 0]} barSize={Math.max(10, 300 / (data.length || 1))}>
                <LabelList dataKey="total" position="top" fontSize={10} formatter={(v: number) => v > 0 ? v.toLocaleString('en-IN') : ''} style={{ fill: '#000000', fontWeight: 'bold' }} />
              </Bar>
            </BarChart>
          </ResponsiveContainer>
        ) : (
          <div className="h-full flex items-center justify-center text-muted-foreground border border-dashed rounded-lg font-bold">
            No data available
          </div>
        )}
      </div>
    </div>
  );

  return (
    <ReportContainer
      title="Sizing & Warping Production"
      description={`Production details per machine • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="space-y-6">
          {renderMachineChart('Warping Machines', warpingChartData)}
          {renderMachineChart('Sizing Machines', sizingChartData)}
          {othersChartData.length > 0 && renderMachineChart('Others', othersChartData)}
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
                @page { size: landscape !important; margin: 0.5cm !important; }
                .print-text { font-size: 6pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
                .print-table th, .print-table td { border: 0.5pt solid black; padding: 2px 4px; line-height: 1.15; }
                .space-y-8 > * + * { margin-top: 0 !important; }
                .space-y-4 > * + * { margin-top: 0 !important; }
              }
            `}} />
          </div>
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
                  <div className="h-4 w-1 bg-primary rounded-full print:hidden" />
                  <h3 className="text-lg font-bold text-foreground print:text-xs print:font-bold print:uppercase print:mb-1 print-text mt-2 text-primary">
                    {remark}
                  </h3>
                  <span className="text-sm text-muted-foreground ml-2 print:hidden">
                    ({groupItems.length} Machines)
                  </span>
                </div>

                {/* Web View Table */}
                <div className="print:hidden">
                  <DataTable data={groupItems} columns={columns} pageSize={100} />
                </div>

                {/* Print View Table (Simple Formal Format) */}
                <div className="hidden print:block">
                  <table className="print-table print-text">
                    <thead>
                      <tr className="bg-gray-100 uppercase font-bold">
                        <th className="text-left">Machine Name</th>
                        <th className="text-right">Shift A</th>
                        <th className="text-right">Shift B</th>
                        <th className="text-right">Shift C</th>
                        <th className="text-right font-bold w-24">Total</th>
                        <th className="text-left">Remarks</th>
                      </tr>
                    </thead>
                    <tbody>
                      {groupItems.map((row, i) => (
                        <tr key={i}>
                          <td>{row.machineName}</td>
                          <td className="text-right">{row.shiftA?.toLocaleString() || '0'}</td>
                          <td className="text-right">{row.shiftB?.toLocaleString() || '0'}</td>
                          <td className="text-right">{row.shiftC?.toLocaleString() || '0'}</td>
                          <td className="text-right font-bold">
                            {(row.totalProduction || ((row.shiftA || 0) + (row.shiftB || 0) + (row.shiftC || 0))).toLocaleString()}
                          </td>
                          <td>{row.remarks}</td>
                        </tr>
                      ))}
                    </tbody>
                    <tfoot>
                      <tr className="bg-gray-100 font-bold border-t-2">
                        <td className="text-right uppercase">Group Total:</td>
                        <td className="text-right">{groupItems.reduce((acc, curr) => acc + (curr.shiftA || 0), 0).toLocaleString()}</td>
                        <td className="text-right">{groupItems.reduce((acc, curr) => acc + (curr.shiftB || 0), 0).toLocaleString()}</td>
                        <td className="text-right">{groupItems.reduce((acc, curr) => acc + (curr.shiftC || 0), 0).toLocaleString()}</td>
                        <td className="text-right bg-yellow-100">{grandTotal.toLocaleString()}</td>
                        <td></td>
                      </tr>
                    </tfoot>
                  </table>
                </div>

                <div className="mt-1 overflow-hidden border border-border/50 rounded-md print:border-black print:rounded-none bg-muted/10 print:bg-transparent break-inside-avoid">
                  <table className="w-full text-sm print:text-[6pt] border-collapse print-table">
                    <tbody className="divide-x divide-border/50 print:divide-black">
                      <tr>
                        <td className="px-4 py-2 font-bold uppercase text-muted-foreground print:text-black w-1/6">Grand Total</td>
                        <td className="px-4 py-2 font-bold text-primary print:text-black text-right bg-background print:bg-transparent w-1/6">
                          {grandTotal.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-2 font-bold uppercase text-muted-foreground print:text-black w-1/6">UpToDate</td>
                        <td className="px-4 py-2 font-bold text-blue-600 print:text-black text-right bg-background print:bg-transparent w-1/6">
                          {upToDate.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                        <td className="px-4 py-2 font-bold uppercase text-muted-foreground print:text-black w-1/6">Avg Per Day</td>
                        <td className="px-4 py-2 font-bold text-success print:text-black text-right bg-background print:bg-transparent w-1/6">
                          {avgPerDay.toLocaleString(undefined, { minimumFractionDigits: 2, maximumFractionDigits: 2 })}
                        </td>
                      </tr>
                    </tbody>
                  </table>
                </div>
              </div>
            );
          })}
        </div>
      }
    >
      <div className="space-y-6 mb-6 print:hidden">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Total Production</span>
            <span className="text-2xl font-bold font-mono text-primary">{totalProduction.toLocaleString()} <span className="text-sm font-normal text-muted-foreground">Mtr</span></span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Highest Prod</span>
            <span className="text-2xl font-bold font-mono text-success">{highestProd.toLocaleString()}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Machines Reporting</span>
            <span className="text-2xl font-bold font-mono">{filteredData.length}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Avg Production</span>
            <span className="text-2xl font-bold font-mono text-blue-600">{avgProd.toFixed(1)} <span className="text-sm font-normal text-muted-foreground">Avg</span></span>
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
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            showSearch={!isPrintHub}
            onRefresh={fetchData}
            loading={loading}
            showShift={false}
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

      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onUpload={handleImport}
        title="Import Sizing & Warping Production Data"
        sampleFileLink="/templates/Machine_Wise_Template.xlsx"
        expectedColumns={['date', 'machineName', 'shiftA', 'shiftB', 'shiftC', 'remarks']}
        validationRules={[
          "File cannot be empty.",
          "Only valid Loom Numbers are accepted.",
          "Shift A, Shift B, and Shift C production must be numerical.",
          "Dates must be standardized (e.g., YYYY-MM-DD)."
        ]}
      />

      <MachineWiseForm
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddEntry}
      />

      <MachineWiseForm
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
              This will permanently delete this machine production entry. This action cannot be undone.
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
              Are you sure you want to delete <span className="font-bold">ALL</span> production records for 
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
