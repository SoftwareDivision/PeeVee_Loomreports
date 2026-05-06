import { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { parseDateOnly } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { Loader2, FileText } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { GlassCard } from '@/components/ui/glass-card';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface DailyReportData {
  id: number;
  ddate: string;
  [key: string]: unknown;
}

// Human-readable column headers
const COLUMN_LABELS: Record<string, string> = {
  ddate:              'Date',
  avgepi:             'Avg EPI',
  uptodateepi:        'Upto Date EPI',
  avgppi:             'Avg PPI',
  uptodateppi:        'Upto Date PPI',
  avgrpm:             'Avg RPM',
  uptodaterpm:        'Upto Date RPM',
  avgeff:             'Avg Efficiency',
  uptodateeff:        'Upto Date Eff',
  wrgprod:            'Wvg Prod',
  uptodatewrgprod:    'Upto Date Wvg Prod',
  prodsqmtr:          'Prod Sq.Mtr',
  uptodateprodsqmtr:  'Upto Date Sq.Mtr',
  sizingprod:         'Sizing Prod',
  sizingavgprod:      'Sizing Avg Prod',
  warpsetlength:      'Warp Set Len',
  avgwarpsetlength:   'Avg Warp Set Len',
  pnplrlooom:         'P&P Lycra Looms',
  flrloom:            'Full Lycra Looms',
  jrlloom:            'Jacquard Looms',
  njrloom:            'Non-Jacquard Looms',
  gendate:            'Gen Date',
  rel:                'Export Looms',
};

function formatCellValue(key: string, value: unknown): string {
  if (value === null || value === undefined) return '—';
  if ((key === 'ddate' || key === 'gendate') && typeof value === 'string' && value) {
    try { return format(parseDateOnly(value), 'dd MMM yyyy'); } catch { return String(value); }
  }
  return String(value);
}

export default function PpcDailyReportPage() {
  const [data, setData]           = useState<DailyReportData[]>([]);
  const [loading, setLoading]     = useState(true);
  const [error, setError]         = useState<string | null>(null);
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate]           = useState<Date>(new Date());
  const [dateRange, setDateRange] = useState<DateRange | undefined>(undefined);

  // Derive from/to from filter mode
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
    const today = format(new Date(), 'yyyy-MM-dd');
    return { fromDate: today, toDate: today };
  }, [filterMode, date, dateRange]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res  = await api.get(`/api/ppc/daily-report?from=${fromDate}&to=${toDate}`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const json = await res.json();
      setData(Array.isArray(json) ? json : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  // Auto-fetch whenever the date params change
  useEffect(() => { fetchData(); }, [fromDate, toDate]);

  // Derive column keys from first row (exclude 'id')
  const columns = useMemo(() => {
    if (data.length === 0) return [];
    return Object.keys(data[0]).filter(k => k !== 'id');
  }, [data]);

  const handleExport = () => {
    const exportCols = columns.map(k => ({
      key: k as string,
      header: COLUMN_LABELS[k] ?? k,
    }));
    exportToExcel({
      data: data as Record<string, unknown>[],
      columns: exportCols as Parameters<typeof exportToExcel>[0]['columns'],
      filename: `ppc-daily-report-${fromDate}`,
      sheetName: 'Daily Report (PPC)',
    });
  };

  const handlePrint = () =>
    handlePrintReport({
      title:     'Daily Report (PPC)',
      dateLabel: fromDate === toDate ? fromDate : `${fromDate} – ${toDate}`,
    });

  return (
    <ReportContainer
      title="Daily Report (PPC)"
      description="Daily production report from PPC"
      onExport={data.length > 0 ? handleExport : undefined}
      onPrint={data.length > 0 ? handlePrint : undefined}
      chartView={undefined}
      tableView={undefined}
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

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading daily report...</span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-destructive mb-4">{error}</p>
          <button
            onClick={fetchData}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
          >
            Retry
          </button>
        </GlassCard>
      )}

      {/* Empty State */}
      {!loading && !error && data.length === 0 && (
        <div className="flex flex-col items-center justify-center py-20 text-muted-foreground">
          <FileText className="h-12 w-12 mb-4 opacity-40" />
          <p className="text-sm">No daily report data for selected date range.</p>
        </div>
      )}

      {/* Dynamic Table */}
      {!loading && !error && data.length > 0 && (
        <div className="overflow-x-auto rounded-md border">
          {/* Web View */}
          <table className="w-full text-sm print:hidden">
            <thead>
              <tr className="border-b bg-muted/40">
                {columns.map(col => (
                  <th
                    key={col}
                    className="px-4 py-3 text-left text-xs font-semibold text-foreground whitespace-nowrap"
                  >
                    {COLUMN_LABELS[col] ?? col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, idx) => (
                <tr
                  key={row.id ?? idx}
                  className="border-t border-border/50 hover:bg-accent/40 transition-colors"
                >
                  {columns.map(col => (
                    <td
                      key={col}
                      className="px-4 py-3 whitespace-nowrap"
                    >
                      {formatCellValue(col, row[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>

          {/* Print View */}
          <table className="w-full text-xs border-collapse hidden print:table">
            <thead>
              <tr>
                {columns.map(col => (
                  <th key={col} className="border border-black bg-gray-100 px-2 py-1 text-left font-bold whitespace-nowrap">
                    {COLUMN_LABELS[col] ?? col}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {data.map((row, idx) => (
                <tr key={row.id ?? idx}>
                  {columns.map(col => (
                    <td key={col} className="border border-black px-2 py-1 whitespace-nowrap">
                      {formatCellValue(col, row[col])}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {/* Summary */}
      {!loading && !error && data.length > 0 && (
        <div className="mt-3 text-sm text-muted-foreground px-1">
          <span>
            Showing <span className="font-semibold text-foreground">{data.length}</span>{' '}
            {data.length === 1 ? 'record' : 'records'}
            {' '}for{' '}
            <span className="font-semibold text-foreground">
              {fromDate === toDate ? fromDate : `${fromDate} – ${toDate}`}
            </span>
          </span>
        </div>
      )}
    </ReportContainer>
  );
}
