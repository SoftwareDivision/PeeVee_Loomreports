import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { RefreshCw, Filter, Printer, Download, Plus, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { MachineWiseForm } from '@/components/reports/forms/MachineWiseForm';

interface MachineProductionData {
  id: number;
  date: string;
  machineName: string;
  shiftA: number;
  shiftB: number;
  shiftC: number;
  isManualEntry: boolean;
}

export default function MachineWiseReport() {
  const [data, setData] = useState<MachineProductionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(new Date());
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { hasPermission } = useAuth();
  const canWrite = hasPermission('write:machine-wise') || true;

  const fetchData = async () => {
    setLoading(true);
    try {
      const res = await api.get(`/api/Reports/machine-wise?date=${format(date, 'yyyy-MM-dd')}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.machines || []);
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
  }, [date]);

  const handleExport = () => {
    if (!data.length) return;
    const csvHeader = 'Machine,Shift A,Shift B,Shift C,Total\n';
    const csvRows = data.map(item => {
      const total = (item.shiftA || 0) + (item.shiftB || 0) + (item.shiftC || 0);
      return `${item.machineName},${item.shiftA},${item.shiftB},${item.shiftC},${total}`
    }).join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `machine-wise-${format(date, 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  const handleImport = async (importedData: any[]) => {
    try {
      const payload = importedData.map(d => ({
        ...d,
        date: new Date(d.date).toISOString(),
        shiftA: Number(d.shiftA || 0),
        shiftB: Number(d.shiftB || 0),
        shiftC: Number(d.shiftC || 0),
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


  // Chart Data: Summarize Production by Shift
  const chartData = [
    { name: 'Shift A', Production: data.reduce((acc, curr) => acc + (curr.shiftA || 0), 0) },
    { name: 'Shift B', Production: data.reduce((acc, curr) => acc + (curr.shiftB || 0), 0) },
    { name: 'Shift C', Production: data.reduce((acc, curr) => acc + (curr.shiftC || 0), 0) },
  ];

  const columns = [
    { key: 'machineName' as const, header: 'Machine Name', sortable: true },
    { key: 'shiftA' as const, header: 'Shift A', align: 'right' as const, render: (v: unknown) => (v as number)?.toLocaleString() },
    { key: 'shiftB' as const, header: 'Shift B', align: 'right' as const, render: (v: unknown) => (v as number)?.toLocaleString() },
    { key: 'shiftC' as const, header: 'Shift C', align: 'right' as const, render: (v: unknown) => (v as number)?.toLocaleString() },
    {
      key: 'total' as const, header: 'Total', align: 'right' as const, render: (_: unknown, row: MachineProductionData) =>
        ((row.shiftA || 0) + (row.shiftB || 0) + (row.shiftC || 0)).toLocaleString()
    },
  ];

  return (
    <ReportContainer
      title="Machine Production Report"
      description={`Production details per machine • ${format(date, 'MMM d, yyyy')}`}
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
              <Bar dataKey="Production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={80} />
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
          onRefresh={fetchData}
          loading={loading}
          showShift={false}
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
