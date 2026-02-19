import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList } from 'recharts';

export default function LoomDetailsReportPage() {
    const [data, setData] = useState<CountLoomData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => { fetchData(); }, []);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await getCountLoomReport('loom-program');
            setData(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    const [searchTerm, setSearchTerm] = useState('');

    const filteredData = data?.data.filter(item =>
        item.loomNo.toString().includes(searchTerm) ||
        item.sortNo.toLowerCase().includes(searchTerm.toLowerCase()) ||
        item.description.toLowerCase().includes(searchTerm.toLowerCase())
    ) || [];

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading loom details...</span>
        </div>
    );

    if (error) return (
        <GlassCard className="p-8 text-center">
            <p className="text-destructive mb-4">{error}</p>
            <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
        </GlassCard>
    );

    const cols = [
        { key: 'loomNo' as const, header: 'Loom No', align: 'right' as const },
        { key: 'sortNo' as const, header: 'Sort No' },
        { key: 'groupKey' as const, header: 'Shed' },
        { key: 'description' as const, header: 'Type / Status' },
        { key: 'value1' as const, header: 'RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
        { key: 'value2' as const, header: 'Efficiency %', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
        { key: 'extra' as const, header: 'Beam No' },
    ];

    return (
        <div className="space-y-6">
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}
                className="flex flex-col sm:flex-row sm:items-center justify-between gap-4"
            >
                <div>
                    <h1 className="text-3xl font-bold gradient-text">Loom Details</h1>
                    <p className="text-muted-foreground">Comprehensive loom program and details</p>
                </div>
                <div className="flex gap-2">
                    <button onClick={() => exportToExcel({
                        data: filteredData as unknown as Record<string, unknown>[],
                        columns: cols,
                        filename: 'loom-details',
                        sheetName: 'Loom Details',
                    })} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Export</button>
                    <button onClick={() => handlePrintReport({
                        title: 'Loom Details Report',
                        dateLabel: '',
                    })} className="px-3 py-1.5 text-sm border rounded-md hover:bg-accent">Print</button>
                </div>
            </motion.div>

            <GlassCard className="p-6">
                <div className="mb-6">
                    <ReportFilterBar
                        onRefresh={fetchData}
                        loading={loading}
                        showDate={false}
                        showShift={false}
                        showSearch={true}
                        searchTerm={searchTerm}
                        onSearchChange={setSearchTerm}
                    />
                </div>

                {data && (
                    <>
                        {/* Charts Section */}
                        {data.data.length > 0 && (() => {
                            // Aggregate by Sort No
                            const sortCounts = data.data.reduce((acc, item) => {
                                const sort = item.sortNo || 'Unknown';
                                acc[sort] = (acc[sort] || 0) + 1;
                                return acc;
                            }, {} as Record<string, number>);

                            const chartData = Object.entries(sortCounts)
                                .map(([name, value]) => ({ name, value }))
                                .sort((a, b) => b.value - a.value)
                                .slice(0, 10); // Top 10 sorts

                            const COLORS = ['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658', '#8dd1e1', '#a4de6c', '#d0ed57'];

                            return (
                                <div className="mb-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
                                    <div className="lg:col-span-1 h-[300px]">
                                        <h3 className="text-sm font-medium mb-4 text-center text-muted-foreground">Top Sort Distribution</h3>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <PieChart>
                                                <Pie
                                                    data={chartData}
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={60}
                                                    outerRadius={80}
                                                    paddingAngle={5}
                                                    dataKey="value"
                                                    label={({ name, percent, value }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                                                >
                                                    {chartData.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                                    ))}
                                                </Pie>
                                                <Tooltip
                                                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                                                />
                                                <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                    <div className="lg:col-span-2 h-[300px]">
                                        <h3 className="text-sm font-medium mb-4 text-muted-foreground">Sort Usage (Top 10)</h3>
                                        <ResponsiveContainer width="100%" height="100%">
                                            <BarChart data={chartData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                                                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                                                <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Loom Count', position: 'insideBottom', offset: -10 }} />
                                                <YAxis dataKey="name" type="category" width={100} stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Sort No', angle: -90, position: 'insideLeft' }} />
                                                <Tooltip
                                                    cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                                    contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                                                />
                                                <Bar dataKey="value" name="Loom Count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={20}>
                                                    <LabelList dataKey="value" position="right" />
                                                </Bar>
                                            </BarChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            );
                        })()}

                        <p className="text-sm text-muted-foreground mb-4">Total Looms: {data.totalLooms}</p>
                        <DataTable data={filteredData} columns={cols} keyField="id" />
                    </>
                )}
            </GlassCard>
        </div>
    );
}
