import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcPayloadDateString } from '@/utils/dateUtils';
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
import { DetentionForm } from '@/components/reports/forms/DetentionForm';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface DetentionData {
  id: number;
  date: string;
  shift: string;
  loomNo: string;
  beamKnotting: number;
  beamGaitting: number;
  electrical: number;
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
        { key: 'beamKnotting', header: 'Beam Knotting' },
        { key: 'electrical', header: 'Electrical' },
        { key: 'mechanical', header: 'Mechanical' },
        { key: 'other', header: 'Other' },
        { key: 'totalDetention', header: 'Total' },
        { key: 'remarks', header: 'Remarks' },
      ],
      filename: `detention-report-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Detention Report',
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
          electrical: Number(d.electrical || 0),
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

  const handleAddEntry = async (entryData: any) => {
    try {
      const payload = {
        ...entryData,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
        loomNo: String(entryData.loomNo),
        beamKnotting: Number(entryData.beamKnotting || 0),
        beamGaitting: Number(entryData.beamGaitting || 0),
        electrical: Number(entryData.electrical || 0),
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
    { name: 'Beam Knotting', value: filteredData.reduce((acc, curr) => acc + curr.beamKnotting, 0) },
    { name: 'Beam Gaitting', value: filteredData.reduce((acc, curr) => acc + curr.beamGaitting, 0) },
    { name: 'Electrical', value: filteredData.reduce((acc, curr) => acc + curr.electrical, 0) },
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
    { key: 'beamKnotting' as const, header: 'Beam Knotting', align: 'right' as const },
    { key: 'beamGaitting' as const, header: 'Beam Gaitting', align: 'right' as const },
    { key: 'electrical' as const, header: 'Electrical', align: 'right' as const },
    { key: 'general' as const, header: 'General', align: 'right' as const },
    { key: 'powerFailure' as const, header: 'Power Failure', align: 'right' as const },
    { key: 'compressor' as const, header: 'Compressor', align: 'right' as const },
    { key: 'labourShort' as const, header: 'Labour Short', align: 'right' as const },
    { key: 'other' as const, header: 'Other', align: 'right' as const },
    { key: 'totalDetention' as const, header: 'Total (Min)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(0) },
    { key: 'remarks' as const, header: 'Remarks' },
  ];

  return (
    <ReportContainer
      title="Detention Report"
      description={`Daily activity log • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="print-landscape">
        <div className="no-print">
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
        </div>

        <div className="print-break-inside-avoid">
          <div className="print:hidden">
            <DataTable data={filteredData} columns={columns} className="print-compact" />
          </div>

          <div className="hidden print:block">
            <table className="w-full border-collapse border border-gray-300 print-compact-table">
              <thead>
                <tr className="bg-gray-100">
                  <th className="border border-gray-300 text-left">Date</th>
                  <th className="border border-gray-300 text-center">Shift</th>
                  <th className="border border-gray-300 text-center">Loom No</th>
                  <th className="border border-gray-300 text-right">Beam Knotting</th>
                  <th className="border border-gray-300 text-right">Beam Gaitting</th>
                  <th className="border border-gray-300 text-right">Electrical</th>
                  <th className="border border-gray-300 text-right">General</th>
                  <th className="border border-gray-300 text-right">Power Failure</th>
                  <th className="border border-gray-300 text-right">Compressor</th>
                  <th className="border border-gray-300 text-right">Labour Short</th>
                  <th className="border border-gray-300 text-right">Other</th>
                  <th className="border border-gray-300 text-left">Remarks</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, i) => (
                  <tr key={i}>
                    <td className="border border-gray-300">{format(new Date(row.date.includes('T') ? row.date : `${row.date}T00:00:00`), 'dd-MMM-yyyy')}</td>
                    <td className="border border-gray-300 text-center">{row.shift}</td>
                    <td className="border border-gray-300 text-center">{row.loomNo}</td>
                    <td className="border border-gray-300 text-right">{row.beamKnotting}</td>
                    <td className="border border-gray-300 text-right">{row.beamGaitting}</td>
                    <td className="border border-gray-300 text-right">{row.electrical}</td>
                    <td className="border border-gray-300 text-right">{row.general}</td>
                    <td className="border border-gray-300 text-right">{row.powerFailure}</td>
                    <td className="border border-gray-300 text-right">{row.compressor}</td>
                    <td className="border border-gray-300 text-right">{row.labourShort}</td>
                    <td className="border border-gray-300 text-right">{row.other}</td>
                    <td className="border border-gray-300">{row.remarks}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        </div>

        <div className="no-print">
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
            title="Import Detention Data"
            sampleFileLink="/templates/Detention_Report_Template.xlsx"
            expectedColumns={['date', 'shift', 'loomNo', 'beamKnotting', 'beamGaitting', 'electrical', 'general', 'powerFailure', 'compressor', 'labourShort', 'other', 'remarks']}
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
        </div>
      </div>
    </ReportContainer>
  );
}
