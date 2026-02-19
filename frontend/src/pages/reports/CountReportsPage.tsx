import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Line, ComposedChart, LabelList } from 'recharts';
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

            {/* Charts Section */}
            {currentData && currentData.length > 0 && (() => {
                // Aggregate Data by Count (GroupKey)
                const chartData = Object.values(currentData.reduce((acc, item) => {
                    const key = item.groupKey || 'Unknown';
                    if (!acc[key]) {
                        acc[key] = { name: key, loomCount: 0, totalEff: 0, count: 0 };
                    }
                    acc[key].loomCount += 1;
                    acc[key].totalEff += item.value2;
                    acc[key].count += 1;
                    return acc;
                }, {} as Record<string, { name: string; loomCount: number; totalEff: number; count: number }>))
                    .map(item => ({
                        ...item,
                        avgEfficiency: parseFloat((item.totalEff / item.count).toFixed(1))
                    }))
                    .sort((a, b) => b.loomCount - a.loomCount) // Sort by most used counts
                    .slice(0, 15); // Top 15

                return (
                    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                        <GlassCard className="p-6">
                            <h3 className="text-sm font-medium text-muted-foreground mb-4">Loom Distribution by Count (Top 15)</h3>
                            <div className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                                        <XAxis
                                            dataKey="name"
                                            stroke="hsl(var(--muted-foreground))"
                                            fontSize={10}
                                            tickLine={false}
                                            axisLine={false}
                                            label={{ value: 'Count', position: 'insideBottom', offset: -10 }}
                                        />
                                        <YAxis
                                            stroke="hsl(var(--muted-foreground))"
                                            fontSize={10}
                                            tickLine={false}
                                            axisLine={false}
                                            label={{ value: 'Loom Count', angle: -90, position: 'insideLeft' }}
                                        />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                                            cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                            formatter={(value: number) => [value, 'Looms']}
                                        />
                                        <Legend verticalAlign="top" />
                                        <Bar dataKey="loomCount" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Loom Count">
                                            <LabelList dataKey="loomCount" position="top" />
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </GlassCard>

                        <GlassCard className="p-6">
                            <h3 className="text-sm font-medium text-muted-foreground mb-4">Average Efficiency by Count</h3>
                            <div className="h-[300px]">
                                <ResponsiveContainer width="100%" height="100%">
                                    <ComposedChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                                        <XAxis
                                            dataKey="name"
                                            stroke="hsl(var(--muted-foreground))"
                                            fontSize={10}
                                            tickLine={false}
                                            axisLine={false}
                                            label={{ value: 'Count', position: 'insideBottom', offset: -10 }}
                                        />
                                        <YAxis
                                            stroke="hsl(var(--muted-foreground))"
                                            fontSize={10}
                                            tickLine={false}
                                            axisLine={false}
                                            domain={[0, 100]}
                                            label={{ value: 'Efficiency %', angle: -90, position: 'insideLeft' }}
                                        />
                                        <Tooltip
                                            contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                                            cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                            formatter={(value: number) => [`${value}%`, 'Avg Efficiency']}
                                        />
                                        <Legend verticalAlign="top" />
                                        <Line type="monotone" dataKey="avgEfficiency" stroke="hsl(217, 91%, 60%)" strokeWidth={2} dot={false} name="Eff %">
                                            <LabelList dataKey="avgEfficiency" position="top" />
                                        </Line>
                                    </ComposedChart>
                                </ResponsiveContainer>
                            </div>
                        </GlassCard>
                    </div>
                );
            })()}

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
