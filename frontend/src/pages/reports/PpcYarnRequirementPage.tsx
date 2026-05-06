import { useState, useEffect, useMemo } from 'react';
import { Loader2, PackageOpen } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface YarnReqData {
  id: number;
  orderno: string;
  orderdate: string;
  sortno: string;
  partyname: string;
  warp_yarn_req_count1?: string;
  quality?: string;
  quantity?: string;
}

const COLUMNS = [
  { key: 'orderno' as const, header: 'Advice No' },
  { key: 'orderdate' as const, header: 'Advice Date' },
  { key: 'sortno' as const, header: 'Sort No' },
  { key: 'warp_yarn_req_count1' as const, header: 'Warp Count', align: 'right' as const },
  { key: 'quality' as const, header: 'Yarn Type' },
  { key: 'partyname' as const, header: 'Customer Name' },
];

export default function PpcYarnRequirementPage() {
  const [data, setData] = useState<YarnReqData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get('/api/ppc/yarn-requirements');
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

  const filteredData = useMemo(() => {
    if (!searchTerm.trim()) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(r =>
      (r.orderno ?? '').toLowerCase().includes(lower) ||
      (r.sortno ?? '').toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: COLUMNS,
      filename: 'ppc-yarn-requirement',
      sheetName: 'Yarn Requirement',
    });
  };

  const handlePrint = () => handlePrintReport({ title: 'Yarn Requirement (PPC)', dateLabel: 'Pending Requirements' });

  return (
    <ReportContainer
      title="Yarn Requirement (PPC)"
      description="Pending yarn requirements from PPC"
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-4 print:hidden">
        <ReportFilterBar
          showDate={false}
          showShift={false}
          showSearch={true}
          searchTerm={searchTerm}
          onSearchChange={setSearchTerm}
          searchPlaceholder="Search advice no, sort no..."
          onRefresh={fetchData}
          loading={loading}
        />
      </div>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading yarn requirements...</span>
        </div>
      )}

      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <PackageOpen className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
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
