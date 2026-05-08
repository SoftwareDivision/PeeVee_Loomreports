import { useEffect, useMemo, useState } from 'react';
import { format, subDays, addDays } from 'date-fns';
import { Activity, Loader2, RotateCcw, Search } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';

interface AvgReedSpaceData {
  sortNo: string;
  loomCount: number;
  avgRpm: number;
  avgEfficiency: number;
  reedSpace: string;
}

interface ReedSpacePercentages {
  lessThan65: number;
  from65to67: number;
  from67to75: number;
  greaterThanOrEqual75: number;
}

interface ReedSpaceResponse {
  data: AvgReedSpaceData[];
  percentages?: Partial<ReedSpacePercentages> & {
    from67to70?: number;
    greaterThan70?: number;
  };
}

const formatDateInput = (date: Date) => format(date, 'yyyy-MM-dd');
const formatDisplayDate = (dateText: string) => {
  if (!dateText) return '';
  const [year, month, day] = dateText.split('-');
  return `${day}-${month}-${year}`;
};
const shiftDateText = (dateText: string, dayOffset: number) =>
  formatDateInput(addDays(new Date(`${dateText}T00:00:00`), dayOffset));
const formatPercent = (value: number | null | undefined) => `${(value ?? 0).toFixed(2)}%`;
const parseReedSpace = (value: string | null | undefined) => {
  const parsed = Number(value);
  return Number.isFinite(parsed) ? parsed : 0;
};

const calculateLegacyPercentages = (rows: AvgReedSpaceData[]): ReedSpacePercentages => {
  const totalLooms = rows.reduce((sum, item) => sum + (item.loomCount || 0), 0);
  const pct = (count: number) => (totalLooms > 0 ? (count / totalLooms) * 100 : 0);

  const lessThan65 = rows
    .filter((item) => parseReedSpace(item.reedSpace) < 65)
    .reduce((sum, item) => sum + (item.loomCount || 0), 0);

  const from65to67 = rows
    .filter((item) => {
      const value = parseReedSpace(item.reedSpace);
      return value >= 65 && value < 67;
    })
    .reduce((sum, item) => sum + (item.loomCount || 0), 0);

  const from67to75 = rows
    .filter((item) => {
      const value = parseReedSpace(item.reedSpace);
      return value >= 67 && value < 75;
    })
    .reduce((sum, item) => sum + (item.loomCount || 0), 0);

  const greaterThanOrEqual75 = rows
    .filter((item) => parseReedSpace(item.reedSpace) >= 75)
    .reduce((sum, item) => sum + (item.loomCount || 0), 0);

  return {
    lessThan65: Number(pct(lessThan65).toFixed(2)),
    from65to67: Number(pct(from65to67).toFixed(2)),
    from67to75: Number(pct(from67to75).toFixed(2)),
    greaterThanOrEqual75: Number(pct(greaterThanOrEqual75).toFixed(2)),
  };
};

export default function PpcAvgReedSpacePage() {
  const yesterday = subDays(new Date(), 1);
  const defaultDate = formatDateInput(addDays(yesterday, 1));

  const [fromDate, setFromDate] = useState(defaultDate);
  const [toDate, setToDate] = useState(defaultDate);
  const [data, setData] = useState<AvgReedSpaceData[]>([]);
  const [percentages, setPercentages] = useState<ReedSpacePercentages | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  const apiFromDate = useMemo(() => shiftDateText(fromDate, -1), [fromDate]);
  const apiToDate = useMemo(() => shiftDateText(toDate, -1), [toDate]);

  const headingDate = useMemo(() => {
    if (!fromDate) return '';
    return fromDate === toDate ? fromDate : `${fromDate} - ${toDate}`;
  }, [fromDate, toDate]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);

    try {
      const params = new URLSearchParams({ from: apiFromDate, to: apiToDate });
      const res = await api.get(`/api/ppc/avg-reed-space?${params}`);

      if (!res.ok) {
        throw new Error(`Server error: ${res.status}`);
      }

      const json: ReedSpaceResponse = await res.json();
      const rows = Array.isArray(json.data) ? json.data : [];
      setData(rows);
      setPercentages(calculateLegacyPercentages(rows));
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  const handleReset = () => {
    setFromDate(defaultDate);
    setToDate(defaultDate);
  };

  useEffect(() => {
    fetchData();
  }, []);

  return (
    <ReportContainer title="Avg Reed Space Report" description="">
      <div className="space-y-6">
        <GlassCard className="rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_6px_20px_rgba(59,130,246,0.08)]">
          <h2 className="text-[18px] font-semibold text-slate-800">Avg Reed Space Report</h2>
          <div className="mt-3 border-t border-slate-200" />

          <div className="mt-5 flex flex-wrap items-center gap-3 text-sm text-slate-700">
            <div className="flex items-center gap-2">
              <label htmlFor="avg-reed-space-from" className="whitespace-nowrap">
                From Date :
              </label>
              <Input
                id="avg-reed-space-from"
                type="date"
                value={fromDate}
                onChange={(e) => setFromDate(e.target.value)}
                className="h-9 w-[140px] border-slate-400 bg-white text-slate-900"
              />
            </div>

            <div className="flex items-center gap-2">
              <label htmlFor="avg-reed-space-to" className="whitespace-nowrap">
                To Date :
              </label>
              <Input
                id="avg-reed-space-to"
                type="date"
                value={toDate}
                onChange={(e) => setToDate(e.target.value)}
                className="h-9 w-[140px] border-slate-400 bg-white text-slate-900"
              />
            </div>

            <Button onClick={fetchData} disabled={loading} className="h-9 bg-blue-500 px-5 text-white hover:bg-blue-600">
              <Search className="mr-2 h-4 w-4" />
              Show Report
            </Button>

            <Button
              type="button"
              variant="secondary"
              onClick={handleReset}
              disabled={loading}
              className="h-9 bg-slate-500 px-5 text-white hover:bg-slate-600"
            >
              <RotateCcw className="mr-2 h-4 w-4" />
              Reset
            </Button>
          </div>
        </GlassCard>

        {loading && (
          <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading average reed space report...</span>
          </div>
        )}

        {!loading && error && (
          <GlassCard className="p-8 text-center border-none shadow-none">
            <Activity className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
            <p className="mb-4 text-destructive">{error}</p>
            <Button onClick={fetchData}>Retry</Button>
          </GlassCard>
        )}

        {!loading && !error && percentages && (
          <GlassCard className="rounded-2xl border border-slate-200/80 bg-white px-4 py-4 shadow-[0_6px_20px_rgba(59,130,246,0.08)]">
            <div className="px-2">
              <h3 className="text-[18px] font-semibold text-slate-800">Avg Reed Space Report</h3>
              <div className="mt-3 border-t border-slate-200" />
            </div>

            <div className="mt-4 overflow-x-auto px-2">
              <table className="w-full min-w-[760px] border-collapse">
                <thead>
                  <tr>
                    <th className="border border-slate-600 bg-[#23272b] px-4 py-2 text-center text-sm font-semibold text-white">&lt; 65</th>
                    <th className="border border-slate-600 bg-[#23272b] px-4 py-2 text-center text-sm font-semibold text-white">&gt; 65 To &lt; 67</th>
                    <th className="border border-slate-600 bg-[#23272b] px-4 py-2 text-center text-sm font-semibold text-white">&gt; 67 To &lt; 75</th>
                    <th className="border border-slate-600 bg-[#23272b] px-4 py-2 text-center text-sm font-semibold text-white">&gt; 75</th>
                  </tr>
                </thead>
                <tbody>
                  <tr className="bg-white">
                    <td className="border border-slate-300 px-4 py-3 text-center text-[15px] font-bold text-slate-900">
                      {formatPercent(percentages.lessThan65)}
                    </td>
                    <td className="border border-slate-300 px-4 py-3 text-center text-[15px] font-bold text-slate-900">
                      {formatPercent(percentages.from65to67)}
                    </td>
                    <td className="border border-slate-300 px-4 py-3 text-center text-[15px] font-bold text-slate-900">
                      {formatPercent(percentages.from67to75)}
                    </td>
                    <td className="border border-slate-300 px-4 py-3 text-center text-[15px] font-bold text-slate-900">
                      {formatPercent(percentages.greaterThanOrEqual75)}
                    </td>
                  </tr>
                </tbody>
              </table>
            </div>

            <div className="px-2 pb-1 pt-3 text-sm text-slate-500">
              <span className="font-medium text-slate-700">{headingDate ? formatDisplayDate(fromDate) : ''}</span>
              <span className="ml-3">
                Showing <span className="font-semibold text-slate-900">{data.length}</span> grouped sort records
              </span>
            </div>
          </GlassCard>
        )}
      </div>
    </ReportContainer>
  );
}
