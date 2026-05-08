import { useState, useEffect, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { formatDateParam, parseDateOnly } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { Loader2, Activity, Search } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface WeftReqData {
  id: number;
  report_date: string;
  count: string;
  material_type: string;
  no_of_looms: number;
  weft_required_qty: number;
  cone_wt: number;
  no_of_cones: number;
  total: number;
}

const formatNumber = (value: unknown) => {
  if (value == null || value === '') return '0.00';
  const numeric = Number(value);
  return Number.isFinite(numeric) ? numeric.toFixed(2) : '0.00';
};

const COLUMNS = [
  { key: 'count' as const, header: 'Count' },
  { key: 'material_type' as const, header: 'Material Type' },
  { key: 'no_of_looms' as const, header: 'No of Looms', align: 'right' as const, render: formatNumber },
  { key: 'weft_required_qty' as const, header: 'Weft Req Qty', align: 'right' as const, render: formatNumber },
  { key: 'cone_wt' as const, header: 'Cone Wt', align: 'right' as const, render: formatNumber },
  { key: 'no_of_cones' as const, header: 'No of Cones', align: 'right' as const, render: formatNumber },
  { key: 'total' as const, header: 'Total', align: 'right' as const, render: formatNumber },
];

export default function PpcWeftRequirementPage() {
  const [data, setData] = useState<WeftReqData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  
  const [filterMode, setFilterMode] = useState<'current' | 'custom'>('custom');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 1),
    to: new Date()
  });

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const fromStr = dateRange.from ? formatDateParam(dateRange.from) : formatDateParam(new Date());
      const toStr = dateRange.to ? formatDateParam(dateRange.to) : formatDateParam(new Date());
      const res = await api.get(`/api/ppc/weft-requirement?from=${fromStr}&to=${toStr}`);
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const json = await res.json();
      setData(Array.isArray(json) ? json : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, []);

  const grandTotal = useMemo(() => {
    return data.reduce((sum, item) => sum + (item.total || 0), 0);
  }, [data]);

  const handleExport = () => {
    exportToExcel({
      data: data as unknown as Record<string, unknown>[],
      columns: COLUMNS,
      filename: 'ppc-weft-requirement',
      sheetName: 'Weft Requirement',
    });
  };

  const handlePrint = () => handlePrintReport({ 
    title: 'Weft Requirement (PPC)', 
    dateLabel: `${dateRange.from ? format(dateRange.from, 'dd.MM.yyyy') : ''} - ${dateRange.to ? format(dateRange.to, 'dd.MM.yyyy') : ''}` 
  });

  return (
    <ReportContainer
      title="Weft Requirement (PPC)"
      description="Weft requirement records from PPC"
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-4 print:hidden">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode as any}
          showDate={true}
          dateRange={dateRange}
          onDateRangeChange={(range) => {
            if (range) setDateRange(range);
          }}
          showShift={false}
          showSearch={false}
          onRefresh={fetchData}
          loading={loading}
          extraFilters={
            <Button onClick={fetchData} disabled={loading} className="h-9">
              <Search className="mr-2 h-4 w-4" />
              Search
            </Button>
          }
        />
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading weft requirements...</span>
        </div>
      )}

      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <Activity className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-destructive mb-4">{error}</p>
          <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
            Retry
          </button>
        </GlassCard>
      )}

      {!loading && !error && (
        <>
          <DataTable data={data} columns={COLUMNS} keyField="id" />
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground px-1">
            <span>
              Showing <span className="font-semibold text-foreground">{data.length}</span> records
            </span>
            <span>
              Grand Total: <span className="font-semibold text-foreground">{grandTotal.toFixed(2)}</span>
            </span>
          </div>
        </>
      )}
    </ReportContainer>
  );
}
