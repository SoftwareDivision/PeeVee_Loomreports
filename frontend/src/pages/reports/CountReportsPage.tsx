import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer } from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getCountLoomReport, type CountLoomData, type CountLoomDetail } from '@/services/countLoomService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

export default function CountReportsPage() {
    const [warpData, setWarpData] = useState<CountLoomData | null>(null);
    const [weftData, setWeftData] = useState<CountLoomData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState('weft-count-wise');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => { fetchData(); }, []);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const [weft, warp] = await Promise.all([
                getCountLoomReport('weft-count-wise'),
                getCountLoomReport('weft-loom-number'),
            ]);
            setWeftData(weft);
            setWarpData(warp);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    const currentData = activeTab === 'weft-count-wise' ? weftData?.data : warpData?.data;

    const filteredData = useMemo(() => {
        if (!currentData) return [];
        if (!searchTerm) return currentData;
        const term = searchTerm.toLowerCase();
        return currentData.filter(r =>
            String(r.loomNo).includes(term) ||
            (r.sortNo && r.sortNo.toLowerCase().includes(term)) ||
            (r.groupKey && r.groupKey.toLowerCase().includes(term))
        );
    }, [currentData, searchTerm]);

    const handleExport = () => {
        exportToExcel({
            data: filteredData as unknown as Record<string, unknown>[],
            columns: detailCols,
            filename: `count-report-${activeTab}`,
            sheetName: activeTab === 'weft-count-wise' ? 'Weft Count Wise' : 'Weft Loom Number',
        });
    };

    const handlePrint = () => {
        handlePrintReport({
            title: 'Count & Loom Reports',
            dateLabel: `Tab: ${activeTab === 'weft-count-wise' ? 'Weft Count Wise' : 'Weft Loom Number'}`,
        });
    };

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading count reports...</span>
        </div>
    );

    if (error) return (
        <GlassCard className="p-8 text-center">
            <p className="text-destructive mb-4">{error}</p>
            <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
        </GlassCard>
    );

    const detailCols = [
        { key: 'loomNo' as const, header: 'Loom No', align: 'right' as const },
        { key: 'sortNo' as const, header: 'Sort No' },
        { key: 'groupKey' as const, header: 'Count' },
        { key: 'value1' as const, header: 'Production', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
        { key: 'value2' as const, header: 'Efficiency', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
    ];

    return (
        <div className="space-y-6">
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
                <div>
                    <h1 className="text-3xl font-bold gradient-text">Count & Loom Reports</h1>
                    <p className="text-muted-foreground">Warp and weft count wise production details</p>
                </div>
            </motion.div>

            <ReportFilterBar
                showDate={false}
                showSearch={true}
                searchTerm={searchTerm}
                onSearchChange={setSearchTerm}
                searchPlaceholder="Search loom/sort/count..."
                onRefresh={fetchData}
                loading={loading}
            />

            <GlassCard className="p-6">
                <div className="flex justify-end gap-2 mb-4">
                    <button onClick={handleExport} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Export</button>
                    <button onClick={handlePrint} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Print</button>
                </div>
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList className="grid grid-cols-2 mb-4">
                        <TabsTrigger value="weft-count-wise">Weft Count Wise</TabsTrigger>
                        <TabsTrigger value="weft-loom-number">Weft Loom Number</TabsTrigger>
                    </TabsList>

                    <TabsContent value="weft-count-wise">
                        {weftData && (
                            <>
                                <p className="text-sm text-muted-foreground mb-4">Total Looms: {weftData.totalLooms}</p>
                                <DataTable data={activeTab === 'weft-count-wise' ? filteredData : weftData.data} columns={detailCols} keyField="id" />
                            </>
                        )}
                    </TabsContent>

                    <TabsContent value="weft-loom-number">
                        {warpData && (
                            <>
                                <p className="text-sm text-muted-foreground mb-4">Total Looms: {warpData.totalLooms}</p>
                                <DataTable data={activeTab === 'weft-loom-number' ? filteredData : warpData.data} columns={detailCols} keyField="id" />
                            </>
                        )}
                    </TabsContent>
                </Tabs>
            </GlassCard>
        </div>
    );
}
