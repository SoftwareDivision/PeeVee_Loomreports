import { useState, useEffect, useMemo } from 'react';
import { ReportProps } from '@/types/reports';
import { RefreshCw, Download, Printer, BarChart3 } from 'lucide-react';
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

interface SortWiseProductionData {
  sortName: string;
  avgSpeed: number;
  todayMeters: number;
  upToDateMeters: number;
}

export default function SortWiseProductionReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<SortWiseProductionData[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalTodayMeters, setTotalTodayMeters] = useState<number>(0);
  const [totalUpToDateMeters, setTotalUpToDateMeters] = useState<number>(0);
  
  const [date, setDate] = useState<Date>(propDate || subDays(getUtcNow(), 1));
  const [shift, setShift] = useState<string>(propShift || 'All');

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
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

      const res = await api.get(`/api/Reports/sort-wise-production?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.data || []);
        setTotalTodayMeters(json.totalTodayMeters || 0);
        setTotalUpToDateMeters(json.totalUpToDateMeters || 0);
      } else {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to fetch report data');
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to fetch report");
      setData([]);
      setTotalTodayMeters(0);
      setTotalUpToDateMeters(0);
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
      item.sortName.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'sortName', header: 'Sort Name' },
        { key: 'avgSpeed', header: 'Avg Speed (RPM)' },
        { key: 'todayMeters', header: 'Today\'s Meter' },
        { key: 'upToDateMeters', header: 'Up To Date Meter' },
      ],
      filename: `sort-wise-production-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Sort Wise Production Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
  });

  const columns = [
    { key: 'sortName' as const, header: 'Sort Name', sortable: true },
    { key: 'avgSpeed' as const, header: 'Avg Speed (RPM)', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'todayMeters' as const, header: 'Today\'s Meter', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'upToDateMeters' as const, header: 'Up To Date Meter', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
  ];

  // Split data into columns for print (side-by-side tables) - 6 columns as requested
  const printChunks = useMemo(() => {
    const totalCount = filteredData.length;
    const chunkSize = Math.ceil(totalCount / 6);
    const chunks = [];
    
    for (let i = 0; i < 6; i++) {
      const startIndex = i * chunkSize;
      const chunk = filteredData.slice(startIndex, startIndex + chunkSize);
      chunks.push(chunk.map((val, idx) => ({ ...val, originalIndex: startIndex + idx + 1 })));
    }
    return chunks;
  }, [filteredData]);

  return (
    <ReportContainer
      title="Sort Wise Production Report"
      description={`Production analysis by sort categories • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px] w-full overflow-x-auto">
          <div style={{ minWidth: Math.max(800, filteredData.length * 80) }} className="h-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="sortName"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  angle={-45}
                  textAnchor="end"
                  interval={0}
                  height={60}
                  label={{ value: 'Sort Name', position: 'insideBottom', offset: -10 }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  label={{ value: 'Meters', angle: -90, position: 'insideLeft' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                  formatter={(value: number) => [value.toLocaleString(), 'Meters']}
                />
                <Legend />
                <Bar dataKey="todayMeters" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Today's Meter">
                  <LabelList dataKey="todayMeters" position="top" formatter={(value: number) => value.toLocaleString()} />
                </Bar>
                <Bar dataKey="upToDateMeters" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} name="Up To Date Meter">
                  <LabelList dataKey="upToDateMeters" position="top" formatter={(value: number) => value.toLocaleString()} />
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
                @page { size: landscape !important; margin: 0.3cm !important; }
                .print-text { font-size: 5.5pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.4pt solid black; }
                .print-table th, .print-table td { border: 0.4pt solid black; padding: 1px 2px !important; line-height: 1.0; }
              }
            `}} />
          </div>

          <div className="print:hidden">
            <DataTable
              data={filteredData}
              columns={[
                { key: 'srNo', header: 'Sr No.', align: 'center', render: (_, __, index) => index + 1 },
                { key: 'sortName', header: 'Sort Name', sortable: true },
                { key: 'avgSpeed', header: 'Avg Speed (RPM)', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                { key: 'todayMeters', header: 'Today\'s Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                { key: 'upToDateMeters', header: 'Up To Date Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
              ]}
              keyField="sortName"
            />
          </div>

          <div className="hidden print:block">
            <div className="grid grid-cols-6 gap-x-2 gap-y-2">
              {printChunks.map((chunk, chunkIdx) => (
                <div key={chunkIdx} className="break-inside-avoid">
                  {chunk.length > 0 && (
                    <table className="print-table print-text">
                      <thead>
                        <tr className="bg-gray-100 font-bold uppercase">
                          <th className="text-center w-[10%]">Sr</th>
                          <th className="text-left w-[36%]">Sort</th>
                          <th className="text-right w-[16%]">Spd</th>
                          <th className="text-right w-[18%]">Tdy</th>
                          <th className="text-right w-[20%]">UTD</th>
                        </tr>
                      </thead>
                      <tbody>
                        {chunk.map((row) => (
                          <tr key={`${row.sortName}-${row.originalIndex}`}>
                            <td className="text-center font-bold text-gray-500">{row.originalIndex}</td>
                            <td className="font-medium truncate">{row.sortName}</td>
                            <td className="text-right">{Number(row.avgSpeed || 0).toLocaleString()}</td>
                            <td className="text-right">{Number(row.todayMeters || 0).toLocaleString()}</td>
                            <td className="text-right">{Number(row.upToDateMeters || 0).toLocaleString()}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  )}
                </div>
              ))}
            </div>

            {/* Print Totals Summary - Single wide row at the bottom */}
            <div className="mt-4 flex justify-end">
              <div className="grid grid-cols-2 gap-4 w-1/2 print-text border-t-2 border-black pt-2">
                <div className="flex justify-between font-bold">
                  <span>Today Total:</span>
                  <span>{totalTodayMeters.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
                </div>
                <div className="flex justify-between font-bold">
                  <span>UTD Total:</span>
                  <span>{totalUpToDateMeters.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</span>
                </div>
              </div>
            </div>
          </div>

          <div className="mt-4 p-4 bg-muted/50 rounded-lg border border-border print:hidden">
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4 font-semibold">
              <div className="flex justify-between items-center">
                <span>Total Today's Meters:</span>
                <span className="text-primary">{totalTodayMeters.toLocaleString()} mtrs</span>
              </div>
              <div className="flex justify-between items-center">
                <span>Total Up To Date Meters:</span>
                <span className="text-primary">{totalUpToDateMeters.toLocaleString()} mtrs</span>
              </div>
            </div>
          </div>
        </div>
      }
    >
      <div className="flex flex-col sm:flex-row items-center justify-between gap-4 mb-4">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={isPrintHub ? undefined : setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          onRefresh={fetchData}
          loading={loading}
          showShift={false}
          showSearch={!isPrintHub}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          className="flex-1"
        />
      </div>
    </ReportContainer>
  );
}