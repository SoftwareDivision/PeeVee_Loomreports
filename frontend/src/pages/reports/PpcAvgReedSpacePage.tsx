import { useState, useEffect, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { DateRange } from 'react-day-picker';
import { Loader2, Ruler, Activity, Percent } from 'lucide-react';
import {
  PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend,
} from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface AvgReedSpaceData {
  sortNo: string;
  loomCount: number;
  avgRpm: number;
  avgEfficiency: number;
  reedSpace: string;
}

interface ReedSpaceResponse {
  data: AvgReedSpaceData[];
  percentages: {
    lessThan65: number;
    from65to67: number;
    from67to70: number;
    greaterThan70: number;
  };
}

// ── Helpers ─────────────────────────────────────────────────────────────────

const fmt = (v: number | null | undefined, dec = 1) =>
  v != null ? v.toFixed(dec) : '—';

// ── Table columns ────────────────────────────────────────────────────────────

interface Column {
  key: keyof AvgReedSpaceData | string;
  header: string;
  align?: 'left' | 'center' | 'right';
  render?: (value: unknown, row: AvgReedSpaceData) => React.ReactNode;
}

const COLUMNS: Column[] = [
  { key: 'sortNo',       header: 'Sort No' },
  { key: 'loomCount',    header: 'Loom Count', align: 'right' },
  { key: 'reedSpace',    header: 'Reed Space', align: 'right' },
  {
    key: 'avgRpm',
    header: 'Avg RPM',
    align: 'right',
    render: (v) => fmt(Number(v), 2),
  },
  {
    key: 'avgEfficiency',
    header: 'Avg Efficiency',
    align: 'right',
    render: (v) => `${fmt(Number(v), 2)}%`,
  },
];

// ── Summary card ─────────────────────────────────────────────────────────────

function StatCard({
  label,
  value,
  colorClass,
}: {
  label: string;
  value: string;
  colorClass: string;
}) {
  return (
    <GlassCard className="p-4 flex flex-col items-center justify-center text-center">
      <p className="text-xs text-muted-foreground mb-1">{label}</p>
      <p className={`text-2xl font-bold ${colorClass}`}>{value}%</p>
    </GlassCard>
  );
}

// ── Page ─────────────────────────────────────────────────────────────────────

export default function PpcAvgReedSpacePage() {
  const yesterday = subDays(new Date(), 1);

  const [data, setData]               = useState<AvgReedSpaceData[]>([]);
  const [percentages, setPercentages] = useState<ReedSpaceResponse['percentages'] | null>(null);
  const [loading, setLoading]         = useState(true);
  const [error, setError]             = useState<string | null>(null);
  const [filterMode, setFilterMode]   = useState<FilterMode>('current');
  const [date, setDate]               = useState<Date>(yesterday);
  const [dateRange, setDateRange]     = useState<DateRange | undefined>(undefined);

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
      const res  = await api.get(`/api/ppc/avg-reed-space?${params}`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const json: ReedSpaceResponse = await res.json();
      
      setData(Array.isArray(json.data) ? json.data : []);
      setPercentages(json.percentages);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, [fromDate, toDate]);

  // ── Chart data ─────────────────────────────────────────────────────────────

  const chartData = useMemo(() => {
    if (!percentages) return [];
    return [
      { name: '< 65',      value: percentages.lessThan65,   color: '#ef4444' },
      { name: '65 - 67',   value: percentages.from65to67,  color: '#f59e0b' },
      { name: '67 - 70',   value: percentages.from67to70,  color: '#3b82f6' },
      { name: '> 70',      value: percentages.greaterThan70, color: '#10b981' },
    ].filter(item => item.value > 0);
  }, [percentages]);

  // ── Export / Print ─────────────────────────────────────────────────────────

  const handleExport = () =>
    exportToExcel({
      data: data as unknown as Record<string, unknown>[],
      columns: [
        { key: 'sortNo',        header: 'Sort No' },
        { key: 'loomCount',     header: 'Loom Count' },
        { key: 'reedSpace',     header: 'Reed Space' },
        { key: 'avgRpm',        header: 'Avg RPM' },
        { key: 'avgEfficiency', header: 'Avg Efficiency' },
      ],
      filename: `ppc-avg-reed-space-${fromDate}`,
      sheetName: 'Avg Reed Space (PPC)',
    });

  const handlePrint = () =>
    handlePrintReport({
      title:     'Avg Reed Space % (PPC)',
      dateLabel: fromDate === toDate ? fromDate : `${fromDate} – ${toDate}`,
    });

  // ── Chart view ─────────────────────────────────────────────────────────────

  const chartView = chartData.length > 0 ? (
    <div className="h-[340px] w-full">
      <ResponsiveContainer width="100%" height="100%">
        <PieChart>
          <Pie
            data={chartData}
            cx="50%"
            cy="45%"
            innerRadius={60}
            outerRadius={100}
            paddingAngle={5}
            dataKey="value"
            label={({ name, percent }) => `${name}: ${(percent * 100).toFixed(2)}%`}
          >
            {chartData.map((entry, index) => (
              <Cell key={`cell-${index}`} fill={entry.color} />
            ))}
          </Pie>
          <Tooltip
            formatter={(v: number) => [`${v.toFixed(2)}%`, 'Percentage']}
            contentStyle={{
              background: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '8px',
              fontSize: '12px',
            }}
          />
          <Legend verticalAlign="bottom" height={36}/>
        </PieChart>
      </ResponsiveContainer>
    </div>
  ) : null;

  // ── Table view ─────────────────────────────────────────────────────────────

  const tableView = (
    <DataTable
      // eslint-disable-next-line @typescript-eslint/no-explicit-any
      data={data as any}
      columns={COLUMNS as any}
      keyField="sortNo"
    />
  );

  // ── Render ─────────────────────────────────────────────────────────────────

  return (
    <ReportContainer
      title="Avg Reed Space % (PPC)"
      description="Reed space percentage analysis from PPC"
      onExport={data.length > 0 ? handleExport : undefined}
      onPrint={data.length > 0 ? handlePrint : undefined}
      chartView={chartView}
      tableView={tableView}
    >
      {/* Filters */}
      <div className="mb-4 print:hidden">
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
      </div>

      {/* Summary Cards */}
      {!loading && !error && percentages && (
        <div className="grid grid-cols-2 md:grid-cols-4 gap-4 mb-6">
          <StatCard
            label="< 65"
            value={fmt(percentages.lessThan65, 2)}
            colorClass="text-red-500"
          />
          <StatCard
            label="65 - 67"
            value={fmt(percentages.from65to67, 2)}
            colorClass="text-amber-500"
          />
          <StatCard
            label="67 - 70"
            value={fmt(percentages.from67to70, 2)}
            colorClass="text-blue-500"
          />
          <StatCard
            label="> 70"
            value={fmt(percentages.greaterThan70, 2)}
            colorClass="text-emerald-500"
          />
        </div>
      )}

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading analysis...</span>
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
      {!loading && !error && data.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <Percent className="h-12 w-12 mb-4 opacity-40" />
          <p className="text-sm">No analysis data for the selected date range.</p>
        </div>
      )}
    </ReportContainer>
  );
}
