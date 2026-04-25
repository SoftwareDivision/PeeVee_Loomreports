import { useState, useEffect, useMemo } from 'react';
import { ReportProps } from '@/types/reports';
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
  varietyPickA: string;
  varietyPickB: string;
  varietyPickC: string;
  shiftAMeter: number;
  shiftBMeter: number;
  shiftCMeter: number;
  shiftAEff: number;
  shiftBEff: number;
  shiftCEff: number;
  averageMeter: number;
  averageEfficiency: number;
}

interface LoomGroup {
  groupId: number;
  groupName: string;
  loomRanges: string;
}


export default function ShiftWiseRPMReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<ShiftWiseRPMData[]>([]);
  const [groups, setGroups] = useState<LoomGroup[]>([]);
  const [loading, setLoading] = useState(true);
  const [totalAverageMeter, setTotalAverageMeter] = useState<number>(0);
  const [totalAverageEfficiency, setTotalAverageEfficiency] = useState<number>(0);
  const [shiftRPMs, setShiftRPMs] = useState({ a: 0, b: 0, c: 0 });
  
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

      const [res, groupsRes] = await Promise.all([
        api.get(`/api/Reports/shift-wise-rpm?${queryParams}`),
        api.get('/api/LoomGroups')
      ]);

      if (res.ok) {
        const json = await res.json();
        setData(json.data || []);
        setTotalAverageMeter(json.totalAverageMeter || 0);
        setTotalAverageEfficiency(json.totalAverageEfficiency || 0);
        setShiftRPMs({
          a: json.shiftARPM || 0,
          b: json.shiftBRPM || 0,
          c: json.shiftCRPM || 0
        });
      } else {
        const errorText = await res.text();
        throw new Error(errorText || 'Failed to fetch report data');
      }

      if (groupsRes.ok) {
        const groupsJson = await groupsRes.json();
        setGroups(groupsJson);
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

  // Helper for numeric loom sorting
  const numericSort = (a: string, b: string) => {
    const numA = parseInt(a.replace(/\D/g, ''), 10) || 0;
    const numB = parseInt(b.replace(/\D/g, ''), 10) || 0;
    if (numA !== numB) return numA - numB;
    return a.localeCompare(b);
  };

  // Client-side filtering and numeric sorting
  const filteredData = useMemo(() => {
    let result = data;
    if (searchTerm) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(item =>
        item.loomNo.toLowerCase().includes(lower) ||
        item.varietyPick.toLowerCase().includes(lower) ||
        item.varietyPickA.toLowerCase().includes(lower) ||
        item.varietyPickB.toLowerCase().includes(lower) ||
        item.varietyPickC.toLowerCase().includes(lower)
      );
    }
    return [...result].sort((a, b) => numericSort(a.loomNo, b.loomNo));
  }, [data, searchTerm]);

  // Group Data by Loom Groups (parsing ranges)
  const groupedData = useMemo(() => {
    const parseRanges = (rangesStr: string): Set<string> => {
      const set = new Set<string>();
      if (!rangesStr) return set;
      rangesStr.split(',').forEach(part => {
        const p = part.trim();
        if (p.includes('-')) {
          const [start, end] = p.split('-').map(n => parseInt(n.trim(), 10));
          if (!isNaN(start) && !isNaN(end)) {
            for (let i = start; i <= end; i++) set.add(i.toString());
          }
        } else if (p) {
          set.add(p);
        }
      });
      return set;
    };

    const groupMap: Record<string, { groupName: string, loomRanges: string, looms: ShiftWiseRPMData[] }> = {};
    
    // Initialize groups
    groups.forEach(g => {
      groupMap[g.groupName] = { groupName: g.groupName, loomRanges: g.loomRanges, looms: [] };
    });

    const unassignedGroup = "Other Looms";
    groupMap[unassignedGroup] = { groupName: unassignedGroup, loomRanges: "", looms: [] };

    filteredData.forEach(item => {
      let foundGroup = false;
      for (const group of groups) {
        const set = parseRanges(group.loomRanges);
        if (set.has(item.loomNo)) {
          groupMap[group.groupName].looms.push(item);
          foundGroup = true;
          break;
        }
      }
      if (!foundGroup) {
        groupMap[unassignedGroup].looms.push(item);
      }
    });

    // Remove empty groups and sort
    return Object.values(groupMap)
      .filter(g => g.looms.length > 0)
      .sort((a, b) => {
        if (a.groupName === unassignedGroup) return 1;
        if (b.groupName === unassignedGroup) return -1;
        // Use natural alphanumeric sort (Group 2 before Group 10)
        return a.groupName.localeCompare(b.groupName, undefined, { numeric: true, sensitivity: 'base' });
      });
  }, [filteredData, groups]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'loomNo', header: 'Loom No' },
        { key: 'varietyPickA', header: 'Shift A Variety' },
        { key: 'shiftAMeter', header: 'Shift A Meter' },
        { key: 'shiftAEff', header: 'Shift A Eff (%)' },
        { key: 'varietyPickB', header: 'Shift B Variety' },
        { key: 'shiftBMeter', header: 'Shift B Meter' },
        { key: 'shiftBEff', header: 'Shift B Eff (%)' },
        { key: 'varietyPickC', header: 'Shift C Variety' },
        { key: 'shiftCMeter', header: 'Shift C Meter' },
        { key: 'shiftCEff', header: 'Shift C Eff (%)' },
        { key: 'averageMeter', header: 'Average Meter' },
        { key: 'averageEfficiency', header: 'Average Eff (%)' },
      ],
      filename: `shift-wise-${format(date, 'yyyy-MM-dd')}`,
      sheetName: 'Shift-wise',
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Shift-wise Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'
  });

  // columns variable removed as it was unused and replaced by inline definitions

  return (
    <ReportContainer
      title="Shift-wise Report"
      description={`Shift-wise production analysis with RPM and efficiency metrics • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="space-y-6">
          <div className="flex flex-wrap items-center gap-x-8 gap-y-2 p-4 bg-primary/5 rounded-xl border border-primary/10 overflow-hidden relative">
            <div className="absolute top-0 left-0 w-1 h-full bg-primary" />
            <span className="text-sm font-bold text-primary flex items-center gap-2">
              <Gauge className="w-4 h-4 text-primary" />
              RPM found as :
            </span>
            <div className="flex flex-wrap gap-6 text-sm">
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Shift:A -</span>
                <span className="font-mono font-bold text-foreground bg-background px-2 py-0.5 rounded border border-border">{shiftRPMs.a.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Shift:B -</span>
                <span className="font-mono font-bold text-foreground bg-background px-2 py-0.5 rounded border border-border">{shiftRPMs.b.toFixed(2)}</span>
              </div>
              <div className="flex items-center gap-2">
                <span className="text-muted-foreground">Shift:C -</span>
                <span className="font-mono font-bold text-foreground bg-background px-2 py-0.5 rounded border border-border">{shiftRPMs.c.toFixed(2)}</span>
              </div>
            </div>
          </div>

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
                .print\\:page-break { break-after: page !important; page-break-after: always !important; }
                .break-inside-avoid { break-inside: avoid !important; }
                @page { size: landscape !important; margin: 2mm !important; }
                .print-text { font-size: 5.8pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.25pt solid black; }
                .print-table th, .print-table td { border: 0.15pt solid black; padding: 0.1mm 0.5mm; line-height: 1.0; }
              }
            `}} />
          </div>

          <div className="print:hidden space-y-8">
            <div className="flex flex-wrap items-center gap-x-8 gap-y-2 p-4 bg-primary/5 rounded-xl border border-primary/10 overflow-hidden relative">
              <div className="absolute top-0 left-0 w-1 h-full bg-primary" />
              <span className="text-sm font-bold text-primary flex items-center gap-2">
                <Gauge className="w-4 h-4" />
                RPM found as :
              </span>
              <div className="flex flex-wrap gap-6 text-sm">
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Shift:A -</span>
                  <span className="font-mono font-bold text-foreground bg-background px-2 py-0.5 rounded border border-border">{shiftRPMs.a.toFixed(2)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Shift:B -</span>
                  <span className="font-mono font-bold text-foreground bg-background px-2 py-0.5 rounded border border-border">{shiftRPMs.b.toFixed(2)}</span>
                </div>
                <div className="flex items-center gap-2">
                  <span className="text-muted-foreground">Shift:C -</span>
                  <span className="font-mono font-bold text-foreground bg-background px-2 py-0.5 rounded border border-border">{shiftRPMs.c.toFixed(2)}</span>
                </div>
              </div>
            </div>

            {groupedData.map((group) => (
              <div key={group.groupName} className="space-y-4">
                <div className="flex items-center gap-2">
                  <div className="h-4 w-1 bg-primary rounded-full" />
                  <h3 className="text-lg font-bold text-foreground">
                    {group.groupName} {group.loomRanges && `(${group.loomRanges})`}
                  </h3>
                  <span className="text-sm text-muted-foreground ml-2">
                    ({group.looms.length} Looms)
                  </span>
                </div>
                <DataTable
                  data={group.looms}
                  columns={[
                    { key: 'srNo', header: 'Sr No.', align: 'center', render: (_, __, index) => index + 1 },
                    { key: 'loomNo', header: 'Loom No' },
                    
                    // Shift A
                    { key: 'varietyPickA', header: 'A: Variety', render: (v) => <span className="text-[10px] uppercase font-medium">{String(v)}</span> },
                    { key: 'shiftAMeter', header: 'A: Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                    { key: 'shiftAEff', header: 'A: Eff', align: 'right', render: (v) => `${Number(v || 0).toFixed(2)}%` },
                    
                    // Shift B
                    { key: 'varietyPickB', header: 'B: Variety', render: (v) => <span className="text-[10px] uppercase font-medium">{String(v)}</span> },
                    { key: 'shiftBMeter', header: 'B: Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                    { key: 'shiftBEff', header: 'B: Eff', align: 'right', render: (v) => `${Number(v || 0).toFixed(2)}%` },
                    
                    // Shift C
                    { key: 'varietyPickC', header: 'C: Variety', render: (v) => <span className="text-[10px] uppercase font-medium">{String(v)}</span> },
                    { key: 'shiftCMeter', header: 'C: Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                    { key: 'shiftCEff', header: 'C: Eff', align: 'right', render: (v) => `${Number(v || 0).toFixed(2)}%` },
                    
                    { key: 'averageMeter', header: 'Avg Meter', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
                    { key: 'averageEfficiency', header: 'Avg Eff', align: 'right', render: (v) => `${Number(v || 0).toFixed(2)}%` },
                  ]}
                  keyField="loomNo"
                  pageSize={100}
                />
              </div>
            ))}
          </div>

          <div className="hidden print:block space-y-0.5">
            <div className="flex items-center gap-4 text-[6pt] font-bold uppercase mb-0.5 py-0.5 border-y border-black">
              <span>RPM found as :</span>
              <span>Shift:A - {shiftRPMs.a.toFixed(2)}</span>
              <span>Shift:B - {shiftRPMs.b.toFixed(2)}</span>
              <span>Shift:C - {shiftRPMs.c.toFixed(2)}</span>
            </div>
            
            {groupedData.map((group, index) => (
              <div key={group.groupName} className={`space-y-0 ${index < groupedData.length - 1 ? 'print:page-break' : ''}`}>
                <h3 className="text-[6.5pt] font-bold uppercase border-b border-black pb-0 mb-0.5">
                  {group.groupName} {group.loomRanges && `(${group.loomRanges})`}
                </h3>
                <table className="print-table print-text" style={{ tableLayout: 'fixed' }}>
                  <thead>
                    <tr className="bg-gray-100 font-bold uppercase text-center">
                      <th rowSpan={2} style={{ width: '25px' }}>Sr.</th>
                      <th rowSpan={2} style={{ width: '40px' }}>Loom</th>
                      <th colSpan={3} className="border-b">Shift A</th>
                      <th colSpan={3} className="border-b">Shift B</th>
                      <th colSpan={3} className="border-b">Shift C</th>
                      <th colSpan={2} className="border-b">Average</th>
                    </tr>
                    <tr className="bg-gray-100 font-bold uppercase text-[5.5pt]">
                      <th style={{ width: '100px' }}>Variety/Pick</th>
                      <th style={{ width: '45px' }}>Meter</th>
                      <th style={{ width: '40px' }}>Eff%</th>
                      <th style={{ width: '100px' }}>Variety/Pick</th>
                      <th style={{ width: '45px' }}>Meter</th>
                      <th style={{ width: '40px' }}>Eff%</th>
                      <th style={{ width: '100px' }}>Variety/Pick</th>
                      <th style={{ width: '45px' }}>Meter</th>
                      <th style={{ width: '40px' }}>Eff%</th>
                      <th style={{ width: '50px' }}>Meter</th>
                      <th style={{ width: '50px' }}>Eff%</th>
                    </tr>
                  </thead>
                  <tbody>
                    {group.looms.map((row, idx) => (
                      <tr key={row.loomNo + idx.toString()}>
                        <td className="text-center">{idx + 1}</td>
                        <td className="font-bold text-center">{row.loomNo}</td>
                        <td className="uppercase truncate whitespace-nowrap overflow-hidden text-[5.4pt]" title={row.varietyPickA}>{row.varietyPickA}</td>
                        <td className="text-right">{Number(row.shiftAMeter || 0).toLocaleString()}</td>
                        <td className="text-right">{Number(row.shiftAEff || 0).toFixed(1)}</td>
                        <td className="uppercase truncate whitespace-nowrap overflow-hidden text-[5.4pt]" title={row.varietyPickB}>{row.varietyPickB}</td>
                        <td className="text-right">{Number(row.shiftBMeter || 0).toLocaleString()}</td>
                        <td className="text-right">{Number(row.shiftBEff || 0).toFixed(1)}</td>
                        <td className="uppercase truncate whitespace-nowrap overflow-hidden text-[5.4pt]" title={row.varietyPickC}>{row.varietyPickC}</td>
                        <td className="text-right">{Number(row.shiftCMeter || 0).toLocaleString()}</td>
                        <td className="text-right">{Number(row.shiftCEff || 0).toFixed(1)}</td>
                        <td className="text-right font-bold">{Number(row.averageMeter || 0).toLocaleString()}</td>
                        <td className="text-right font-bold">{Number(row.averageEfficiency || 0).toFixed(1)}</td>
                      </tr>
                    ))}
                    <tr className="bg-gray-50 font-bold border-t border-black">
                      <td colSpan={2} className="text-right uppercase px-2">Sub-Total:</td>
                      <td></td>
                      <td className="text-right">{group.looms.reduce((acc, l) => acc + (l.shiftAMeter || 0), 0).toLocaleString()}</td>
                      <td></td>
                      <td></td>
                      <td className="text-right">{group.looms.reduce((acc, l) => acc + (l.shiftBMeter || 0), 0).toLocaleString()}</td>
                      <td></td>
                      <td></td>
                      <td className="text-right">{group.looms.reduce((acc, l) => acc + (l.shiftCMeter || 0), 0).toLocaleString()}</td>
                      <td></td>
                      <td className="text-right">{group.looms.reduce((acc, l) => acc + (l.averageMeter || 0), 0).toLocaleString()}</td>
                      <td className="text-right">{(group.looms.reduce((acc, l) => acc + (l.averageEfficiency || 0), 0) / (group.looms.length || 1)).toFixed(2)}%</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            ))}

            <div className="mt-4 border border-black p-1 bg-yellow-50/30">
              <table className="w-full print-text font-bold">
                <tbody>
                  <tr className="uppercase">
                    <td className="text-right pr-4">Grand Total Average Production (Meter):</td>
                    <td className="text-right w-24 bg-yellow-100/50 border border-black px-2">{totalAverageMeter.toLocaleString()}</td>
                    <td className="text-right w-64 px-4 text-gray-500 italic font-normal">(Avg across all groups)</td>
                  </tr>
                  <tr className="uppercase border-t border-black/10">
                    <td className="text-right pr-4">Grand Total Average Efficiency:</td>
                    <td className="text-right w-24 bg-yellow-100/50 border border-black px-2">{totalAverageEfficiency.toFixed(2)}%</td>
                    <td className="text-right w-64"></td>
                  </tr>
                </tbody>
              </table>
            </div>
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
          onFilterModeChange={isPrintHub ? undefined : setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          showShift={false}
          onRefresh={fetchData}
          loading={loading}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          showSearch={!isPrintHub}
          className="flex-1"
        />
      </div>
    </ReportContainer>
  );
}