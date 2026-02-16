import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

const TABS = [
    { key: 'sort-summary', label: 'Sort Summary' },
    { key: 'weave-wise', label: 'Weave Wise' },
    { key: 'frame-wise', label: 'Frame Wise' },
    { key: 'ags-details', label: 'AGS Details' },
    { key: 'name-selvedge', label: 'Name Selvedge' },
];

export default function TechnicalReports() {
    const [data, setData] = useState<Record<string, CountLoomData>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState('sort-summary');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => { fetchData(); }, []);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const results = await Promise.all(
                TABS.map(async (tab) => {
                    const result = await getCountLoomReport(tab.key);
                    return { key: tab.key, result };
                })
            );
            const mapped: Record<string, CountLoomData> = {};
            results.forEach(r => { mapped[r.key] = r.result; });
            setData(mapped);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    const getCols = (tabKey: string) => {
        const base: { key: string; header: string; align?: 'left' | 'right' | 'center' }[] = [
            { key: 'groupKey', header: tabKey === 'sort-summary' ? 'Sort No' : 'Category' },
            { key: 'description', header: 'Description' },
        ];
        const current = data[tabKey];
        if (current && current.data.length > 0) {
            const row = current.data[0];
            if (row.value1Label) base.push({ key: 'value1', header: row.value1Label });
            if (row.value2Label) base.push({ key: 'value2', header: row.value2Label });
        }
        return base;
    };

    const currentTabData = data[activeTab]?.data || [];
    const filteredData = useMemo(() => {
        if (!searchTerm) return currentTabData;
        const term = searchTerm.toLowerCase();
        return currentTabData.filter(r =>
            (r.groupKey && r.groupKey.toLowerCase().includes(term)) ||
            (r.description && r.description.toLowerCase().includes(term)) ||
            (r.sortNo && r.sortNo.toLowerCase().includes(term))
        );
    }, [currentTabData, searchTerm]);

    const handleExport = () => {
        const tabLabel = TABS.find(t => t.key === activeTab)?.label || activeTab;
        exportToExcel({
            data: filteredData as unknown as Record<string, unknown>[],
            columns: getCols(activeTab),
            filename: `technical-report-${activeTab}`,
            sheetName: tabLabel,
        });
    };

    const handlePrint = () => {
        const tabLabel = TABS.find(t => t.key === activeTab)?.label || activeTab;
        handlePrintReport({
            title: 'Technical Reports',
            dateLabel: `View: ${tabLabel}`,
        });
    };

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading technical reports...</span>
        </div>
    );

    if (error) return (
        <GlassCard className="p-8 text-center">
            <p className="text-destructive mb-4">{error}</p>
            <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
        </GlassCard>
    );

    return (
        <div className="space-y-6">
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="text-3xl font-bold gradient-text">Technical Reports</h1>
                <p className="text-muted-foreground">Sort, weave, frame, AGS and selvedge analysis</p>
            </motion.div>

            <ReportFilterBar
                showDate={false}
                showSearch={true}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                searchPlaceholder="Search sort/description..."
                onRefresh={fetchData}
                loading={loading}
            />

            <GlassCard className="p-6">
                <div className="flex justify-end gap-2 mb-4">
                    <button onClick={handleExport} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Export</button>
                    <button onClick={handlePrint} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Print</button>
                </div>
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 mb-4">
                        {TABS.map(tab => (
                            <TabsTrigger key={tab.key} value={tab.key}>{tab.label}</TabsTrigger>
                        ))}
                    </TabsList>

                    {TABS.map(tab => (
                        <TabsContent key={tab.key} value={tab.key}>
                            {data[tab.key] ? (
                                <>
                                    <p className="text-sm text-muted-foreground mb-4">Total Looms: {data[tab.key].totalLooms}</p>
                                    <DataTable data={tab.key === activeTab ? filteredData : data[tab.key].data} columns={getCols(tab.key)} keyField="id" />
                                </>
                            ) : (
                                <p className="text-muted-foreground">No data available</p>
                            )}
                        </TabsContent>
                    ))}
                </Tabs>
            </GlassCard>
        </div>
    );
}
