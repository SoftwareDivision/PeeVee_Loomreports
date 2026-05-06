import { useState, useEffect, useMemo } from 'react';
import { Loader2, Layers } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface YarnMasterData {
  id: number;
  yarn_type: string;
  count: string;
  material_type: string;
  cone_wt: string;
  blend_per: string;
  blend_type: string;
  countnew: string;
}

const COLUMNS = [
  { key: 'yarn_type'     as const, header: 'Yarn Type' },
  { key: 'count'         as const, header: 'Count',         align: 'right' as const },
  { key: 'material_type' as const, header: 'Material Type' },
  { key: 'cone_wt'       as const, header: 'Cone Wt',       align: 'right' as const },
  { key: 'blend_per'     as const, header: 'Blend %',       align: 'right' as const },
  { key: 'blend_type'    as const, header: 'Blend Type' },
  { key: 'countnew'      as const, header: 'Count New',     align: 'right' as const },
];

export default function PpcYarnMasterPage() {
  const [data, setData]             = useState<YarnMasterData[]>([]);
  const [loading, setLoading]       = useState(true);
  const [error, setError]           = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [yarnType, setYarnType]     = useState('All');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res  = await api.get('/api/ppc/yarn-master');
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

  // Distinct yarn types for the dropdown
  const yarnTypes = useMemo(() => {
    const types = [...new Set(data.map(r => r.yarn_type).filter(Boolean))].sort();
    return types;
  }, [data]);

  // Combined filter: yarn type dropdown + text search
  const filteredData = useMemo(() => {
    let result = data;
    if (yarnType !== 'All') {
      result = result.filter(r => r.yarn_type === yarnType);
    }
    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(r =>
        (r.yarn_type     ?? '').toLowerCase().includes(lower) ||
        (r.count         ?? '').toLowerCase().includes(lower) ||
        (r.material_type ?? '').toLowerCase().includes(lower) ||
        (r.blend_type    ?? '').toLowerCase().includes(lower) ||
        (r.countnew      ?? '').toLowerCase().includes(lower)
      );
    }
    return result;
  }, [data, yarnType, searchTerm]);

  const totalRecords = filteredData.length;

  const handleExport = () => {
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: COLUMNS,
      filename: 'ppc-yarn-master',
      sheetName: 'Yarn Master (PPC)',
    });
  };

  const handlePrint = () =>
    handlePrintReport({ title: 'Yarn Master (PPC)', dateLabel: 'All Records' });

  return (
    <ReportContainer
      title="Yarn Master (PPC)"
      description="Yarn master data from PPC"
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
          searchPlaceholder="Search yarn type, material..."
          onRefresh={fetchData}
          loading={loading}
          extraFilters={
            <Select value={yarnType} onValueChange={setYarnType}>
              <SelectTrigger className="w-[180px] h-9">
                <SelectValue placeholder="All Types" />
              </SelectTrigger>
              <SelectContent>
                <SelectItem value="All">All Types</SelectItem>
                {yarnTypes.map(t => (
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
          <span className="ml-3 text-muted-foreground">Loading yarn master data...</span>
        </div>
      )}

      {/* Error */}
      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <Layers className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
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
              {yarnType !== 'All' && (
                <span> · {yarnType}</span>
              )}
            </span>
            <span>
              Total Records:{' '}
              <span className="font-semibold text-foreground">{data.length}</span>
            </span>
          </div>
        </>
      )}
    </ReportContainer>
  );
}
