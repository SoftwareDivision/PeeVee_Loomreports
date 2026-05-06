import { useState, useEffect, useMemo } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, Download, Printer, RefreshCw } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { getAverageReports, AverageReportData } from '@/services/reportService';
import { formatDateForApi } from '@/lib/dateUtils';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { DateRange } from 'react-day-picker';
import { toast } from 'sonner';
import {
    BarChart,
    Bar,
    XAxis,
    YAxis,
    CartesianGrid,
    Tooltip,
    Legend,
    ResponsiveContainer,
    LineChart,
    Line,
    PieChart,
    Pie,
    Cell,
    LabelList,
} from 'recharts';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function AverageReportsGraphical() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [reportData, setReportData] = useState<AverageReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Filter states - use yesterday as default
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [date, setDate] = useState<Date>(subDays(new Date(), 1));
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(subDays(new Date(), 1)),
        to: endOfMonth(subDays(new Date(), 1))
    });
    const [shift, setShift] = useState<string>('All');
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        fetchReportData();
    }, [filterMode, date, dateRange, shift]);

    const fetchReportData = async () => {
        setLoading(true);
        setError(null);
        try {
            let dateParam: string | undefined;
            let startDateParam: string | undefined;
            let endDateParam: string | undefined;

            if (filterMode === 'current') {
                dateParam = formatDateForApi(date);
            } else if (filterMode === 'month') {
                startDateParam = formatDateForApi(startOfMonth(date));
                endDateParam = formatDateForApi(endOfMonth(date));
            } else if (filterMode === 'custom' && dateRange?.from) {
                startDateParam = formatDateForApi(dateRange.from);
                endDateParam = dateRange.to ? formatDateForApi(dateRange.to) : startDateParam;
            }

            const data = await getAverageReports(
                dateParam,
                shift !== 'All' ? shift : undefined,
                startDateParam,
                endDateParam
            );
            setReportData(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to fetch report data');
            console.error('Error fetching average reports:', err);
            toast.error('Failed to fetch report data');
        } finally {
            setLoading(false);
        }
    };

    // Prepare table data
    const tableData = useMemo(() => {
        if (!reportData) return [];
        return reportData.warpCount.map((w, i) => ({
            id: i,
            sortNo: w.sortNo,
            loomCount: w.loomCount,
            warpCount: w.warpCount,
            weftCount: reportData.weftCount[i]?.weftCount || 0,
            warpGlm: reportData.glm[i]?.warpGlm || 0,
            weftGlm: reportData.glm[i]?.weftGlm || 0,
            totalGlm: reportData.glm[i]?.totalGlm || 0,
            warpGsm: reportData.gsm[i]?.warpGsm || 0,
            weftGsm: reportData.gsm[i]?.weftGsm || 0,
            totalGsm: reportData.gsm[i]?.totalGsm || 0,
        }));
    }, [reportData]);

    // Client-side filtering
    const filteredTableData = useMemo(() => {
        if (!searchTerm) return tableData;
        const lower = searchTerm.toLowerCase();
        return tableData.filter(item =>
            item.sortNo.toLowerCase().includes(lower)
        );
    }, [tableData, searchTerm]);

    // Export handler
    const handleExport = () => {
        if (!filteredTableData.length) return;
        exportToExcel({
            data: filteredTableData as unknown as Record<string, unknown>[],
            columns: [
                { key: 'sortNo', header: 'Sort No' },
                { key: 'loomCount', header: 'Loom Count' },
                { key: 'warpCount', header: 'Warp Count' },
                { key: 'weftCount', header: 'Weft Count' },
                { key: 'warpGlm', header: 'Warp GLM' },
                { key: 'weftGlm', header: 'Weft GLM' },
                { key: 'totalGlm', header: 'Total GLM' },
                { key: 'warpGsm', header: 'Warp GSM' },
                { key: 'weftGsm', header: 'Weft GSM' },
                { key: 'totalGsm', header: 'Total GSM' },
            ],
            filename: `average-reports-graphical-${format(date, 'yyyy-MM-dd')}`,
        });
    };

    // Print handler
    const handlePrint = () => handlePrintReport({
        title: 'Average Reports - Graphical View',
        dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
        filters: shift !== 'All' ? { Shift: shift } : undefined
    });

    const columns = [
        { key: 'sortNo' as const, header: 'Sort No', sortable: true },
        { key: 'loomCount' as const, header: 'Loom Count', align: 'right' as const, sortable: true },
        { key: 'warpCount' as const, header: 'Warp Count', align: 'right' as const, sortable: true },
        { key: 'weftCount' as const, header: 'Weft Count', align: 'right' as const, sortable: true },
        { key: 'totalGlm' as const, header: 'Total GLM', align: 'right' as const, render: (v: number) => Number(v).toFixed(2) },
        { key: 'totalGsm' as const, header: 'Total GSM', align: 'right' as const, render: (v: number) => Number(v).toFixed(2) },
    ];

    const chartView = reportData && reportData.warpCount.length > 0 ? (
        <div className="space-y-6">
            {/* Loom Count Distribution */}
            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Loom Count by Sort</h3>
                <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                    <div style={{ minWidth: Math.max(600, reportData.warpCount.length * 60) }} className="h-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <BarChart data={reportData.warpCount} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                                <XAxis dataKey="sortNo" stroke="hsl(var(--muted-foreground))" fontSize={12} angle={-45} textAnchor="end" interval={0} height={60} />
                                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                                <Legend verticalAlign="top" height={36} />
                                <Bar dataKey="loomCount" fill="#3b82f6" name="Loom Count" radius={[4, 4, 0, 0]}>
                                    <LabelList dataKey="loomCount" position="top" angle={-90} offset={12} style={{ fontSize: '10px' }} />
                                </Bar>
                            </BarChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </GlassCard>

            {/* Warp & Weft Count Comparison */}
            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Warp & Weft Count Comparison (by Sort)</h3>
                <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
                    {reportData.warpCount.map((w, i) => {
                        const warpValue = w.warpCount;
                        const weftValue = reportData.weftCount[i]?.weftCount || 0;
                        const donutData = [
                            { name: 'Warp', value: warpValue },
                            { name: 'Weft', value: weftValue },
                        ];
                        return (
                            <div key={w.sortNo} className="flex flex-col items-center bg-accent/5 rounded-xl p-4 border border-border/50 relative">
                                <span className="text-xs font-bold mb-2 truncate max-w-full">{w.sortNo}</span>
                                <div className="h-[200px] w-full relative">
                                    {/* Custom Center Label */}
                                    <div className="absolute top-[50%] left-[50%] -translate-x-[50%] -translate-y-[50%] text-center pointer-events-none z-10">
                                        <div className="text-[#3b82f6] font-bold text-[10px] leading-tight">W: {Number(warpValue).toFixed(2)}</div>
                                        <div className="text-[#f97316] font-bold text-[10px] leading-tight">Wt: {Number(weftValue).toFixed(2)}</div>
                                    </div>
                                    <ResponsiveContainer width="100%" height="100%">
                                        <PieChart>
                                            <Pie
                                                data={donutData}
                                                cx="50%"
                                                cy="50%"
                                                innerRadius={60}
                                                outerRadius={80}
                                                dataKey="value"
                                                paddingAngle={2}
                                                animationDuration={1000}
                                            >
                                                <Cell key="warp" fill="#3b82f6" stroke="transparent" />
                                                <Cell key="weft" fill="#f97316" stroke="transparent" />
                                            </Pie>
                                            <Tooltip
                                                formatter={(value: number, name: string) => [value.toFixed(2), name]}
                                                contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: 8, border: '1px solid hsl(var(--border))', fontSize: '10px' }}
                                            />
                                        </PieChart>
                                    </ResponsiveContainer>
                                </div>
                                <div className="flex gap-3 mt-1">
                                    <div className="flex items-center gap-1">
                                        <div className="w-2 h-2 rounded-full bg-[#3b82f6]"></div>
                                        <span className="text-[9px] text-muted-foreground font-medium">Warp</span>
                                    </div>
                                    <div className="flex items-center gap-1">
                                        <div className="w-2 h-2 rounded-full bg-[#f97316]"></div>
                                        <span className="text-[9px] text-muted-foreground font-medium">Weft</span>
                                    </div>
                                </div>
                            </div>
                        );
                    })}
                </div>
            </GlassCard>

            {/* GLM Analysis */}
            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">GLM (Grams per Linear Meter) Analysis</h3>
                <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                    <div style={{ minWidth: Math.max(600, reportData.glm.length * 60) }} className="h-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={reportData.glm} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                                <XAxis dataKey="sortNo" stroke="hsl(var(--muted-foreground))" fontSize={12} angle={-45} textAnchor="end" interval={0} height={60} />
                                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                                <Legend verticalAlign="top" height={36} />
                                <Line type="monotone" dataKey="warpGlm" stroke="#3b82f6" name="Warp GLM" strokeWidth={2} dot={{ r: 4 }} />
                                <Line type="monotone" dataKey="weftGlm" stroke="#10b981" name="Weft GLM" strokeWidth={2} dot={{ r: 4 }} />
                                <Line type="monotone" dataKey="totalGlm" stroke="#8b5cf6" name="Total GLM" strokeWidth={2} dot={{ r: 4 }} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </GlassCard>

            {/* GSM Analysis */}
            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">GSM (Grams per Square Meter) Analysis</h3>
                <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                    <div style={{ minWidth: Math.max(600, reportData.gsm.length * 60) }} className="h-full">
                        <ResponsiveContainer width="100%" height="100%">
                            <LineChart data={reportData.gsm} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                                <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                                <XAxis dataKey="sortNo" stroke="hsl(var(--muted-foreground))" fontSize={12} angle={-45} textAnchor="end" interval={0} height={60} />
                                <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} />
                                <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                                <Legend verticalAlign="top" height={36} />
                                <Line type="monotone" dataKey="warpGsm" stroke="#ef4444" name="Warp GSM" strokeWidth={2} dot={{ r: 4 }} />
                                <Line type="monotone" dataKey="weftGsm" stroke="#f59e0b" name="Weft GSM" strokeWidth={2} dot={{ r: 4 }} />
                                <Line type="monotone" dataKey="totalGsm" stroke="#ec4899" name="Total GSM" strokeWidth={2} dot={{ r: 4 }} />
                            </LineChart>
                        </ResponsiveContainer>
                    </div>
                </div>
            </GlassCard>

            {/* Loom Distribution Pie Chart */}
            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Loom Distribution by Sort</h3>
                <div className="h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <PieChart>
                            <Pie
                                data={reportData.warpCount}
                                dataKey="loomCount"
                                nameKey="sortNo"
                                cx="50%"
                                cy="50%"
                                outerRadius={100}
                                label={({ sortNo, loomCount }) => `${sortNo}: ${loomCount}`}
                            >
                                {reportData.warpCount.map((entry, index) => (
                                    <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                ))}
                            </Pie>
                            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                            <Legend />
                        </PieChart>
                    </ResponsiveContainer>
                </div>
            </GlassCard>
        </div>
    ) : (
        <div className="text-center p-12 text-muted-foreground">
            <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
            <p>No data available for the selected filters</p>
        </div>
    );

    return (
        <ReportContainer
            title="Average Reports - Graphical View"
            description={`Visual analysis of production averages • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
            onExport={handleExport}
            onPrint={handlePrint}
            chartView={chartView}
            tableView={
                <DataTable
                    data={filteredTableData}
                    columns={columns}
                    keyField="id"
                />
            }
        >
            <div className="mb-4">
                <ReportFilterBar
                    filterMode={filterMode}
                    onFilterModeChange={setFilterMode}
                    date={date}
                    onDateChange={setDate}
                    dateRange={dateRange}
                    onDateRangeChange={setDateRange}
                    shift={shift}
                    onShiftChange={setShift}
                    showShift={true}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    showSearch={true}
                    searchPlaceholder="Search sort..."
                    onRefresh={fetchReportData}
                    loading={loading}
                    className="flex-1"
                />
            </div>

            {error && (
                <GlassCard className="p-4 bg-destructive/10 border-destructive mb-4">
                    <p className="text-destructive">{error}</p>
                </GlassCard>
            )}

            {loading && (
                <div className="flex items-center justify-center py-12">
                    <RefreshCw className="h-8 w-8 animate-spin text-primary" />
                    <span className="ml-3 text-muted-foreground">Loading...</span>
                </div>
            )}
        </ReportContainer>
    );
}
