import { useEffect, useMemo, useState } from 'react';
import { format, parseISO, subDays } from 'date-fns';
import { Activity, ArrowLeft, Cpu, FileSpreadsheet, Gauge, Printer, RefreshCw, Search } from 'lucide-react';
import {
  Bar,
  BarChart,
  CartesianGrid,
  LabelList,
  ResponsiveContainer,
  Tooltip,
  XAxis,
  YAxis,
} from 'recharts';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { GlassCard } from '@/components/ui/glass-card';
import { Input } from '@/components/ui/input';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

type ActiveView = 'chart' | 'table';

interface LoomStatusData {
  id: number;
  productiondate: string;
  shift?: string;
  sort: string;
  loom: string;
  beam?: string;
  rpm: number;
  efficiency: number;
  productionmtr?: number;
  month?: string;
  quarter?: string;
  genyear?: string;
  mfgdt?: string;
  mfgtime?: string;
}

const fmt = (value: number | null | undefined, decimals = 1) =>
  Number.isFinite(value) ? Number(value).toFixed(decimals) : '-';

const fmtDate = (value: string) => {
  try {
    return format(parseISO(value), 'dd MMM yyyy');
  } catch {
    return value;
  }
};

export default function PpcLoomStatusPage() {
  const yesterday = subDays(new Date(), 1);
  const yesterdayText = format(yesterday, 'yyyy-MM-dd');

  const [rows, setRows] = useState<LoomStatusData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [activeView, setActiveView] = useState<ActiveView>('chart');
  const [fromDate, setFromDate] = useState(yesterdayText);
  const [sortSearch, setSortSearch] = useState('');
  const [loomSearch, setLoomSearch] = useState('');

  const fetchData = async (options?: { fromDate?: string }) => {
    const nextFrom = options?.fromDate ?? fromDate;

    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({
        from: nextFrom,
        to: nextFrom,
      });

      const response = await api.get(`/api/ppc/loom-status?${params.toString()}`);
      if (!response.ok) {
        throw new Error(`Server error: ${response.status}`);
      }

      const payload = await response.json();
      setRows(Array.isArray(payload) ? payload : []);
    } catch (err) {
      setRows([]);
      setError(err instanceof Error ? err.message : 'Failed to load loom status.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData({ fromDate: yesterdayText });
  }, []);

  const filteredRows = useMemo(() => {
    const normalizedSortSearch = sortSearch.trim().toLowerCase();
    const normalizedLoomSearch = loomSearch.trim().toLowerCase();

    return rows.filter((row) => {
      const sortValue = (row.sort ?? '').toLowerCase();
      const loomValue = (row.loom ?? '').toLowerCase();

      return sortValue.includes(normalizedSortSearch) && loomValue.includes(normalizedLoomSearch);
    });
  }, [rows, sortSearch, loomSearch]);

  const totalLooms = useMemo(
    () => new Set(filteredRows.map((row) => row.loom).filter(Boolean)).size,
    [filteredRows],
  );

  const avgRpm = useMemo(() => {
    if (!filteredRows.length) return 0;
    return filteredRows.reduce((sum, row) => sum + Number(row.rpm ?? 0), 0) / filteredRows.length;
  }, [filteredRows]);

  const avgEfficiency = useMemo(() => {
    if (!filteredRows.length) return 0;
    return filteredRows.reduce((sum, row) => sum + Number(row.efficiency ?? 0), 0) / filteredRows.length;
  }, [filteredRows]);

  const chartData = useMemo(() => {
    const map = new Map<string, { total: number; count: number }>();

    filteredRows.forEach((row) => {
      const sort = (row.sort ?? '').trim();
      if (!sort) return;

      const current = map.get(sort) ?? { total: 0, count: 0 };
      current.total += Number(row.efficiency ?? 0);
      current.count += 1;
      map.set(sort, current);
    });

    return [...map.entries()]
      .map(([sort, value]) => ({
        sort,
        avgEff: Number((value.total / value.count).toFixed(1)),
      }))
      .sort((a, b) => b.avgEff - a.avgEff)
      .slice(0, 20);
  }, [filteredRows]);

  const handleRefresh = () => {
    fetchData({ fromDate });
  };

  const handleExport = () => {
    exportToExcel({
      data: filteredRows.map((row) => ({
        ...row,
        productiondate: fmtDate(row.productiondate),
        rpm: fmt(row.rpm, 1),
        efficiency: `${fmt(row.efficiency, 1)}%`,
        productionmtr: fmt(row.productionmtr, 2),
      })) as Record<string, unknown>[],
      columns: [
        { key: 'productiondate', header: 'Date' },
        { key: 'shift', header: 'Shift' },
        { key: 'sort', header: 'Sort No' },
        { key: 'loom', header: 'Loom No' },
        { key: 'beam', header: 'Beam' },
        { key: 'rpm', header: 'RPM' },
        { key: 'efficiency', header: 'Efficiency' },
        { key: 'productionmtr', header: 'Production Mtr' },
        { key: 'month', header: 'Month' },
        { key: 'quarter', header: 'Quarter' },
        { key: 'genyear', header: 'Gen Year' },
        { key: 'mfgdt', header: 'Mfg Date' },
      ],
      filename: `ppc-loom-status-${fromDate}`,
      sheetName: 'Loom Status',
    });
  };

  const handlePrint = () => {
    handlePrintReport({
      title: 'Loom Status (PPC)',
      dateLabel: fromDate,
    });
  };

  return (
    <div className="space-y-6">
      <GlassCard className="overflow-hidden rounded-[24px] border border-[#d9e8f5] bg-[linear-gradient(180deg,#f7fbff_0%,#ffffff_45%)] p-4 shadow-[0_20px_40px_rgba(73,117,167,0.10)] sm:p-6 lg:p-7">
        <div className="mb-5 flex flex-col gap-4 print:hidden lg:flex-row lg:items-start lg:justify-between">
          <div>
            <h1 className="text-3xl font-bold tracking-tight text-[#2291dc]">Loom Status (PPC)</h1>
            <p className="mt-1 text-sm text-[#6d8298]">Live loom status data from PPC</p>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <Button
              type="button"
              variant="outline"
              size="icon"
              className="h-11 w-11 rounded-2xl border-[#cfe0f0] bg-[#eef6fc] text-[#24364b]"
              onClick={() => window.history.back()}
            >
              <ArrowLeft className="h-5 w-5" />
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-2xl border-[#cfe0f0] bg-[#eef6fc] px-4 font-semibold text-[#24364b]"
              onClick={handleExport}
              disabled={!filteredRows.length}
            >
              <FileSpreadsheet className="mr-2 h-4 w-4" />
              Export
            </Button>
            <Button
              type="button"
              variant="outline"
              className="h-11 rounded-2xl border-[#cfe0f0] bg-[#eef6fc] px-4 font-semibold text-[#24364b]"
              onClick={handlePrint}
              disabled={!filteredRows.length}
            >
              <Printer className="mr-2 h-4 w-4" />
              Print
            </Button>
          </div>
        </div>

        <div className="mb-5 flex flex-col gap-4 print:hidden xl:flex-row xl:items-start xl:justify-between">
          <div className="flex flex-1 flex-wrap gap-3">
            <div className="relative min-w-[190px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7b90a5]" />
              <Input
                value={sortSearch}
                onChange={(event) => setSortSearch(event.target.value)}
                placeholder="Filter by Sort No..."
                className="h-12 rounded-2xl border-[#d6e3ef] bg-[#f5fbff] pl-11 text-[#30455a] placeholder:text-[#8aa0b6]"
              />
            </div>
            <div className="relative min-w-[190px] flex-1 sm:flex-none">
              <Search className="pointer-events-none absolute left-4 top-1/2 h-4 w-4 -translate-y-1/2 text-[#7b90a5]" />
              <Input
                value={loomSearch}
                onChange={(event) => setLoomSearch(event.target.value)}
                placeholder="Filter by Loom No..."
                className="h-12 rounded-2xl border-[#d6e3ef] bg-[#f5fbff] pl-11 text-[#30455a] placeholder:text-[#8aa0b6]"
              />
            </div>
          </div>

          <div className="flex w-full flex-col gap-3 xl:ml-auto xl:max-w-[300px]">
            <Input
              type="date"
              value={fromDate}
              onChange={(event) => setFromDate(event.target.value)}
              className="h-12 rounded-2xl border-[#d6e3ef] bg-[#f5fbff] text-[#30455a]"
            />

            <Button
              type="button"
              className="h-12 rounded-2xl bg-[#eef6fc] font-semibold text-[#24364b] hover:bg-[#ddeffc]"
              onClick={handleRefresh}
              disabled={loading}
            >
              <RefreshCw className={`mr-2 h-4 w-4 ${loading ? 'animate-spin' : ''}`} />
              Refresh
            </Button>
          </div>
        </div>

        {!loading && !error && filteredRows.length > 0 && (
          <div className="mb-5 grid gap-4 lg:grid-cols-3">
            <div className="flex items-center gap-4 rounded-[24px] border border-[#e2eef7] bg-white/90 p-5 shadow-[0_12px_28px_rgba(67,110,153,0.08)]">
              <div className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[#edf7ff] text-[#39a4f0]">
                <Cpu className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm text-[#7c92a7]">Total Looms</div>
                <div className="text-3xl font-bold leading-none text-[#24364b]">{totalLooms}</div>
                <div className="mt-1 text-sm text-[#7c92a7]">{filteredRows.length} records</div>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-[24px] border border-[#e2eef7] bg-white/90 p-5 shadow-[0_12px_28px_rgba(67,110,153,0.08)]">
              <div className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[#edf7ff] text-[#39a4f0]">
                <Gauge className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm text-[#7c92a7]">Avg RPM</div>
                <div className="text-3xl font-bold leading-none text-[#24364b]">{fmt(avgRpm, 1)}</div>
              </div>
            </div>

            <div className="flex items-center gap-4 rounded-[24px] border border-[#e2eef7] bg-white/90 p-5 shadow-[0_12px_28px_rgba(67,110,153,0.08)]">
              <div className="flex h-[46px] w-[46px] items-center justify-center rounded-full bg-[#edf7ff] text-[#39a4f0]">
                <Activity className="h-5 w-5" />
              </div>
              <div>
                <div className="text-sm text-[#7c92a7]">Avg Efficiency</div>
                <div className="text-3xl font-bold leading-none text-[#24364b]">{fmt(avgEfficiency, 1)}%</div>
              </div>
            </div>
          </div>
        )}

        <div className="mb-5 inline-flex rounded-2xl bg-[#edf4fa] p-1 print:hidden">
          <button
            type="button"
            onClick={() => setActiveView('chart')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              activeView === 'chart'
                ? 'bg-white text-[#233548] shadow-[0_2px_8px_rgba(35,53,72,0.10)]'
                : 'text-[#51677d]'
            }`}
          >
            Chart View
          </button>
          <button
            type="button"
            onClick={() => setActiveView('table')}
            className={`rounded-xl px-4 py-2 text-sm font-semibold ${
              activeView === 'table'
                ? 'bg-white text-[#233548] shadow-[0_2px_8px_rgba(35,53,72,0.10)]'
                : 'text-[#51677d]'
            }`}
          >
            Table View
          </button>
        </div>

        {loading && (
          <div className="flex items-center justify-center py-20 text-[#70859a]">
            <RefreshCw className="mr-3 h-6 w-6 animate-spin text-[#37a7ef]" />
            Loading loom status...
          </div>
        )}

        {!loading && error && (
          <div className="rounded-[24px] border border-[#f2d5d5] bg-[#fff7f7] px-6 py-12 text-center text-[#9a5b5b]">
            {error}
          </div>
        )}

        {!loading && !error && activeView === 'chart' && chartData.length > 0 && (
          <div className="rounded-[22px] border border-[#e0edf8] bg-white p-4 print:hidden">
            <div className="h-[380px] w-full">
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={chartData} margin={{ top: 20, right: 20, left: 10, bottom: 70 }}>
                  <CartesianGrid strokeDasharray="3 3" stroke="#e5eef7" vertical={false} />
                  <XAxis
                    dataKey="sort"
                    angle={-45}
                    textAnchor="end"
                    height={80}
                    tick={{ fontSize: 11, fill: '#51677d' }}
                    interval={0}
                  />
                  <YAxis
                    domain={[0, 100]}
                    tick={{ fontSize: 11, fill: '#51677d' }}
                    label={{
                      value: 'Avg Efficiency (%)',
                      angle: -90,
                      position: 'insideLeft',
                      fill: '#51677d',
                      fontSize: 12,
                    }}
                  />
                  <Tooltip formatter={(value: number) => [`${value}%`, 'Avg Efficiency']} />
                  <Bar dataKey="avgEff" fill="#37a7ef" radius={[6, 6, 0, 0]} barSize={42}>
                    <LabelList
                      dataKey="avgEff"
                      position="top"
                      fontSize={10}
                      formatter={(value: number) => `${value}%`}
                      fill="#51677d"
                    />
                  </Bar>
                </BarChart>
              </ResponsiveContainer>
            </div>
          </div>
        )}

        {!loading && !error && activeView === 'chart' && chartData.length === 0 && filteredRows.length === 0 && (
          <div className="py-16 text-center text-[#70859a] print:hidden">
            No loom status data for the selected filters.
          </div>
        )}

        {!loading && !error && (
          <div className={activeView === 'table' ? 'block' : 'hidden print:block'}>
            {filteredRows.length > 0 ? (
              <div className="overflow-x-auto rounded-[24px] border border-[#dfeaf4] bg-white">
                <table className="min-w-full border-separate border-spacing-0">
                  <thead>
                    <tr>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Date
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Shift
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Sort No
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Loom No
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Beam
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-right text-[0.96rem] font-bold text-[#26415b]">
                        RPM
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-right text-[0.96rem] font-bold text-[#26415b]">
                        Efficiency
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-right text-[0.96rem] font-bold text-[#26415b]">
                        Production Mtr
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Month
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Quarter
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Gen Year
                      </th>
                      <th className="border-b border-[#d9e7f2] bg-[#eaf5ff] px-4 py-4 text-left text-[0.96rem] font-bold text-[#26415b]">
                        Mfg Date
                      </th>
                    </tr>
                  </thead>
                  <tbody>
                    {filteredRows.map((row) => (
                      <tr key={row.id} className="hover:bg-[#f8fbff]">
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">
                          {fmtDate(row.productiondate)}
                        </td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.shift}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.sort}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.loom}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.beam}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-right text-sm text-[#2d4358]">
                          {fmt(row.rpm, 1)}
                        </td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-right text-sm text-[#2d4358]">
                          {fmt(row.efficiency, 1)}%
                        </td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-right text-sm text-[#2d4358]">
                          {fmt(row.productionmtr, 2)}
                        </td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.month}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.quarter}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.genyear}</td>
                        <td className="border-b border-[#e8f0f7] px-4 py-4 text-sm text-[#2d4358]">{row.mfgdt}</td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            ) : (
              <div className="py-16 text-center text-[#70859a]">No loom status data for the selected filters.</div>
            )}
          </div>
        )}
      </GlassCard>
    </div>
  );
}
