import { useState, useEffect } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcPayloadDateString } from '@/utils/dateUtils';
import { RefreshCw, Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, PieChart, Pie, Cell, ComposedChart, Area, LabelList } from 'recharts';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { getShedWiseSummaryReport, ShedWiseSummaryDto, ShedPerformanceDto } from '@/services/reportService';
import { DateRange } from 'react-day-picker';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function ShedWiseSummaryReport() {
    const [data, setData] = useState<ShedWiseSummaryDto | null>(null);
    const [loading, setLoading] = useState(true);

    // Filter States
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [date, setDate] = useState<Date>(subDays(new Date(), 1));
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(new Date()),
        to: endOfMonth(new Date())
    });
    const [shift, setShift] = useState<string>("All");
    const [searchTerm, setSearchTerm] = useState('');

    const fetchData = async () => {
        setLoading(true);
        try {
            let dateParam = undefined;
            let startDateParam = undefined;
            let endDateParam = undefined;
            const shiftParam = shift === "All" ? undefined : shift;

            if (filterMode === 'current') {
                dateParam = format(date, 'yyyy-MM-dd');
            } else if (filterMode === 'month') {
                startDateParam = format(startOfMonth(date), 'yyyy-MM-dd');
                endDateParam = format(endOfMonth(date), 'yyyy-MM-dd');
            } else if (filterMode === 'custom' && dateRange?.from) {
                startDateParam = format(dateRange.from, 'yyyy-MM-dd');
                endDateParam = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : startDateParam;
            } else {
                // Default to current
                dateParam = format(new Date(), 'yyyy-MM-dd');
            }

            const result = await getShedWiseSummaryReport(dateParam, shiftParam, startDateParam, endDateParam);
            setData(result);
        } catch (error) {
            console.error(error);
            toast.error("Failed to fetch summary report");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [date, filterMode, dateRange, shift]);

    const handleExport = () => {
        if (!data?.sheds.length) return;
        exportToExcel({
            data: data.sheds as unknown as Record<string, unknown>[],
            columns: [
                { key: 'shedName', header: 'Shed' },
                { key: 'loomCount', header: 'Loom Count' },
                { key: 'averageEfficiency', header: 'Avg Efficiency (%)' },
                { key: 'totalProductionMeters', header: 'Total Prod (Mtrs)' },
                { key: 'averageRPM', header: 'Avg RPM' },
                { key: 'totalDetentionMinutes', header: 'Total Detention (Mins)' },
            ],
            filename: `shed-wise-summary-${format(date, 'yyyy-MM-dd')}`,
        });
    };

    const handlePrint = () => handlePrintReport({
        title: 'Shed-Wise Summary Report',
        dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
    });

    // Chart Data Preparation
    const effChartData = data?.sheds.map(s => ({
        name: s.shedName,
        Efficiency: s.averageEfficiency
    })) || [];

    const detentionChartData = data?.sheds.map(s => ({
        name: s.shedName,
        Knotting: s.detentionBreakdown.beamKnotting,
        Electrical: s.detentionBreakdown.electrical,
        Mechanical: s.detentionBreakdown.mechanical,
        Other: s.detentionBreakdown.other
    })) || [];

    const columns = [
        { key: 'shedName', header: 'Shed Name', sortable: true },
        { key: 'loomCount', header: 'Looms', align: 'right' as const },
        { key: 'averageEfficiency', header: 'Avg Eff (%)', align: 'right' as const, render: (v: number) => <span className={v < 80 ? 'text-red-500 font-bold' : v < 90 ? 'text-amber-500 font-bold' : 'text-green-600 font-bold'}>{v.toFixed(2)}%</span> },
        { key: 'totalProductionMeters', header: 'Total Prod (m)', align: 'right' as const, render: (v: number) => v.toLocaleString() },
        { key: 'averageRPM', header: 'Avg RPM', align: 'right' as const, render: (v: number) => Math.round(v) },
        { key: 'totalDetentionMinutes', header: 'Total Stop (min)', align: 'right' as const, render: (v: number) => Math.round(v).toLocaleString() },
    ];

    return (
        <ReportContainer
            title="Shed-wise Summary Report"
            description="Aggregated performance metrics by Shed"
            onExport={handleExport}
            onPrint={handlePrint}
            chartView={
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 h-[400px] print:hidden">
                    {/* Efficiency Chart */}
                    <div className="bg-card/50 rounded-lg p-2 border flex flex-col">
                        <h3 className="text-sm font-medium mb-4 text-center">Efficiency by Shed</h3>
                        <div className="flex-1 w-full overflow-x-auto">
                            <div style={{ minWidth: Math.max(400, effChartData.length * 60) }} className="h-full">
                                <ResponsiveContainer width="100%" height="85%">
                                    <BarChart data={effChartData} layout="vertical" margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" horizontal={false} stroke="hsl(var(--border))" />
                                        <XAxis type="number" domain={[0, 100]} stroke="hsl(var(--muted-foreground))" label={{ value: 'Efficiency %', position: 'insideBottom', offset: -10 }} />
                                        <YAxis dataKey="name" type="category" width={80} stroke="hsl(var(--muted-foreground))" label={{ value: 'Shed', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip
                                            cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
                                            contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                                        />
                                                <Bar dataKey="Efficiency" barSize={20} radius={[0, 4, 4, 0]}>
                                                    {effChartData.map((entry, index) => (
                                                        <Cell key={`cell-${index}`} fill={entry.Efficiency < 80 ? '#ef4444' : entry.Efficiency < 90 ? '#f59e0b' : '#22c55e'} />
                                                    ))}
                                                    <LabelList dataKey="Efficiency" position="right" formatter={(val: number) => `${val.toFixed(1)}%`} fontSize={10} style={{ fill: 'hsl(var(--foreground))' }} />
                                                </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>

                    {/* Detention Chart */}
                    <div className="bg-card/50 rounded-lg p-2 border flex flex-col">
                        <h3 className="text-sm font-medium mb-4 text-center">Detention Breakdown (Mins)</h3>
                        <div className="flex-1 w-full overflow-x-auto">
                            <div style={{ minWidth: Math.max(400, detentionChartData.length * 80) }} className="h-full">
                                <ResponsiveContainer width="100%" height="85%">
                                    <BarChart data={detentionChartData} margin={{ top: 5, right: 30, left: 20, bottom: 5 }}>
                                        <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                                        <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" label={{ value: 'Shed', position: 'insideBottom', offset: -10 }} />
                                        <YAxis stroke="hsl(var(--muted-foreground))" label={{ value: 'Minutes', angle: -90, position: 'insideLeft' }} />
                                        <Tooltip
                                            cursor={{ fill: 'hsl(var(--muted)/0.2)' }}
                                            contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '8px', border: '1px solid hsl(var(--border))' }}
                                        />
                                        <Legend />
                                        <Bar dataKey="Knotting" stackId="a" fill="#3b82f6">
                                            <LabelList dataKey="Knotting" position="center" fill="white" fontSize={10} formatter={(val: number) => val > 0 ? val.toFixed(0) : ''} angle={-90} />
                                        </Bar>
                                        <Bar dataKey="Electrical" stackId="a" fill="#f59e0b">
                                            <LabelList dataKey="Electrical" position="center" fill="white" fontSize={10} formatter={(val: number) => val > 0 ? val.toFixed(0) : ''} angle={-90} />
                                        </Bar>
                                        <Bar dataKey="Mechanical" stackId="a" fill="#ef4444">
                                            <LabelList dataKey="Mechanical" position="center" fill="white" fontSize={10} formatter={(val: number) => val > 0 ? val.toFixed(0) : ''} angle={-90} />
                                        </Bar>
                                        <Bar dataKey="Other" stackId="a" fill="#64748b">
                                            <LabelList dataKey="Other" position="center" fill="white" fontSize={10} formatter={(val: number) => val > 0 ? val.toFixed(0) : ''} angle={-90} />
                                        </Bar>
                                    </BarChart>
                                </ResponsiveContainer>
                            </div>
                        </div>
                    </div>
                </div>
            }
            tableView={<DataTable data={data?.sheds || []} columns={columns} />}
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
            <div className="space-y-6">
                {/* KPI Cards */}
                {data?.overall && (
                    <div className="grid grid-cols-2 md:grid-cols-4 gap-4 print:hidden">
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium text-muted-foreground">Overall Efficiency</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className={`text-2xl font-bold ${data.overall.overallEfficiency < 80 ? 'text-red-500' : 'text-green-600'}`}>
                                    {data.overall.overallEfficiency}%
                                </div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium text-muted-foreground">Total Production</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{data.overall.totalProductionMeters.toLocaleString()} m</div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium text-muted-foreground">Total Stoppage</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold text-amber-500">{Math.round(data.overall.totalDetentionMinutes).toLocaleString()} min</div>
                            </CardContent>
                        </Card>
                        <Card>
                            <CardHeader className="pb-2">
                                <CardTitle className="text-sm font-medium text-muted-foreground">Active Looms</CardTitle>
                            </CardHeader>
                            <CardContent>
                                <div className="text-2xl font-bold">{data.sheds.reduce((acc, s) => acc + s.loomCount, 0)} / {data.overall.totalLooms}</div>
                            </CardContent>
                        </Card>
                    </div>
                )}

                <ReportFilterBar
                    filterMode={filterMode}
                    onFilterModeChange={setFilterMode}
                    date={date}
                    onDateChange={setDate}
                    dateRange={dateRange}
                    onDateRangeChange={setDateRange}
                    showSearch={true}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    searchPlaceholder="Search shed..."
                    onRefresh={fetchData}
                    loading={loading}
                    showShift={true}
                    shift={shift}
                    onShiftChange={setShift}
                    className="print:hidden"
                />
            </div>
        </ReportContainer>
    );
}
