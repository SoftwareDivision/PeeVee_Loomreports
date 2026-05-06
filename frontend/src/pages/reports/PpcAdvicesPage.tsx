import { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { parseDateOnly } from '@/utils/dateUtils';
import { Loader2, FileText } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { api } from '@/lib/api';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

interface AdviceData {
  id: number;
  adviceno: string;
  advicedate: string;
  advicetype: string;
  sortno: string;
  customer_name: string;
  quantity: string;
  mfgdt: string;
  compflag: string;
  loomreedspace: string;
  remark: string;
}

const TABS = ['Domestic Advice', 'Export Advice', 'Sample Advice', 'Process Advice'];

export default function PpcAdvicesPage() {
  const [data, setData] = useState<AdviceData[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [searchTerm, setSearchTerm] = useState('');
  const [activeTab, setActiveTab] = useState(TABS[0]);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const res = await api.get(`/api/ppc/advices?type=${activeTab}`);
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
  }, [activeTab]);

  const filteredData = useMemo(() => {
    let result = data;
    if (searchTerm.trim()) {
      const lower = searchTerm.toLowerCase();
      result = result.filter(r =>
        (r.adviceno ?? '').toLowerCase().includes(lower) ||
        (r.sortno ?? '').toLowerCase().includes(lower)
      );
    }
    return result;
  }, [data, searchTerm]);

  const COLUMNS = [
    { key: 'adviceno' as const, header: 'Advice No' },
    { key: 'advicedate' as const, header: 'Advice Date', render: (val: unknown) => val ? format(parseDateOnly(val as string), 'dd/MM/yyyy') : '' },
    { key: 'sortno' as const, header: 'Sort No' },
    { key: 'customer_name' as const, header: 'Customer' },
    { key: 'quantity' as const, header: 'Quantity', align: 'right' as const },
    { key: 'mfgdt' as const, header: 'Mfg Date', render: (val: unknown) => val ? format(parseDateOnly(val as string), 'dd/MM/yyyy') : '' },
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

  const handleExport = () => {
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: COLUMNS.map(c => ({ key: c.key, header: c.header })),
      filename: `ppc-${activeTab.toLowerCase().replace(' ', '-')}`,
      sheetName: activeTab,
    });
  };

  const handlePrint = () => handlePrintReport({ title: `${activeTab} (PPC)`, dateLabel: 'All Records' });

  return (
    <ReportContainer
      title="Advices (PPC)"
      description="Manufacturing advices from PPC"
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-6 flex space-x-1 border-b border-border print:hidden overflow-x-auto">
        {TABS.map(tab => (
          <button
            key={tab}
            onClick={() => setActiveTab(tab)}
            className={`px-4 py-2 text-sm font-medium whitespace-nowrap border-b-2 transition-colors ${
              activeTab === tab
                ? 'border-primary text-primary'
                : 'border-transparent text-muted-foreground hover:text-foreground hover:border-border'
            }`}
          >
            {tab}
          </button>
        ))}
      </div>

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
          <span className="ml-3 text-muted-foreground">Loading {activeTab}...</span>
        </div>
      )}

      {!loading && error && (
        <GlassCard className="p-8 text-center border-none shadow-none">
          <FileText className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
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
