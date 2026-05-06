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
  adviceno: string;
  sortno: string;
  customer_name: string;
  quantity: string;
  mfgdt: string;
  remarks: string;
}

const COLUMNS = [
  { key: 'adviceno' as const, header: 'Advice No' },
  { key: 'sortno' as const, header: 'Sort No' },
  { key: 'customer_name' as const, header: 'Customer' },
  { key: 'quantity' as const, header: 'Quantity', align: 'right' as const },
  { key: 'mfgdt' as const, header: 'Mfg Date' },
  { key: 'remarks' as const, header: 'Remarks' },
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
      (r.adviceno ?? '').toLowerCase().includes(lower) ||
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
