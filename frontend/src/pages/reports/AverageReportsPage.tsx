import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcPayloadDateString } from '@/utils/dateUtils';
import { Ruler, Scale, Calculator, Download, Printer } from 'lucide-react';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { PieChart, Pie, Cell, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { getGLMData, getGSMData, getAVGCountData, ExternalReportResponse } from '@/services/reportService';
import { DateRange } from 'react-day-picker';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';
import { handlePrintReport } from '@/utils/printUtils';

export default function AverageReportsPage() {
    const [glmData, setGlmData] = useState<ExternalReportResponse | null>(null);
    const [gsmData, setGsmData] = useState<ExternalReportResponse | null>(null);
    const [countData, setCountData] = useState<ExternalReportResponse | null>(null);
    const [loading, setLoading] = useState(true);

    // Filter States
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [date, setDate] = useState<Date>(subDays(new Date(), 1));
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(subDays(new Date(), 1)),
        to: endOfMonth(subDays(new Date(), 1))
    });
    const [searchTerm, setSearchTerm] = useState('');

    const fetchData = async () => {
        setLoading(true);
        try {
            let startDateParam: string;
            let endDateParam: string;

            if (filterMode === 'current') {
                startDateParam = format(date, 'yyyy-MM-dd');
                endDateParam = startDateParam;
            } else if (filterMode === 'month') {
                startDateParam = format(startOfMonth(date), 'yyyy-MM-dd');
                endDateParam = format(endOfMonth(date), 'yyyy-MM-dd');
            } else if (filterMode === 'custom' && dateRange?.from) {
                startDateParam = format(dateRange.from, 'yyyy-MM-dd');
                endDateParam = dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : startDateParam;
            } else {
                startDateParam = format(new Date(), 'yyyy-MM-dd');
                endDateParam = startDateParam;
            }

            const [glm, gsm, count] = await Promise.all([
                getGLMData(startDateParam, endDateParam),
                getGSMData(startDateParam, endDateParam),
                getAVGCountData(startDateParam, endDateParam)
            ]);

            setGlmData(glm);
            setGsmData(gsm);
            setCountData(count);
        } catch (error) {
            console.error(error);
            toast.error("Failed to fetch average reports");
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => {
        fetchData();
    }, [date, filterMode, dateRange]);

    const handleExport = () => {
        const rows = [
            { Metric: 'Avg GLM', Warp: glmData?.series[0], Weft: glmData?.series[1], Average: glmData?.series[2] },
            { Metric: 'Avg GSM', Warp: gsmData?.series[0], Weft: gsmData?.series[1], Average: gsmData?.series[2] },
            { Metric: 'Avg Count', Warp: countData?.series[0], Weft: countData?.series[1], Average: countData?.series[2] },
        ];
        const csvHeader = 'Metric,Warp,Weft,Average\n';
        const csvRows = rows.map(r => `${r.Metric},${r.Warp},${r.Weft},${r.Average}`).join('\n');

        const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `average-reports-${format(new Date(), 'yyyy-MM-dd')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handlePrint = () => handlePrintReport({
        title: 'Average Report',
        dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'
    });




    const tableData = useMemo(() => [
        { id: 1, metric: 'Average GLM', warp: glmData?.series[0] || 0, weft: glmData?.series[1] || 0, average: glmData?.series[2] || 0 },
        { id: 2, metric: 'Average GSM', warp: gsmData?.series[0] || 0, weft: gsmData?.series[1] || 0, average: gsmData?.series[2] || 0 },
        { id: 3, metric: 'Average Count', warp: countData?.series[0] || 0, weft: countData?.series[1] || 0, average: countData?.series[2] || 0 },
    ], [glmData, gsmData, countData]);

    // Client-side filtering
    const filteredTableData = useMemo(() => {
        if (!searchTerm) return tableData;
        const lower = searchTerm.toLowerCase();
        return tableData.filter(item =>
            item.metric.toLowerCase().includes(lower)
        );
    }, [tableData, searchTerm]);

    const columns = [
        { key: 'metric', header: 'Metric', sortable: true },
        { key: 'warp', header: 'Warp', align: 'right' as const, render: (v: number) => v.toFixed(2) },
        { key: 'weft', header: 'Weft', align: 'right' as const, render: (v: number) => v.toFixed(2) },
        { key: 'average', header: 'Overall Average', align: 'right' as const, render: (v: number) => <span className="font-bold text-primary">{v.toFixed(2)}</span> },
    ];

    return (
        <ReportContainer
            title="Average Reports"
            description="Key performance metrics: GLM, GSM, and Yarn Count averages"
            onExport={handleExport}
            onPrint={handlePrint}
            chartView={
                <div className="bg-card/50 rounded-lg p-6 border print:hidden">
                    <h3 className="text-sm font-medium mb-4 text-center">Warp vs Weft Comparison</h3>
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        {[
                            { label: 'GLM', warp: glmData?.series[0] || 0, weft: glmData?.series[1] || 0 },
                            { label: 'GSM', warp: gsmData?.series[0] || 0, weft: gsmData?.series[1] || 0 },
                            { label: 'Count', warp: countData?.series[0] || 0, weft: countData?.series[1] || 0 },
                        ].map(({ label, warp, weft }) => {
                            const total = +(warp + weft).toFixed(2);
                            const donutData = [
                                { name: 'Warp', value: +warp.toFixed(2) },
                                { name: 'Weft', value: +weft.toFixed(2) },
                            ];
                            const themeColor = label === 'GLM' ? '#3b82f6' : label === 'GSM' ? '#10b981' : '#f59e0b';
                            
                            return (
                                <div key={label} className="flex flex-col items-center">
                                    <h4 className="text-base font-bold text-foreground mb-1">{label}</h4>
                                    <div className="h-[300px] w-full relative">
                                        <div style={{ 
                                            position: 'absolute', 
                                            top: '50%', 
                                            left: '50%', 
                                            transform: 'translate(-50%, -50%)', 
                                            textAlign: 'center', 
                                            pointerEvents: 'none',
                                            zIndex: 10,
                                            display: 'flex',
                                            flexDirection: 'column',
                                            alignItems: 'center',
                                            justifyContent: 'center'
                                        }}>
                                            <div style={{ color: themeColor, fontSize: '18px', fontWeight: '700', lineHeight: '1.2' }}>{total}</div>
                                            <div style={{ color: '#3b82f6', fontSize: '11px' }}>Warp: {warp.toFixed(2)}</div>
                                            <div style={{ color: '#f97316', fontSize: '11px' }}>Weft: {weft.toFixed(2)}</div>
                                        </div>
                                        <ResponsiveContainer width="100%" height={300}>
                                            <PieChart>
                                                <Pie
                                                    data={donutData}
                                                    cx="50%"
                                                    cy="50%"
                                                    innerRadius={70}
                                                    outerRadius={110}
                                                    dataKey="value"
                                                    paddingAngle={5}
                                                    animationBegin={0}
                                                    animationDuration={1500}
                                                >
                                                    <Cell key="warp" fill="#3b82f6" stroke="transparent" />
                                                    <Cell key="weft" fill="#f97316" stroke="transparent" />
                                                </Pie>
                                                <Tooltip
                                                    formatter={(value: number, name: string) => [value.toFixed(2), name]}
                                                    contentStyle={{
                                                        backgroundColor: 'hsl(var(--card))',
                                                        border: '1px solid hsl(var(--border))',
                                                        borderRadius: '12px',
                                                        boxShadow: '0 10px 15px -3px rgb(0 0 0 / 0.1)',
                                                    }}
                                                />
                                                <Legend 
                                                    verticalAlign="bottom" 
                                                    height={36}
                                                    formatter={(value) => <span className="text-xs font-medium text-muted-foreground">{value}</span>}
                                                />
                                            </PieChart>
                                        </ResponsiveContainer>
                                    </div>
                                </div>
                            );
                        })}
                    </div>
                </div>
            }
            tableView={<DataTable data={filteredTableData} columns={columns} keyField="id" />}
        >
            <style dangerouslySetInnerHTML={{
                __html: `
                @media print {
                  * { -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; }
                  .print\\:hidden { display: none !important; }
                  .print\\:block { display: block !important; }
                  .print-table { border-collapse: collapse; width: 100%; border: 1px solid black; }
                  .print-table th, .print-table td { border: 1px solid black; padding: 4px 8px; text-align: right; }
                  .print-table th.text-left, .print-table td.text-left { text-align: left; }
                }
              `}} />

            <div className="space-y-6">
                {/* KPI Cards screen view */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4 print:hidden">
                    <Card>
                        <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                            <CardTitle className="text-sm font-medium text-muted-foreground">Avg GLM</CardTitle>
                            <Ruler className="h-4 w-4 text-blue-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-blue-600">
                                {glmData?.series[2]?.toFixed(2) || '0.00'}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                Warp: {glmData?.series[0]?.toFixed(2)} | Weft: {glmData?.series[1]?.toFixed(2)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                            <CardTitle className="text-sm font-medium text-muted-foreground">Avg GSM</CardTitle>
                            <Scale className="h-4 w-4 text-green-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-green-600">
                                {gsmData?.series[2]?.toFixed(2) || '0.00'}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                Warp: {gsmData?.series[0]?.toFixed(2)} | Weft: {gsmData?.series[1]?.toFixed(2)}
                            </p>
                        </CardContent>
                    </Card>
                    <Card>
                        <CardHeader className="pb-2 flex flex-row items-center justify-between space-y-0">
                            <CardTitle className="text-sm font-medium text-muted-foreground">Avg Count</CardTitle>
                            <Calculator className="h-4 w-4 text-amber-500" />
                        </CardHeader>
                        <CardContent>
                            <div className="text-2xl font-bold text-amber-600">
                                {countData?.series[2]?.toFixed(2) || '0.00'}
                            </div>
                            <p className="text-xs text-muted-foreground mt-1">
                                Warp: {countData?.series[0]?.toFixed(2)} | Weft: {countData?.series[1]?.toFixed(2)}
                            </p>
                        </CardContent>
                    </Card>
                </div>

                <div className="print:hidden">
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
                        searchPlaceholder="Search metric..."
                        onRefresh={fetchData}
                        loading={loading}
                        showShift={false}
                        className=""
                    />
                </div>
            </div>
        </ReportContainer>
    );
}
