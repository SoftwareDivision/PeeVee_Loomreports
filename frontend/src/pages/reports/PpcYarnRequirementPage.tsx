import { useEffect, useMemo, useState } from 'react';
import { format } from 'date-fns';
import { Loader2, PackageOpen, Search } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { GlassCard } from '@/components/ui/glass-card';
import { Input } from '@/components/ui/input';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { parseDateOnly } from '@/utils/dateUtils';

interface YarnRequirementAdvice {
  id: number;
  adviceno?: string;
  advicedate?: string;
  sortno: string;
  warp_count_1?: string;
  warp_yarn_type_1?: string;
  customer_name?: string;
  orderno?: string;
  orderdate?: string;
  warp_yarn_req_count1?: string;
  quality?: string;
  partyname?: string;
}

const formatAdviceDate = (value: string | null | undefined) => {
  if (!value) return '';
  try {
    return format(parseDateOnly(value), 'dd/MM/yyyy');
  } catch {
    return value;
  }
};

const getAdviceNo = (row: YarnRequirementAdvice) => row.adviceno ?? row.orderno ?? '';
const getAdviceDate = (row: YarnRequirementAdvice) => row.advicedate ?? row.orderdate ?? '';
const getWarpCount = (row: YarnRequirementAdvice) => row.warp_count_1 ?? row.warp_yarn_req_count1 ?? '';
const getYarnType = (row: YarnRequirementAdvice) => row.warp_yarn_type_1 ?? row.quality ?? '';
const getCustomerName = (row: YarnRequirementAdvice) => row.customer_name ?? row.partyname ?? '';

const COLUMNS = [
  { key: 'id' as const, header: '#' },
  { key: 'adviceno' as const, header: 'Advice No.' },
  { key: 'advicedate' as const, header: 'Advice Date' },
  { key: 'sortno' as const, header: 'Sort No' },
  { key: 'warp_count_1' as const, header: 'Warp Count' },
  { key: 'warp_yarn_type_1' as const, header: 'Yarn Type' },
  { key: 'customer_name' as const, header: 'Customer Name' },
];

export default function PpcYarnRequirementPage() {
  const [data, setData] = useState<YarnRequirementAdvice[]>([]);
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
    const term = searchTerm.trim().toLowerCase();
    if (!term) return data;

    return data.filter((row) =>
      getAdviceNo(row).toLowerCase().includes(term) ||
      (row.sortno ?? '').toLowerCase().includes(term) ||
      getWarpCount(row).toLowerCase().includes(term) ||
      getYarnType(row).toLowerCase().includes(term) ||
      getCustomerName(row).toLowerCase().includes(term)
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

  const handlePrint = () =>
    handlePrintReport({
      title: 'Yarn Requirement (PPC)',
      dateLabel: 'Pending Advices',
    });

  return (
    <ReportContainer
      title="Yarn Requirement (PPC)"
      description="View-only pending advice records for yarn requirement"
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <GlassCard className="mb-4 rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_6px_20px_rgba(59,130,246,0.08)] print:hidden">
        <h2 className="text-[18px] font-semibold text-slate-800">Yarn Requirement</h2>
        <div className="mt-3 border-t border-slate-200" />
        <div className="mt-5 flex flex-wrap items-center gap-3">
          <div className="relative w-full max-w-[320px]">
            <Search className="pointer-events-none absolute left-3 top-1/2 h-4 w-4 -translate-y-1/2 text-slate-400" />
            <Input
              value={searchTerm}
              onChange={(e) => setSearchTerm(e.target.value)}
              placeholder="Search advice no, sort no, yarn type..."
              className="h-10 border-slate-300 bg-white pl-9 text-slate-900"
            />
          </div>
          <Button variant="outline" onClick={fetchData} disabled={loading} className="h-10 border-slate-300">
            Refresh
          </Button>
        </div>
      </GlassCard>

      {loading && (
        <div className="flex items-center justify-center py-20">
          <Loader2 className="h-8 w-8 animate-spin text-primary" />
          <span className="ml-3 text-muted-foreground">Loading yarn requirements...</span>
        </div>
      )}

      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <PackageOpen className="mx-auto mb-3 h-10 w-10 text-muted-foreground" />
          <p className="mb-4 text-destructive">{error}</p>
          <button onClick={fetchData} className="rounded-md bg-primary px-4 py-2 text-sm text-primary-foreground">
            Retry
          </button>
        </GlassCard>
      )}

      {!loading && !error && (
        <GlassCard className="rounded-2xl border border-slate-200/80 bg-white px-6 py-5 shadow-[0_6px_20px_rgba(59,130,246,0.08)]">
          <div className="flex items-center">
            <h3 className="text-[18px] font-semibold text-slate-800">Yarn Requirement</h3>
          </div>
          <div className="mt-3 border-t border-slate-200" />

          <div className="mt-4 overflow-x-auto">
            <table className="w-full min-w-[980px]">
              <thead>
                <tr className="bg-[#23272b] text-white">
                  {COLUMNS.map((column) => (
                    <th
                      key={column.key}
                      className="border border-slate-600 px-4 py-2 text-center text-sm font-semibold text-white"
                    >
                      {column.header}
                    </th>
                  ))}
                </tr>
              </thead>
              <tbody>
                {filteredData.map((row) => (
                  <tr key={row.id} className="text-center">
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{row.id}</td>
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{getAdviceNo(row)}</td>
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{formatAdviceDate(getAdviceDate(row))}</td>
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{row.sortno}</td>
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{getWarpCount(row)}</td>
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{getYarnType(row)}</td>
                    <td className="border border-slate-300 px-4 py-2 text-sm text-slate-900">{getCustomerName(row)}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>

          <div className="mt-3 px-1 text-sm text-slate-500">
            Showing <span className="font-semibold text-slate-900">{filteredData.length}</span> records
          </div>
        </GlassCard>
      )}
    </ReportContainer>
  );
}
