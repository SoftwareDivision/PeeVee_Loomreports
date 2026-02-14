import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { RefreshCw, Filter, Plus, PieChart as PieChartIcon, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip as RechartsTooltip, Legend } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { KnottingGaittingForm } from '@/components/reports/forms/KnottingGaittingForm';

interface KnottingGaittingData {
  id: number;
  date: string;
  shift: string;
  loomNo: number;
  activityType: string; // "Knotting" or "Gaitting"
  timeHours: number;
  remarks: string;
  isManualEntry: boolean;
}

const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042'];

export default function KnottingGaittingReport() {
  const [data, setData] = useState<KnottingGaittingData[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(new Date());
  const [shift, setShift] = useState<string>("All");
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { hasPermission } = useAuth();
  const canWrite = hasPermission('write:knotting-gaitting') || true; // Default to true for now if no permission system

  const fetchData = async () => {
    setLoading(true);
    try {
      const query = new URLSearchParams({
        date: format(date, 'yyyy-MM-dd'),
        ...(shift !== "All" && { shift })
      });

      const res = await api.get(`/api/Reports/knotting-gaitting?${query}`);
      if (res.ok) {
        const json = await res.json();
        setData(json); // API returns array directly now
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
    const csvHeader = 'Date,Shift,Loom No,Activity,Time (Hrs),Remarks\n';
    const csvRows = data.map(r =>
      `${format(new Date(r.date), 'dd-MMM-yyyy')},${r.shift},${r.loomNo},${r.activityType},${r.timeHours},"${r.remarks || ''}"`
    ).join('\n');

    const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `knotting-gaitting-${format(date, 'yyyy-MM-dd')}.csv`;
    a.click();
    URL.revokeObjectURL(url);
  };

  const handlePrint = () => window.print();

  const handleImport = async (importedData: any[]) => {
    try {
      // Map imported data to match backend model if necessary
      // Ensure structure matches KnottingGaittingData
      const payload = importedData.map(d => ({
        ...d,
        date: new Date(d.date).toISOString(), // Ensure ISO string
        loomNo: Number(d.loomNo),
        timeHours: Number(d.timeHours),
        // Ensure other fields match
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
    try {
      const payload = {
        ...entryData,
        date: new Date(entryData.date).toISOString(),
        loomNo: Number(entryData.loomNo),
        timeHours: Number(entryData.timeHours)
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

  // Chart Data
  const chartData = [
    { name: 'Knotting', value: data.filter(d => d.activityType === 'Knotting').length },
    { name: 'Gaitting', value: data.filter(d => d.activityType === 'Gaitting').length },
    { name: 'Other', value: data.filter(d => d.activityType !== 'Knotting' && d.activityType !== 'Gaitting').length }
  ].filter(d => d.value > 0);

  const columns = [
    { key: 'date' as const, header: 'Date', render: (val: unknown) => format(new Date(val as string), 'dd-MMM-yyyy') },
    { key: 'shift' as const, header: 'Shift' },
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    {
      key: 'activityType' as const, header: 'Activity', render: (val: unknown) => (
        <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium ${val === 'Knotting' ? 'bg-blue-100 text-blue-800' : 'bg-purple-100 text-purple-800'}`}>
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
      description={`Daily activity log • ${format(date, 'MMM d, yyyy')}`}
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
                  label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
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
      tableView={<DataTable data={data} columns={columns} />}
    >
      <div className="mb-4 flex flex-col sm:flex-row items-center justify-between gap-4">
        <div className="flex items-center gap-2">
          <div className="flex items-center gap-2 bg-card p-2 rounded border">
            <Filter className="h-4 w-4 text-muted-foreground" />
            <input
              type="date"
              value={format(date, 'yyyy-MM-dd')}
              onChange={(e) => e.target.value && setDate(new Date(e.target.value))}
              className="bg-transparent border-none focus:outline-none text-sm w-[130px]"
            />
          </div>
          <select
            className="h-9 rounded-md border border-input bg-transparent px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-ring"
            value={shift}
            onChange={(e) => setShift(e.target.value)}
          >
            <option value="All">All Shifts</option>
            <option value="A">Shift A</option>
            <option value="B">Shift B</option>
            <option value="C">Shift C</option>
          </select>
          <Button variant="outline" size="sm" onClick={fetchData}>
            <RefreshCw className={`h-4 w-4 mr-2 ${loading ? 'animate-spin' : ''}`} /> Refresh
          </Button>
        </div>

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
