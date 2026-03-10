import { useState, useEffect, useMemo } from 'react';
import { format } from 'date-fns';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';

const TABS = [
    { key: 'sort-summary', label: 'Sort Summary' },
    { key: 'loom-type', label: 'Loom Type' },
    { key: 'weave-wise', label: 'Weave Wise' },
    { key: 'frame-wise', label: 'Frame Wise' },
    { key: 'ags-details', label: 'AGS Details' },
    { key: 'name-selvedge', label: 'Name Selvedge' },
];

export default function TechnicalReports() {
    const location = useLocation();
    const navigate = useNavigate();
    const [data, setData] = useState<Record<string, CountLoomData>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [searchTerm, setSearchTerm] = useState('');

    // Sync activeTab with URL
    const activeTab = useMemo(() => {
        const path = location.pathname.split('/').pop();
        return TABS.some(t => t.key === path) ? path! : 'sort-summary';
    }, [location.pathname]);

    const handleTabChange = (value: string) => {
        navigate(`/reports/${value}`);
    };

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
            { key: 'groupKey', header: tabKey === 'sort-summary' || tabKey === 'name-selvedge' ? 'Sort No' : 'Category' },
            { key: 'description', header: 'Description' },
        ];
        const current = data[tabKey];
        if (current && current.data.length > 0) {
            const row = current.data[0];
            if (row.value1Label) base.push({ key: 'value1', header: row.value1Label });
            if (row.value2Label) base.push({ key: 'value2', header: row.value2Label });
            if (row.value3Label) base.push({ key: 'value3', header: row.value3Label });
        }
        return base;
    };

    const currentTabData = data[activeTab]?.data || [];
    const filteredData = useMemo(() => {
        if (!searchTerm) return currentTabData;
        const term = searchTerm.toLowerCase();
        return currentTabData.filter(r =>
            (r.groupKey && String(r.groupKey).toLowerCase().includes(term)) ||
            (r.description && String(r.description).toLowerCase().includes(term)) ||
            (r.sortNo && String(r.sortNo).toLowerCase().includes(term))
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
            title: `${tabLabel} - Technical Reports`,
            dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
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

    const chartView = (
        <div className="space-y-6 print:hidden">
            {activeTab === 'sort-summary' && data[activeTab]?.data.length > 0 && (
                <div className="h-[300px]">
                    <h3 className="text-sm font-medium mb-2 text-muted-foreground">Top Sorts by Loom Count</h3>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data[activeTab].data.slice(0, 10)}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                            <XAxis dataKey="groupKey" stroke="hsl(var(--muted-foreground))" fontSize={11} angle={-45} textAnchor="end" height={60} interval={0} tickLine={false} axisLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} label={{ value: 'Loom Count', angle: -90, position: 'insideLeft' }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                            />
                            <Bar dataKey="value1" name={data[activeTab].data[0].value1Label || "Value"} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={40}>
                                <LabelList dataKey="value1" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}

            {activeTab === 'name-selvedge' && data[activeTab]?.data.length > 0 && (
                <div className="h-[300px]">
                    <h3 className="text-sm font-medium mb-2 text-muted-foreground">Name Selvedge Sort Distribution</h3>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data[activeTab].data}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                            <XAxis dataKey="groupKey" stroke="hsl(var(--muted-foreground))" fontSize={11} angle={-45} textAnchor="end" height={60} interval={0} tickLine={false} axisLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} label={{ value: 'Loom Count', angle: -90, position: 'insideLeft' }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                            />
                            <Bar dataKey="value1" name={data[activeTab].data[0].value1Label || "Value"} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={40}>
                                <LabelList dataKey="value1" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}

            {activeTab === 'frame-wise' && data[activeTab]?.data.length > 0 && (
                <div className="h-[300px]">
                    <h3 className="text-sm font-medium mb-2 text-muted-foreground">Frame Distribution</h3>
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data[activeTab].data}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                            <XAxis dataKey="groupKey" stroke="hsl(var(--muted-foreground))" fontSize={11} angle={-45} textAnchor="end" height={60} interval={0} tickLine={false} axisLine={false} />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} tickLine={false} axisLine={false} label={{ value: 'Count', angle: -90, position: 'insideLeft' }} />
                            <Tooltip
                                cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                            />
                            <Bar dataKey="value1" name={data[activeTab].data[0].value1Label || "Value"} fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} barSize={40}>
                                <LabelList dataKey="value1" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            )}
        </div>
    );

    const tableView = (
        <Tabs value={activeTab} onValueChange={handleTabChange}>
            <div className="overflow-x-auto pb-2 scrollbar-none print:hidden">
                <TabsList className="flex w-max min-w-full md:grid md:w-full md:grid-cols-3 lg:grid-cols-6 mb-4">
                    {TABS.map(tab => (
                        <TabsTrigger key={tab.key} value={tab.key} className="px-4 whitespace-nowrap">{tab.label}</TabsTrigger>
                    ))}
                </TabsList>
            </div>

            {TABS.map(tab => (
                <TabsContent key={tab.key} value={tab.key}>
                    {data[tab.key] ? (
                        <div className="pt-2">
                            <p className="text-sm text-muted-foreground font-medium mb-4 print:hidden">Total Looms: {data[tab.key].totalLooms}</p>
                            <DataTable
                                data={tab.key === activeTab ? filteredData : data[tab.key].data}
                                columns={getCols(tab.key)}
                                keyField="id"
                                pageSize={15}
                            />
                        </div>
                    ) : (
                        <p className="text-muted-foreground">No data available</p>
                    )}
                </TabsContent>
            ))}
        </Tabs>
    );

    return (
        <ReportContainer
            title="Technical Reports"
            description="Sort, weave, frame, AGS and selvedge analysis"
            onExport={handleExport}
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
                    showDate={false}
                    showSearch={true}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    searchPlaceholder="Search sort/description..."
                    onRefresh={fetchData}
                    loading={loading}
                    className="print:hidden"
                />
            </div>
        </ReportContainer>
    );
}
