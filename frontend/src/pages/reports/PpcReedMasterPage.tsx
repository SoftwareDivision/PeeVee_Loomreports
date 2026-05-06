import { useState, useEffect, useMemo } from 'react';
import { Loader2, BookOpen } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface ReedMasterData {
  id: number;
  reed_type: string;
  reed_count: string;
  total: string;
}

const COLUMNS = [
  { key: 'reed_type'  as const, header: 'Reed Type' },
  { key: 'reed_count' as const, header: 'Reed Count', align: 'right' as const },
  { key: 'total'      as const, header: 'Total',      align: 'right' as const },
];

export default function PpcReedMasterPage() {
  const [data, setData]             = useState<ReedMasterData[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [reedType, setReedType]     = useState('All');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res  = await api.get('/api/ppc/reed-master');
      if (!res.ok) throw new Error(`Server error: ${res.status}`);
      const json = await res.json();
      setData(Array.isArray(json) ? json : []);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => { fetchData(); }, []);

  // Distinct reed types for the dropdown
  const reedTypes = useMemo(() => {
    const types = [...new Set(data.map(r => r.reed_type).filter(Boolean))].sort();
    return types;
  }, [data]);

  // Combined filter: reed type dropdown + text search
  const filteredData = useMemo(() => {
    let result = data;
    if (reedType !== 'All') {
      result = result.filter(r => r.reed_type === reedType);
    }
    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(r =>
        (r.reed_type  ?? '').toLowerCase().includes(lower) ||
        (r.reed_count ?? '').toLowerCase().includes(lower)
      );
    }
    return result;
  }, [data, reedType, searchTerm]);

  // Summary stats
  const totalRecords = filteredData.length;
  const totalSum     = useMemo(() =>
    filteredData.reduce((sum, r) => sum + (parseInt(r.total, 10) || 0), 0),
  [filteredData]);

  const handleExport = () => {
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: COLUMNS,
      filename: 'ppc-reed-master',
      sheetName: 'Reed Master (PPC)',
    });
  };

  const handlePrint = () =>
    handlePrintReport({ title: 'Reed Master (PPC)', dateLabel: 'All Records' });

  return (
    <ReportContainer
      title="Reed Master (PPC)"
      description="Reed master data from PPC"
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={undefined}
      tableView={undefined}
    >
      {/* Filters */}
      <div className="mb-4 flex flex-wrap gap-3 items-end print:hidden">
        <ReportFilterBar
          showDate={false}
          showShift={false}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search reed type, count..."
          onRefresh={fetchData}
          loading={loading}
          extraFilters={
            <Select value={reedType} onValueChange={setReedType}>
              <SelectTrigger className="w-[220px] h-9">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Types</SelectItem>
                {reedTypes.map(t => (
                  <SelectItem key={t} value={t}>{t}</SelectItem>
                ))}
              </SelectContent>
            </Select>
          }
        />
      </div>

      {/* Loading */}
      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading reed master data...</span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <BookOpen className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="text-destructive mb-4">{error}</p>
          <button
            onClick={fetchData}
            className="px-4 py-2 bg-primary text-primary-foreground rounded-md text-sm"
          >
            Retry
          </button>
        </GlassCard>
      )}

      {/* Table */}
      {!loading && !error && (
        <>
          <DataTable
            data={filteredData}
            columns={COLUMNS}
            keyField="id"
          />

          {/* Summary Bar */}
          <div className="mt-3 flex items-center justify-between text-sm text-muted-foreground px-1">
            <span>
              Showing <span className="font-semibold text-foreground">{totalRecords}</span> records
              {reedType !== 'All' && (
                <span> · {reedType}</span>
              )}
            </span>
            <span>
              Total Stock:{' '}
              <span className="font-semibold text-foreground">{totalSum}</span>
            </span>
          </div>
        </>
      )}
    </ReportContainer>
  );
}
