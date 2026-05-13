import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { ReportFilterBar, type FilterMode } from '@/components/reports/ReportFilterBar';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { getUtcNow } from '@/utils/dateUtils';
import { DateRange } from 'react-day-picker';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';

const TABS = [
    { key: 'avg-epi', label: 'Average EPI' },
    { key: 'avg-ppi', label: 'Average PPI' },
    { key: 'avg-reed-count', label: 'Average Reed Count' },
];

export default function TechnicalAverageReportsPage() {
    const [data, setData] = useState<Record<string, CountLoomData>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState('avg-epi');
    const [searchTerm, setSearchTerm] = useState('');

    // Filter States
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [date, setDate] = useState<Date>(subDays(getUtcNow(), 1));
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(getUtcNow()),
        to: endOfMonth(getUtcNow())
    });

    useEffect(() => { fetchData(); }, [date, filterMode, dateRange]);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            let startDate: Date | undefined;
            let endDate: Date | undefined;

            if (filterMode === 'current') {
                startDate = date;
                endDate = date;
            } else if (filterMode === 'month') {
                startDate = startOfMonth(date);
                endDate = endOfMonth(date);
            } else if (filterMode === 'custom' && dateRange?.from) {
                startDate = dateRange.from;
                endDate = dateRange.to || dateRange.from;
            }

            const results = await Promise.all(
                TABS.map(async (tab) => {
                    const result = await getCountLoomReport(tab.key, startDate, endDate);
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
        const cols: { key: string; header: string; align?: 'left' | 'right' | 'center'; render?: (v: unknown) => React.ReactNode }[] = [
            { key: 'sortNo', header: 'Sort No' },
            { key: 'description', header: 'Description' },
        ];
        const current = data[tabKey];
        if (current && current.data.length > 0) {
            const row = current.data[0];
            if (row.value1Label) cols.push({ key: 'value1', header: row.value1Label, align: 'right', render: (v) => Number(v).toFixed(2) });
            if (row.value2Label) cols.push({ key: 'value2', header: row.value2Label, align: 'right', render: (v) => Number(v).toFixed(2) });
        }
        return cols;
    };

    const currentTabData = data[activeTab]?.data || [];
    const filteredData = useMemo(() => {
        if (!searchTerm) return currentTabData;
        const term = searchTerm.toLowerCase();
        return currentTabData.filter(r =>
            (r.sortNo && r.sortNo.toLowerCase().includes(term)) ||
            (r.description && r.description.toLowerCase().includes(term))
        );
    }, [currentTabData, searchTerm]);

    const handleExport = () => {
        const tabLabel = TABS.find(t => t.key === activeTab)?.label || activeTab;
        exportToExcel({
            data: filteredData as unknown as Record<string, unknown>[],
            columns: getCols(activeTab),
            filename: `tech-averages-${activeTab}`,
            sheetName: tabLabel,
        });
    };

    const handlePrint = () => {
        const tabLabel = TABS.find(t => t.key === activeTab)?.label || activeTab;
        let dateLabel = '';
        if (filterMode === 'current') {
            dateLabel = format(date, 'dd.MM.yyyy');
        } else if (filterMode === 'month') {
            dateLabel = format(date, 'MMMM yyyy');
        } else if (filterMode === 'custom' && dateRange?.from) {
            dateLabel = `${format(dateRange.from, 'dd.MM.yyyy')} - ${format(dateRange.to || dateRange.from, 'dd.MM.yyyy')}`;
        } else {
            dateLabel = format(new Date(), 'dd.MM.yyyy');
        }

        handlePrintReport({
            title: 'Technical Averages',
            dateLabel: `${tabLabel} (${dateLabel})`,
        });
    };

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading technical averages...</span>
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
                <h1 className="text-3xl font-bold gradient-text">Technical Averages</h1>
                <p className="text-muted-foreground">Average EPI, PPI, and Reed Count analysis</p>
            </motion.div>

            <ReportFilterBar
                showDate={true}
                filterMode={filterMode}
                onFilterModeChange={setFilterMode}
                date={date}
                onDateChange={setDate}
                dateRange={dateRange}
                onDateRangeChange={setDateRange}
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
                    <TabsList className="grid grid-cols-3 mb-4">
                        {TABS.map(tab => (
                            <TabsTrigger key={tab.key} value={tab.key}>{tab.label}</TabsTrigger>
                        ))}
                    </TabsList>

                    {TABS.map(tab => {
                        const tabData = data[tab.key];
                        const chartData = tabData?.data ? tabData.data.slice(0, 15) : []; // Show chart for top 15 records
                        const valueLabel = tabData?.data[0]?.value1Label || "Value";

                        return (
                            <TabsContent key={tab.key} value={tab.key}>
                                {tabData ? (
                                    <>
                                        {/* Chart Section */}
                                        {chartData.length > 0 && (
                                            <div className="mb-6 h-[300px]">
                                                <h3 className="text-sm font-medium mb-4 text-center text-muted-foreground">
                                                    Top 15 Records by {valueLabel}
                                                </h3>
                                                <ResponsiveContainer width="100%" height="100%">
                                                    <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                                                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                                                        <XAxis
                                                            dataKey="sortNo"
                                                            stroke="hsl(var(--muted-foreground))"
                                                            fontSize={12}
                                                            tickLine={false}
                                                            axisLine={false}
                                                            label={{ value: 'Sort No', position: 'insideBottom', offset: -10, fill: "hsl(var(--muted-foreground))", fontSize: 10 }}
                                                        />
                                                        <YAxis
                                                            stroke="hsl(var(--muted-foreground))"
                                                            fontSize={12}
                                                            tickLine={false}
                                                            axisLine={false}
                                                            label={{ value: valueLabel, angle: -90, position: 'insideLeft' }}
                                                        />
                                                        <Tooltip
                                                            cursor={{ fill: 'hsl(var(--primary) / 0.1)' }}
                                                            contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }}
                                                        />
                                                        <Legend verticalAlign="top" />
                                                        <Bar
                                                            dataKey="value1"
                                                            name={valueLabel}
                                                            fill="hsl(var(--primary))"
                                                            radius={[4, 4, 0, 0]}
                                                            barSize={40}
                                                        >
                                                            <LabelList dataKey="value1" position="top" />
                                                        </Bar>
                                                    </BarChart>
                                                </ResponsiveContainer>
                                            </div>
                                        )}

                                        <p className="text-sm text-muted-foreground mb-4">Total Looms: {tabData.totalLooms}</p>
                                        <DataTable data={tab.key === activeTab ? filteredData : tabData.data} columns={getCols(tab.key)} keyField="id" />
                                    </>
                                ) : (
                                    <p className="text-muted-foreground">No data available</p>
                                )}
                            </TabsContent>
                        );
                    })}
                </Tabs>
            </GlassCard>
        </div>
    );
}
