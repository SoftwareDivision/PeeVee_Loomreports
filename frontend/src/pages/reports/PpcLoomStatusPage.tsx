import { useState, useEffect, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { parseDateOnly } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { Loader2, Activity, Gauge, Cpu } from 'lucide-react';
import {
  BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip,
  ResponsiveContainer, LabelList, Brush,
} from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface LoomStatusGroupedData {
  sortNo: string;
  desc: string;
  allLooms: string[];
  loomCount: number;
  avgRPM: number;
  avgEfficiency: number;
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (v: number | null | undefined, dec = 1) =>
  v != null ? v.toFixed(dec) : '—';

const fmtDate = (iso: string) => {
  try { return format(parseDateOnly(iso), 'dd MMM yyyy'); } catch { return iso; }
};

// ── Table columns ────────────────────────────────────────────────────────────

interface Column {
  key: keyof LoomStatusGroupedData | string;
  header: string;
  align?: 'left' | 'center' | 'right';
  render?: (value: unknown, row: LoomStatusGroupedData) => React.ReactNode;
}

const COLUMNS: Column[] = [
  { key: 'sortNo', header: 'Sort No', align: 'left' },
  { key: 'desc', header: 'Quality', align: 'left' },
  {
    key: 'allLooms',
    header: 'All Looms',
    align: 'left',
    render: (v) => (v as string[])?.join(', '),
  },
  { key: 'loomCount', header: 'Total', align: 'center' },
  {
    key: 'avgRPM',
    header: 'Avg RPM/Effi',
    align: 'center',
    render: (_, row) => (
      <div className="flex w-full min-w-[120px] max-w-[200px] h-6 rounded overflow-hidden mx-auto">
        <div className="bg-red-500/80 text-white flex-1 flex items-center justify-center text-xs font-medium border-r border-background/20" title="Avg RPM">
          {fmt(row.avgRPM, 2)}
        </div>
        <div className="bg-green-500/80 text-white flex-1 flex items-center justify-center text-xs font-medium" title="Avg Efficiency">
          {fmt(row.avgEfficiency, 2)}%
        </div>
      </div>
    ),
  },
];

// ── Summary card ─────────────────────────────────────────────────────────────

function StatCard({
  icon: Icon,
  label,
  value,
  sub,
}: {
  icon: React.ElementType;
  label: string;
  value: string;
  sub?: string;
}) {
  return (
    <GlassCard className="p-4 flex items-center gap-4">
      <div className="p-2 rounded-lg bg-primary/10">
        <Icon className="h-5 w-5 text-primary" />
      </div>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">{label}</p>
        <p className="text-xl font-bold">{value}</p>
        {sub && <p className="text-xs text-muted-foreground mt-0.5">{sub}</p>}
      </div>
    </GlassCard>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function PpcLoomStatusPage() {
  const yesterday = subDays(new Date(), 1);

  const [data, setData]               = useState<LoomStatusGroupedData[]>([]);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [filterMode, setFilterMode]   = useState<FilterMode>('current');
  const [date, setDate]               = useState<Date>(yesterday);
  const [dateRange, setDateRange]     = useState<DateRange | undefined>(undefined);
  const [sortSearch, setSortSearch]   = useState('');
  const [loomSearch, setLoomSearch]   = useState('');

  // Derive API params from filter state
  const { fromDate, toDate } = useMemo(() => {
    if (filterMode === 'current') {
      const d = format(date, 'yyyy-MM-dd');
      return { fromDate: d, toDate: d };
    }
    if (filterMode === 'custom' && dateRange?.from && dateRange?.to) {
      return {
        fromDate: format(dateRange.from, 'yyyy-MM-dd'),
        toDate:   format(dateRange.to,   'yyyy-MM-dd'),
      };
    }
    const d = format(yesterday, 'yyyy-MM-dd');
    return { fromDate: d, toDate: d };
  }, [filterMode, date, dateRange]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const params = new URLSearchParams({ from: fromDate, to: toDate });
      if (sortSearch.trim()) params.set('sort', sortSearch.trim());
      if (loomSearch.trim()) params.set('loom', loomSearch.trim());
      const res  = await api.get(`/api/ppc/loom-status-grouped?${params}`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const json = await res.json();
      setData(Array.isArray(json) ? json : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [fromDate, toDate]);

  // ── Derived stats ──────────────────────────────────────────────────────────

  const filteredData = useMemo(() => {
    let result = data;
    if (sortSearch.trim()) {
      const s = sortSearch.toLowerCase();
      result = result.filter(r => (r.sortNo ?? '').toLowerCase().includes(s));
    }
    if (loomSearch.trim()) {
      const l = loomSearch.toLowerCase();
      result = result.filter(r => r.allLooms?.some(loom => loom.toLowerCase().includes(l)));
    }
    return result;
  }, [data, sortSearch, loomSearch]);

  const distinctLooms = useMemo(() =>
    filteredData.reduce((s, r) => s + (r.loomCount ?? 0), 0), [filteredData]);

  const avgRpm = useMemo(() => {
    if (!distinctLooms) return 0;
    return filteredData.reduce((s, r) => s + ((r.avgRPM ?? 0) * (r.loomCount ?? 0)), 0) / distinctLooms;
  }, [filteredData, distinctLooms]);

  const avgEff = useMemo(() => {
    if (!distinctLooms) return 0;
    return filteredData.reduce((s, r) => s + ((r.avgEfficiency ?? 0) * (r.loomCount ?? 0)), 0) / distinctLooms;
  }, [filteredData, distinctLooms]);

  // ── Chart data: avg efficiency per sort ────────────────────────────────────

  const [showTop20, setShowTop20] = useState(true);

  const fullChartData = useMemo(() => {
    return filteredData.map(r => ({
      sort: r.sortNo ?? 'Unknown',
      avgEff: r.avgEfficiency ?? 0,
    })).sort((a, b) => b.avgEff - a.avgEff);
  }, [filteredData]);

  const chartData = useMemo(() => {
    return showTop20 ? fullChartData.slice(0, 20) : fullChartData;
  }, [fullChartData, showTop20]);

  // ── Export / Print ─────────────────────────────────────────────────────────

  const handleExport = () =>
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'sortNo',         header: 'Sort No' },
        { key: 'desc',           header: 'Quality' },
        { key: 'loomCount',      header: 'Total Looms' },
        { key: 'avgRPM',         header: 'Avg RPM' },
        { key: 'avgEfficiency',  header: 'Avg Efficiency' },
      ],
      filename: `ppc-loom-status-${fromDate}`,
      sheetName: 'Loom Status (PPC)',
    });

  const handlePrint = () =>
    handlePrintReport({
      title:     'Loom Status (PPC)',
      dateLabel: fromDate === toDate ? fromDate : `${fromDate} – ${toDate}`,
    });

  // ── Chart view ─────────────────────────────────────────────────────────────

  const chartView = fullChartData.length > 0 ? (
    <div className="space-y-4">
      <div className="flex justify-end">
        <Button
          variant="outline"
          size="sm"
          onClick={() => setShowTop20(!showTop20)}
          className="h-8 text-xs"
        >
          {showTop20 ? 'Show All Sorts' : 'Show Top 20 Only'}
        </Button>
      </div>
      <div className="h-[380px] w-full">
        <ResponsiveContainer width="100%" height="100%">
          <BarChart
            data={chartData}
            margin={{ top: 20, right: 30, left: 20, bottom: 70 }}
          >
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
            <XAxis
              dataKey="sort"
              tick={{ fontSize: 10, fill: 'hsl(var(--muted-foreground))' }}
              angle={-45}
              textAnchor="end"
              interval={chartData.length > 40 ? 'preserveStartEnd' : 0}
              height={80}
            />
            <YAxis
              tick={{ fontSize: 11, fill: 'hsl(var(--muted-foreground))' }}
              domain={[0, 100]}
              label={{
                value: 'Avg Efficiency (%)',
                angle: -90,
                position: 'insideLeft',
                offset: 0,
                fill: 'hsl(var(--muted-foreground))',
                fontSize: 12,
              }}
            />
            <Tooltip
              formatter={(v: number) => [`${v.toFixed(1)}%`, 'Avg Efficiency']}
              contentStyle={{
                background: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
                fontSize: '12px',
              }}
            />
            {!showTop20 && fullChartData.length > 30 && (
              <Brush
                dataKey="sort"
                height={30}
                stroke="hsl(var(--primary))"
                fill="hsl(var(--card))"
                travellerWidth={10}
              />
            )}
            <Bar dataKey="avgEff" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={showTop20 ? 40 : undefined}>
              {chartData.length <= 40 && (
                <LabelList
                  dataKey="avgEff"
                  position="top"
                  fontSize={10}
                  formatter={(v: number) => `${v}%`}
                  fill="hsl(var(--muted-foreground))"
                />
              )}
            </Bar>
          </BarChart>
        </ResponsiveContainer>
      </div>
    </div>
  ) : null;

  // ── Table view ─────────────────────────────────────────────────────────────

  const tableView = (
    <DataTable
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data={filteredData as any}
      columns={COLUMNS as any}
      keyField="sortNo"
    />
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <ReportContainer
      title="Loom Status (PPC)"
      description="Live loom status data from PPC"
      onExport={filteredData.length > 0 ? handleExport : undefined}
      onPrint={filteredData.length > 0 ? handlePrint : undefined}
      chartView={chartView}
      tableView={tableView}
    >
      {/* Filters */}
      <div className="mb-4 print:hidden space-y-3">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode}
          showDate={true}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          showShift={false}
          onRefresh={fetchData}
          loading={loading}
        />
        {/* Sort / Loom search */}
        <div className="flex flex-wrap gap-3">
          <Input
            placeholder="Filter by Sort No..."
            value={sortSearch}
            onChange={e => setSortSearch(e.target.value)}
            className="h-9 w-[180px]"
          />
          <Input
            placeholder="Filter by Loom No..."
            value={loomSearch}
            onChange={e => setLoomSearch(e.target.value)}
            className="h-9 w-[180px]"
          />
        </div>
      </div>

      {/* Summary Cards */}
      {!loading && !error && filteredData.length > 0 && (
        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 mb-6">
          <StatCard
            icon={Cpu}
            label="Total Looms"
            value={String(distinctLooms)}
            sub={`${filteredData.length} records`}
          />
          <StatCard
            icon={Gauge}
            label="Avg RPM"
            value={fmt(avgRpm, 2)}
          />
          <StatCard
            icon={Activity}
            label="Avg Efficiency"
            value={`${fmt(avgEff, 2)}%`}
          />
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading loom status...</span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <Activity className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-destructive mb-4">{error}</p>
          <button
            onClick={fetchData}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
          >
            Retry
          </button>
        </GlassCard>
      )}

      {/* Empty */}
      {!loading && !error && filteredData.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Activity className="h-12 w-12 mb-4 opacity-40" />
          <p className="text-sm">No loom status data for the selected filters.</p>
        </div>
      )}
    </ReportContainer>
  );
}
