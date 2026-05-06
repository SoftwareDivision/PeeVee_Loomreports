import { useState, useEffect, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { formatDateParam, parseDateOnly } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { Loader2, Activity } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface WeftReqData {
  id: number;
  sort: string;
  loom: string;
  production: number;
  productiondate: string;
  shift: string;
}

const COLUMNS = [
  { key: 'productiondate' as const, header: 'Date', render: (val: unknown) => val ? format(parseDateOnly(val as string), 'dd/MM/yyyy') : '' },
  { key: 'sort' as const, header: 'Sort' },
  { key: 'loom' as const, header: 'Loom' },
  { key: 'production' as const, header: 'Production', align: 'right' as const, render: (val: unknown) => Number(val).toFixed(2) },
  { key: 'shift' as const, header: 'Shift' },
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
  }, [dateRange]);

  const totalProduction = useMemo(() => {
    return data.reduce((sum, item) => sum + (item.production || 0), 0);
  }, [data]);

  const handleExport = () => {
    exportToExcel({
      data: data as unknown as Record<string, unknown>[],
      columns: COLUMNS.map(c => ({ 
        key: c.key, 
        header: c.header, 
        render: c.key === 'productiondate' ? undefined : c.render 
      })),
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
      description="Production records for weft calculations"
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
              Total Production: <span className="font-semibold text-foreground">{totalProduction.toFixed(2)}</span>
            </span>
          </div>
        </>
      )}
    </ReportContainer>
  );
}
