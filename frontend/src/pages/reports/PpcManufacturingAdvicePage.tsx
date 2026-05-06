import { useState, useEffect, useMemo } from 'react';
import { format, subDays } from 'date-fns';
import { formatDateParam, parseDateOnly } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { Loader2, Settings } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface MfgAdviceData {
  id: number;
  adviceno: string;
  advicetype: string;
  sortno: string;
  customer_name: string;
  quantity: string;
  mfgdt: string;
  loomreedspace: string;
  compflag: string;
}

const TABS = ['All', 'Domestic Advice', 'Export Advice', 'Sample Advice', 'Process Advice'];

const COLUMNS = [
  { key: 'adviceno' as const, header: 'Advice No' },
  { key: 'advicetype' as const, header: 'Type' },
  { key: 'sortno' as const, header: 'Sort No' },
  { key: 'customer_name' as const, header: 'Customer' },
  { key: 'quantity' as const, header: 'Quantity', align: 'right' as const },
  { key: 'mfgdt' as const, header: 'Mfg Date', render: (val: unknown) => val ? format(parseDateOnly(val as string), 'dd/MM/yyyy') : '' },
  { key: 'loomreedspace' as const, header: 'Reed Space', align: 'right' as const },
  { 
    key: 'compflag' as const, 
    header: 'Status',
    render: (val: unknown) => {
      const isDone = val === '1';
      return (
        <span className={`px-2 py-1 rounded-full text-xs font-medium ${
          isDone ? 'bg-green-100 text-green-800 dark:bg-green-900 dark:text-green-200' 
                 : 'bg-yellow-100 text-yellow-800 dark:bg-yellow-900 dark:text-yellow-200'
        }`}>
          {isDone ? 'Done' : 'Pending'}
        </span>
      );
    }
  },
];

export default function PpcManufacturingAdvicePage() {
  const [data, setData] = useState<MfgAdviceData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [adviceType, setAdviceType] = useState('All');
  const [filterMode, setFilterMode] = useState<'current' | 'custom'>('custom');
  
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: subDays(new Date(), 30),
    to: new Date()
  });

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const fromStr = dateRange.from ? formatDateParam(dateRange.from) : formatDateParam(new Date());
      const toStr = dateRange.to ? formatDateParam(dateRange.to) : formatDateParam(new Date());
      const typeParam = adviceType === 'All' ? '' : adviceType;
      
      const res = await api.get(`/api/ppc/manufacturing-advice?from=${fromStr}&to=${toStr}&type=${typeParam}`);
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
  }, [dateRange, adviceType]);

  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(r =>
      (r.adviceno ?? '').toLowerCase().includes(lower) ||
      (r.sortno ?? '').toLowerCase().includes(lower) ||
      (r.customer_name ?? '').toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: COLUMNS.map(c => ({ key: c.key, header: c.header })),
      filename: 'ppc-manufacturing-advice',
      sheetName: 'Manufacturing Advice',
    });
  };

  const handlePrint = () => handlePrintReport({ 
    title: 'Manufacturing Advice (PPC)', 
    dateLabel: `${dateRange.from ? format(dateRange.from, 'dd.MM.yyyy') : ''} - ${dateRange.to ? format(dateRange.to, 'dd.MM.yyyy') : ''}` 
  });

  return (
    <ReportContainer
      title="Manufacturing Advice (PPC)"
      description="Manufacturing advices filtered by date and type"
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-4 print:hidden flex flex-wrap gap-3 items-end">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={setFilterMode as any}
          showDate={true}
          dateRange={dateRange}
          onDateRangeChange={(range) => {
            if (range) setDateRange(range);
          }}
          showShift={false}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search advice, sort, customer..."
          onRefresh={fetchData}
          loading={loading}
          extraFilters={
            <Select value={adviceType} onValueChange={setAdviceType}>
              <SelectTrigger className="w-[200px] h-9">
                <SelectValue placeholder="Advice Type" />
              </SelectTrigger>
              <SelectContent>
                {TABS.map(t => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading manufacturing advices...</span>
        </div>
      )}

      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <Settings className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-destructive mb-4">{error}</p>
          <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm">
            Retry
          </button>
        </GlassCard>
      )}

      {!loading && !error && (
        <>
          <DataTable data={filteredData} columns={COLUMNS} keyField="id" />
          <div className="mt-3 text-sm text-muted-foreground px-1">
            Showing <span className="font-semibold text-foreground">{filteredData.length}</span> records
          </div>
        </>
      )}
    </ReportContainer>
  );
}
