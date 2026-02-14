import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { RefreshCw, Filter, Plus, Printer, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { DetentionForm } from '@/components/reports/forms/DetentionForm';

interface DetentionData {
  id: number;
  date: string;
  shift: string;
  loomNo: number;
  beamKnotting: number;
  beamGaitting: number;
  electrical: number;
  general: number;
  powerFailure: number;
  compressor: number;
  labourShort: number;
  other: number;
  remarks: string;
}

export default function DetentionReport() {
  const [data, setData] = useState<DetentionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(new Date());
  const [shift, setShift] = useState<string>("All");
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { hasPermission } = useAuth();
  const canWrite = hasPermission('write:detentions') || true;

  const fetchData = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        date: format(date, 'yyyy-MM-dd'),
        ...(shift !== "All" && { shift })
      });

      const res = await api.get(`/api/Reports/detentions?${query}`);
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
  }, [date, shift]);

  const handleExport = () => {
    if (!data.length) return;
    const csvHeader = 'Loom No,Beam Ktg,Beam Gtg,Ele,Gen,Pwr Fail,Comp,Labor,Other,Remarks\n';
    const csvRows = data.map(r =>
      `${r.loomNo},${r.beamKnotting},${r.beamGaitting},${r.electrical},${r.general},${r.powerFailure},${r.compressor},${r.labourShort},${r.other},"${r.remarks || ''}"`
    ).join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `detention-report-${format(date, 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  const handleImport = async (importedData: any[]) => {
    try {
      const payload = importedData.map(d => ({
        ...d,
        date: new Date(d.date).toISOString(),
        loomNo: Number(d.loomNo),
        beamKnotting: Number(d.beamKnotting || 0),
        beamGaitting: Number(d.beamGaitting || 0),
        electrical: Number(d.electrical || 0),
        general: Number(d.general || 0),
        powerFailure: Number(d.powerFailure || 0),
        compressor: Number(d.compressor || 0),
        labourShort: Number(d.labourShort || 0),
        other: Number(d.other || 0),
      }));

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
        date: new Date(entryData.date).toISOString(),
        loomNo: Number(entryData.loomNo),
        beamKnotting: Number(entryData.beamKnotting || 0),
        beamGaitting: Number(entryData.beamGaitting || 0),
        electrical: Number(entryData.electrical || 0),
        general: Number(entryData.general || 0),
        powerFailure: Number(entryData.powerFailure || 0),
        compressor: Number(entryData.compressor || 0),
        labourShort: Number(entryData.labourShort || 0),
        other: Number(entryData.other || 0),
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

  // Chart Data: Sum by Reason
  // This aggregation assumes we want totals for the filtered view
  const chartData = [
    { name: 'Beam Ktg', value: data.reduce((acc, curr) => acc + (curr.beamKnotting || 0), 0) },
    { name: 'Beam Gtg', value: data.reduce((acc, curr) => acc + (curr.beamGaitting || 0), 0) },
    { name: 'Electrical', value: data.reduce((acc, curr) => acc + (curr.electrical || 0), 0) },
    { name: 'General', value: data.reduce((acc, curr) => acc + (curr.general || 0), 0) },
    { name: 'Pwr Fail', value: data.reduce((acc, curr) => acc + (curr.powerFailure || 0), 0) },
    { name: 'Compressor', value: data.reduce((acc, curr) => acc + (curr.compressor || 0), 0) },
    { name: 'Labor', value: data.reduce((acc, curr) => acc + (curr.labourShort || 0), 0) },
    { name: 'Other', value: data.reduce((acc, curr) => acc + (curr.other || 0), 0) },
  ].filter(d => d.value > 0);

  const columns = [
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    { key: 'beamKnotting' as const, header: 'Beam Ktg', align: 'right' as const },
    { key: 'beamGaitting' as const, header: 'Beam Gtg', align: 'right' as const },
    { key: 'electrical' as const, header: 'Electrical', align: 'right' as const },
    { key: 'general' as const, header: 'General', align: 'right' as const },
    { key: 'powerFailure' as const, header: 'Pwr Fail', align: 'right' as const },
    { key: 'compressor' as const, header: 'Comp', align: 'right' as const },
    { key: 'labourShort' as const, header: 'Labor', align: 'right' as const },
    { key: 'other' as const, header: 'Other', align: 'right' as const },
    { key: 'remarks' as const, header: 'Remarks' },
  ];

  return (
    <ReportContainer
      title="Detention Report"
      description={`Stop minutes analysis • ${format(date, 'MMM d, yyyy')}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
              />
              <Legend />
              <Bar dataKey="value" name="Minutes" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} barSize={50} />
            </BarChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={<DataTable data={data} columns={columns} />}
    >
      <div className="mb-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <ReportFilterBar
          date={date}
          onDateChange={setDate}
          shift={shift}
          onShiftChange={setShift}
          onRefresh={fetchData}
          loading={loading}
          showShift={true}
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
      />

      <DetentionForm
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddEntry}
      />
    </ReportContainer>
  );
}
