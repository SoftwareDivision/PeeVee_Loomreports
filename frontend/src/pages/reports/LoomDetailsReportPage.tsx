import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { PieChart, Pie, Cell, ResponsiveContainer, Tooltip, Legend, BarChart, Bar, XAxis, YAxis, CartesianGrid, LabelList } from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';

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

    const filteredData = data?.data.filter(item => {
        const query = searchTerm.toLowerCase();
        return (item.loomNo && String(item.loomNo).toLowerCase().includes(query)) ||
               (item.sortNo && String(item.sortNo).toLowerCase().includes(query)) ||
               (item.description && String(item.description).toLowerCase().includes(query));
    }) || [];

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

    const handlePrint = () => {
        handlePrintReport({
            title: 'Loom Details Report',
            dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
        });
    };

    const chartView = data && data.data.length > 0 ? (
        <div className="mb-6 grid grid-cols-1 lg:grid-cols-3 gap-6">
            <div className="lg:col-span-1 h-[300px]">
                <h3 className="text-sm font-medium mb-4 text-center text-muted-foreground">Top Sort Distribution</h3>
                <ResponsiveContainer width="100%" height="100%">
                    <PieChart>
                        <Pie
                            data={Object.entries(data.data.reduce((acc, item) => {
                                const sort = item.sortNo || 'Unknown';
                                acc[sort] = (acc[sort] || 0) + 1;
                                return acc;
                            }, {} as Record<string, number>))
                                .map(([name, value]) => ({ name, value }))
                                .sort((a, b) => b.value - a.value)
                                .slice(0, 10)}
                            cx="50%"
                            cy="50%"
                            innerRadius={60}
                            outerRadius={80}
                            paddingAngle={5}
                            dataKey="value"
                            label={({ name, percent, value }) => `${name}: ${value} (${(percent * 100).toFixed(0)}%)`}
                        >
                            {['#0088FE', '#00C49F', '#FFBB28', '#FF8042', '#8884d8', '#82ca9d', '#ffc658', '#8dd1e1', '#a4de6c', '#d0ed57'].map((entry, index) => (
                                <Cell key={`cell-${index}`} fill={entry} />
                            ))}
                        </Pie>
                        <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                        <Legend layout="horizontal" verticalAlign="bottom" align="center" />
                    </PieChart>
                </ResponsiveContainer>
            </div>
            <div className="lg:col-span-2 h-[300px]">
                <h3 className="text-sm font-medium mb-4 text-muted-foreground text-center">Sort Usage (Top 10)</h3>
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart data={Object.entries(data.data.reduce((acc, item) => {
                                const sort = item.sortNo || 'Unknown';
                                acc[sort] = (acc[sort] || 0) + 1;
                                return acc;
                            }, {} as Record<string, number>))
                                .map(([name, value]) => ({ name, value }))
                                .sort((a, b) => b.value - a.value)
                                .slice(0, 10)} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                        <XAxis
                            type="number"
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                            label={{ value: 'Loom Count', position: 'insideBottom', offset: -5, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
                        />
                        <YAxis
                            dataKey="name"
                            type="category"
                            width={100}
                            stroke="hsl(var(--muted-foreground))"
                            fontSize={12}
                            label={{ value: 'Sort No', angle: -90, position: 'insideLeft', offset: -25, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 12 } }}
                        />
                        <Tooltip cursor={{ fill: 'hsl(var(--primary) / 0.1)' }} contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                        <Bar dataKey="value" name="Loom Count" fill="hsl(var(--primary))" radius={[0, 4, 4, 0]} barSize={20}>
                            <LabelList dataKey="value" position="right" />
                        </Bar>
                    </BarChart>
                </ResponsiveContainer>
            </div>
        </div>
    ) : null;

    const tableView = (
        <>
            <p className="text-sm text-muted-foreground mb-4 print:hidden">Total Looms: {data?.totalLooms}</p>
            <DataTable data={filteredData} columns={cols} keyField="id" />
        </>
    );

    return (
        <ReportContainer
            title="Loom Details"
            description="Comprehensive loom program and details"
            onExport={() => exportToExcel({
                data: filteredData as unknown as Record<string, unknown>[],
                columns: cols,
                filename: 'loom-details',
                sheetName: 'Loom Details',
            })}
            onPrint={handlePrint}
            chartView={chartView}
            tableView={tableView}
        >
            <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                  @page { size: landscape; margin: 10mm; }
                  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                  .print-table { border-collapse: collapse; width: 100%; border: 1px solid black !important; }
                  .print-table th, .print-table td { border: 1px solid black !important; padding: 4px 8px; font-size: 10pt; }
                  .print-text { font-size: 10pt; color: black !important; }
                  .print\\:hidden { display: none !important; }
                  .print\\:block { display: block !important; }
                }
              `}} />

            <div className="mb-4">
                <ReportFilterBar
                    onRefresh={fetchData}
                    loading={loading}
                    showDate={false}
                    showShift={false}
                    showSearch={true}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    className="print:hidden"
                />
            </div>
        </ReportContainer>
    );
}
