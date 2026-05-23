import { useState, useEffect, useMemo } from 'react';
import { RefreshCw, Download, Printer } from 'lucide-react';
import { getUtcNow, getUtcPayloadDateString } from '@/utils/dateUtils';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { toast } from 'sonner';
import { useAuth } from '@/hooks/useAuth';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { ReportProps } from '@/types/reports';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';

interface SortProductionData {
  id: number;
  date: string;
  machineName: string;
  sortNo: string;
  rpm: number;
  efficiency: number;
  production: number;
  isManualEntry: boolean;
  // properties for chart mapping if needed, though usually we map from these
  totalMeters?: number;
  loomCount?: number;
  averageEfficiency?: number;
  pick?: number;
  description?: string;
}

export default function SortProductionReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<SortProductionData[]>([]);
  const [loading, setLoading] = useState(true);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(propDate || subDays(getUtcNow(), 1));
  const [shift, setShift] = useState<string>(propShift || 'All');
  const [groupFilter, setGroupFilter] = useState('All');
  const [loomTypeFilter, setLoomTypeFilter] = useState('All');
  const [frameFilter, setFrameFilter] = useState('All');
  const [availableGroups, setAvailableGroups] = useState<any[]>([]);
  const [availableFrames, setAvailableFrames] = useState<string[]>([]);
  const [availableLoomTypes, setAvailableLoomTypes] = useState<string[]>([]);

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(getUtcNow()),
    to: endOfMonth(getUtcNow())
  });
  const [searchTerm, setSearchTerm] = useState('');

  const { canAccessReport } = useAuth();

  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<SortProductionData | null>(null);
  const [isDeleteDialogOpen, setIsDeleteDialogOpen] = useState(false);
  const [deletingId, setDeletingId] = useState<number | null>(null);

  useEffect(() => {
    const fetchFilterOptions = async () => {
      try {
        const [groupsRes, optionsRes] = await Promise.all([
          api.get('/api/LoomGroups'),
          api.get('/api/Reports/e-shed-jacquard/filter-options')
        ]);

        if (groupsRes.ok) {
          const groups = await groupsRes.json();
          setAvailableGroups(Array.isArray(groups) ? groups : []);
        } else {
          setAvailableGroups([]);
        }

        if (optionsRes.ok) {
          const optionsJson = await optionsRes.json();
          const frames = Array.isArray(optionsJson?.frames) ? optionsJson.frames : [];
          const loomTypes = Array.isArray(optionsJson?.loomTypes) ? optionsJson.loomTypes : [];

          setAvailableFrames(
            frames
              .map((frame: unknown) => String(frame).trim())
              .filter(Boolean)
              .sort((a: string, b: string) => a.localeCompare(b, undefined, { numeric: true, sensitivity: 'base' }))
          );
          setAvailableLoomTypes(
            loomTypes
              .map((loomType: unknown) => String(loomType).trim())
              .filter(Boolean)
              .sort((a: string, b: string) => a.localeCompare(b, undefined, { sensitivity: 'base' }))
          );
        } else {
          setAvailableFrames([]);
          setAvailableLoomTypes([]);
        }
      } catch (error) {
        console.error(error);
        setAvailableGroups([]);
        setAvailableFrames([]);
        setAvailableLoomTypes([]);
      }
    };

    fetchFilterOptions();
  }, []);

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

      if (groupFilter !== 'All') {
        queryParams += `&groupId=${encodeURIComponent(groupFilter)}`;
      }
      if (loomTypeFilter !== 'All') {
        queryParams += `&loomType=${encodeURIComponent(loomTypeFilter)}`;
      }
      if (frameFilter !== 'All') {
        queryParams += `&frameNo=${encodeURIComponent(frameFilter)}`;
      }

      const res = await api.get(`/api/Reports/sort-production?${queryParams}`);
      if (res.ok) {
        const json = await res.json();
        // The API returns { sorts: [...] } or just [...]? 
        // Based on previous code: const json: any = await res.json(); if (json && json.sorts) setData(json.sorts);
        // Let's stick to that pattern if valid, or check the response structure.
        // Similar files used: setData(json.machines || []) or setData(json).
        // Let's assume the API returns the list directly or in a property.
        // Previous view_file said:
        // if (json && json.sorts) { setData(json.sorts); } else { setData([]); }
        if (json && json.sorts) {
          setData(json.sorts);
        } else if (Array.isArray(json)) {
          setData(json);
        } else {
          setData([]);
        }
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
  }, [date, filterMode, dateRange, groupFilter, loomTypeFilter, frameFilter]); // Removed searchTerm from dependency array

  // Client-side filtering
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.sortNo.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'sortNo', header: 'Sort No' },
        { key: 'description', header: 'Description' },
        { key: 'totalMeters', header: 'Total Meters' },
        { key: 'loomCount', header: 'Loom Count' },
        { key: 'averageEfficiency', header: 'Avg Efficiency' },
        { key: 'pick', header: 'Pick' },
      ],
      filename: `sort-production-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Sort Production Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
  });

  const columns = [
    { key: 'sortNo' as const, header: 'Sort No', sortable: true },
    { key: 'description' as const, header: 'Description' },
    { key: 'totalMeters' as const, header: 'Total Meters', align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
    { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const },
    { key: 'averageEfficiency' as const, header: 'Avg Efficiency', align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v || 0)) },
    { key: 'pick' as const, header: 'Pick', align: 'right' as const },
  ];

  return (
    <ReportContainer
      title="Sort Production Report"
      description={`Production analysis by sort • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px] w-full overflow-x-auto">
          <div style={{ minWidth: Math.max(1000, filteredData.length * 60) }} className="h-full">
            <ResponsiveContainer width="100%" height="100%">
              <BarChart data={filteredData} margin={{ top: 20, right: 30, left: 20, bottom: 50 }}>
                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                <XAxis
                  dataKey="sortNo"
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  angle={-45}
                  textAnchor="end"
                  interval={0}
                  label={{ value: 'Sort No', position: 'insideBottom', offset: -10 }}
                />
                <YAxis
                  stroke="hsl(var(--muted-foreground))"
                  fontSize={12}
                  label={{ value: 'Total Meters', angle: -90, position: 'insideLeft' }}
                />
                <Tooltip
                  contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                />
                <Legend />
                <Bar dataKey="totalMeters" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Total Meters">
                  <LabelList dataKey="totalMeters" position="top" />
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
                @page { size: portrait !important; margin: 0.5cm !important; }
                .print-text { font-size: 6.5pt !important; }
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
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'description', header: 'Description' },
                { key: 'totalMeters', header: 'Production', align: 'right', render: (v) => Number(v || 0).toLocaleString() },
              ]}
              keyField="sortNo"
            />
          </div>

          <div className="hidden print:block">
            <table className="print-table print-text">
              <thead>
                <tr className="bg-gray-100 font-bold uppercase">
                  <th className="text-center w-12">Sr No.</th>
                  <th className="text-left w-32">Sort No</th>
                  <th className="text-left w-64">Description</th>
                  <th className="text-right w-32">Production</th>
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row, index) => (
                  <tr key={row.sortNo + index.toString()}>
                    <td className="text-center">{index + 1}</td>
                    <td>{row.sortNo}</td>
                    <td>{row.description}</td>
                    <td className="text-right">{Number(row.totalMeters || 0).toLocaleString()}</td>
                  </tr>
                ))}
                {/* Render Grand Total inside tbody at the end so it only appears on the last page */}
                <tr className="bg-gray-100 font-bold">
                  <td colSpan={3} className="text-right uppercase">Total Production:</td>
                  <td className="text-right bg-yellow-100">
                    {filteredData.reduce((acc, curr) => acc + (curr.totalMeters || 0), 0).toLocaleString()}
                  </td>
                </tr>
              </tbody>
            </table>
          </div>

          <div className="mt-4 p-4 bg-muted/50 rounded-lg flex justify-between items-center font-semibold border border-border print:hidden">
            <span>Total Production</span>
            <span>
              {filteredData.reduce((acc, curr) => acc + (curr.totalMeters || 0), 0).toLocaleString()} mtrs
            </span>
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
          extraFilters={!isPrintHub ? (
            <div className="flex flex-wrap gap-2">
              <Select value={groupFilter} onValueChange={setGroupFilter}>
                <SelectTrigger className="h-9 w-[180px]">
                  <SelectValue placeholder="All Groups" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Groups</SelectItem>
                  {availableGroups.map((group) => (
                    <SelectItem key={group.groupId} value={String(group.groupId)}>
                      {group.groupName}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={loomTypeFilter} onValueChange={setLoomTypeFilter}>
                <SelectTrigger className="h-9 w-[180px]">
                  <SelectValue placeholder="All Loom Types" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Loom Types</SelectItem>
                  {availableLoomTypes.map((loomType) => (
                    <SelectItem key={loomType} value={loomType}>
                      {loomType}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>

              <Select value={frameFilter} onValueChange={setFrameFilter}>
                <SelectTrigger className="h-9 w-[180px]">
                  <SelectValue placeholder="All Frames" />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="All">All Frames</SelectItem>
                  {availableFrames.map((frame) => (
                    <SelectItem key={frame} value={frame}>
                      {frame}
                    </SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>
          ) : null}
        />
      </div>
    </ReportContainer>
  );
}
