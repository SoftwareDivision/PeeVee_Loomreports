import { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Download, Printer, Gauge } from 'lucide-react';
import { getUtcNow, getUtcPayloadDateString } from '@/utils/dateUtils';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface ShiftWiseRPMData {
  loomNo: string;
  varietyPick: string;
  shiftAMeter: number;
  shiftBMeter: number;
  shiftCMeter: number;
  shiftAEff: number;
  shiftBEff: number;
  shiftCEff: number;
  averageMeter: number;
  averageEfficiency: number;
}

export default function ShiftWiseRPMReport() {
  const [data, setData] = useState<ShiftWiseRPMData[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalAverageMeter, setTotalAverageMeter] = useState<number>(0);
  const [totalAverageEfficiency, setTotalAverageEfficiency] = useState<number>(0);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(subDays(getUtcNow(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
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
        queryParams = `date=${getUtcPayloadDateString(getUtcNow())}`;
      }

      const res = await api.get(`/api/Reports/shift-wise-rpm?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.data || []);
        setTotalAverageMeter(json.totalAverageMeter || 0);
        setTotalAverageEfficiency(json.totalAverageEfficiency || 0);
      } else {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to fetch report data');
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to fetch report");
      setData([]);
      setTotalAverageMeter(0);
      setTotalAverageEfficiency(0);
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
      item.loomNo.toLowerCase().includes(lower) ||
      item.varietyPick.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'loomNo', header: 'Loom No' },
        { key: 'varietyPick', header: 'Variety/Pick' },
        { key: 'shiftAMeter', header: 'Shift A Meter' },
        { key: 'shiftBMeter', header: 'Shift B Meter' },
        { key: 'shiftCMeter', header: 'Shift C Meter' },
        { key: 'shiftAEff', header: 'Shift A Eff (%)' },
        { key: 'shiftBEff', header: 'Shift B Eff (%)' },
        { key: 'shiftCEff', header: 'Shift C Eff (%)' },
        { key: 'averageMeter', header: 'Average Meter' },
        { key: 'averageEfficiency', header: 'Average Eff (%)' },
      ],
      filename: `shift-wise-rpm-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Shift-wise RPM Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'
  });

  const columns = [
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    { key: 'varietyPick' as const, header: 'Variety/Pick', sortable: true },
    { key: 'shiftAMeter' as const, header: 'Shift A Meter', align: 'right' as const, sortable: true, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'shiftBMeter' as const, header: 'Shift B Meter', align: 'right' as const, sortable: true, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'shiftCMeter' as const, header: 'Shift C Meter', align: 'right' as const, sortable: true, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'shiftAEff' as const, header: 'Shift A Eff (%)', align: 'right' as const, sortable: true, render: (v: unknown) => `${Number(v || 0).toFixed(2)}%` },
    { key: 'shiftBEff' as const, header: 'Shift B Eff (%)', align: 'right' as const, sortable: true, render: (v: unknown) => `${Number(v || 0).toFixed(2)}%` },
    { key: 'shiftCEff' as const, header: 'Shift C Eff (%)', align: 'right' as const, sortable: true, render: (v: unknown) => `${Number(v || 0).toFixed(2)}%` },
    { key: 'averageMeter' as const, header: 'Average Meter', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'averageEfficiency' as const, header: 'Average Eff (%)', align: 'right' as const, render: (v: unknown) => `${Number(v || 0).toFixed(2)}%` },
  ];

  return (
    <ReportContainer
      title="Shift-wise RPM Report"
      description={`Shift-wise production analysis with RPM and efficiency metrics • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px] w-full overflow-x-auto">
          <div style={{ minWidth: Math.max(800, filteredData.length * 60) }} className="h-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="loomNo"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  angle={-45}
                  textAnchor="end"
                  interval={0}
                  height={60}
                  label={{ value: 'Loom No', position: 'insideBottom', offset: -10 }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  label={{ value: 'Value', angle: -90, position: 'insideLeft' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                />
                <Legend />
                <Bar dataKey="shiftAMeter" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Shift A Meter">
                  <LabelList dataKey="shiftAMeter" position="top" formatter={(value: number) => value.toLocaleString()} angle={-90} offset={12} style={{ fontSize: '10px', fill: 'hsl(var(--foreground))' }} />
                </Bar>
                <Bar dataKey="shiftBMeter" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} name="Shift B Meter">
                  <LabelList dataKey="shiftBMeter" position="top" formatter={(value: number) => value.toLocaleString()} angle={-90} offset={12} style={{ fontSize: '10px', fill: 'hsl(var(--foreground))' }} />
                </Bar>
                <Bar dataKey="shiftCMeter" fill="#82ca9d" radius={[4, 4, 0, 0]} name="Shift C Meter">
                  <LabelList dataKey="shiftCMeter" position="top" formatter={(value: number) => value.toLocaleString()} angle={-90} offset={12} style={{ fontSize: '10px', fill: 'hsl(var(--foreground))' }} />
                </Bar>
              </BarChart>
            </ResponsiveContainer>
          </div>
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
              }
            `}} />
          </div>

          <div className="print:hidden">
            <DataTable
              data={filteredData}
              columns={[
                { key: 'srNo', header: 'Sr No.', align: 'center', render: (_, __, index) => index + 1 },
                { key: 'loomNo', header: 'Loom No', sortable: true },
                { key: 'varietyPick', header: 'Variety/Pick', sortable: true },
                { key: 'shiftAMeter', header: 'Shift A Meter', align: 'right', sortable: true, render: (v) => Number(v || 0).toLocaleString() },
                { key: 'shiftBMeter', header: 'Shift B Meter', align: 'right', sortable: true, render: (v) => Number(v || 0).toLocaleString() },
                { key: 'shiftCMeter', header: 'Shift C Meter', align: 'right', sortable: true, render: (v) => Number(v || 0).toLocaleString() },
                { key: 'shiftAEff', header: 'Shift A Eff (%)', align: 'right', sortable: true, render: (v) => `${Number(v || 0).toFixed(2)}%` },
                { key: 'shiftBEff', header: 'Shift B Eff (%)', align: 'right', sortable: true, render: (v) => `${Number(v || 0).toFixed(2)}%` },
                { key: 'shiftCEff', header: 'Shift C Eff (%)', align: 'right', sortable: true, render: (v) => `${Number(v || 0).toFixed(2)}%` },
                { key: 'averageMeter', header: 'Average Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                { key: 'averageEfficiency', header: 'Average Eff (%)', align: 'right', render: (v) => `${Number(v || 0).toFixed(2)}%` },
              ]}
              keyField="loomNo"
            />
          </div>

          <div className="hidden print:block break-inside-avoid">
            <table className="print-table print-text">
              <thead>
                <tr className="bg-gray-100 font-bold uppercase">
                  <th className="text-center w-8">Sr No.</th>
                  <th className="text-left w-16">Loom No</th>
                  <th className="text-left w-24">Variety/Pick</th>
                  <th className="text-right w-16">Shift A Meter</th>
                  <th className="text-right w-16">Shift B Meter</th>
                  <th className="text-right w-16">Shift C Meter</th>
                  <th className="text-right w-16">Shift A Eff (%)</th>
                  <th className="text-right w-16">Shift B Eff (%)</th>
                  <th className="text-right w-16">Shift C Eff (%)</th>
                  <th className="text-right w-20">Average Meter</th>
                  <th className="text-right w-20">Average Eff (%)</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, index) => (
                  <tr key={row.loomNo + index.toString()}>
                    <td className="text-center">{index + 1}</td>
                    <td>{row.loomNo}</td>
                    <td>{row.varietyPick}</td>
                    <td className="text-right">{Number(row.shiftAMeter || 0).toLocaleString()}</td>
                    <td className="text-right">{Number(row.shiftBMeter || 0).toLocaleString()}</td>
                    <td className="text-right">{Number(row.shiftCMeter || 0).toLocaleString()}</td>
                    <td className="text-right">{Number(row.shiftAEff || 0).toFixed(2)}%</td>
                    <td className="text-right">{Number(row.shiftBEff || 0).toFixed(2)}%</td>
                    <td className="text-right">{Number(row.shiftCEff || 0).toFixed(2)}%</td>
                    <td className="text-right font-bold">{Number(row.averageMeter || 0).toLocaleString()}</td>
                    <td className="text-right font-bold">{Number(row.averageEfficiency || 0).toFixed(2)}%</td>
                  </tr>
                ))}
              </tbody>
              <tfoot>
                <tr className="bg-gray-100 font-bold">
                  <td colSpan={9} className="text-right uppercase">Total Average:</td>
                  <td className="text-right bg-yellow-100">
                    {totalAverageMeter.toLocaleString()}
                  </td>
                  <td className="text-right bg-yellow-100">
                    {totalAverageEfficiency.toFixed(2)}%
                  </td>
                </tr>
              </tfoot>
            </table>
          </div>

          <div className="mt-4 p-4 bg-muted/50 rounded-lg border border-border print:hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-semibold">
              <div className="flex justify-between items-center">
                <span>Total Average Meter:</span>
                <span className="text-primary">{totalAverageMeter.toLocaleString()} mtrs</span>
              </div>
              <div className="flex justify-between items-center">
                <span>Total Average Efficiency:</span>
                <span className="text-primary">{totalAverageEfficiency.toFixed(2)}%</span>
              </div>
            </div>
          </div>
        </div>
      }
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          showShift={false}
          onRefresh={fetchData}
          loading={loading}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          showSearch={true}
          className="flex-1"
        />
      </div>
    </ReportContainer>
  );
}