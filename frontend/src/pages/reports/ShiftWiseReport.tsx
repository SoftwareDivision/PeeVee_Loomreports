import { useState, useEffect, useMemo } from 'react';
import { Loader2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format, startOfMonth, endOfMonth } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { DateRange } from 'react-day-picker';

import { ReportProps } from '@/types/reports';

interface ShiftWiseData {
    shift: string;
    todayProduction: number;
    uptoDateProduction: number;
    todayEfficiency: number;
    uptoDateEfficiency: number;
}

interface DefaultResponse {
    shifts: ShiftWiseData[];
}

export default function ShiftWiseReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
    const [data, setData] = useState<ShiftWiseData[]>([]);
    const [overallTodayEff, setOverallTodayEff] = useState(0);
    const [overallMtdEff, setOverallMtdEff] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const yesterday = subDays(new Date(), 1);
    const [date, setDate] = useState<Date>(propDate || yesterday);
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    const [searchTerm, setSearchTerm] = useState('');

    useEffect(() => {
        if (propDate) setDate(propDate);
    }, [propDate]);

    useEffect(() => {
        fetchData();
    }, [date, filterMode, dateRange]);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (filterMode === 'current') {
                params.append('date', format(date, 'yyyy-MM-dd'));
            } else if (filterMode === 'month') {
                params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
                params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
            } else if (filterMode === 'custom' && dateRange?.from) {
                params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
                if (dateRange.to) params.append('endDate', format(dateRange.to, 'yyyy-MM-dd'));
            }
            const res = await api.get(`/api/Reports/shift-wise?${params.toString()}`);

            if (!res.ok) throw new Error('Failed to fetch data');
            const json: any = await res.json();

            if (json && json.shifts) {
                setData(json.shifts);
                setOverallTodayEff(json.overallTodayEff || 0);
                setOverallMtdEff(json.overallUptoDateEff || 0);
            } else {
                setData([]);
                setOverallTodayEff(0);
                setOverallMtdEff(0);
            }
        } catch (err) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    // Client-side search filtering
    const filteredData = useMemo(() => {
        if (!searchTerm) return data;
        const term = searchTerm.toLowerCase();
        return data.filter(r => r.shift.toLowerCase().includes(term));
    }, [data, searchTerm]);

    const handleExport = () => {
        exportToExcel({
            data: filteredData as unknown as Record<string, unknown>[],
            columns: [
                { key: 'shift', header: 'Shift' },
                { key: 'todayProduction', header: "Today's Production" },
                { key: 'uptoDateProduction', header: 'Upto Date Production' },
                { key: 'todayEfficiency', header: "Today's Efficiency (%)" },
                { key: 'uptoDateEfficiency', header: 'Upto Date Efficiency (%)' },
            ],
            filename: `shift-production-${format(date, 'yyyy-MM-dd')}`,
            sheetName: 'Shift Production',
        });
    };

    const handlePrint = () => {
        handlePrintReport({
            title: 'Shift Production Report',
            dateLabel: `Date: ${format(date, 'dd MMM yyyy')}`,
        });
    };

    if (loading && !data.length) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="ml-3 text-muted-foreground">Loading...</span>
            </div>
        );
    }

    const columns = [
        { key: 'shift' as const, header: 'Shift' },
        { key: 'todayProduction' as const, header: "Today's Production", align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
        { key: 'uptoDateProduction' as const, header: "Upto Date Production", align: 'right' as const, render: (v: unknown) => Number(v || 0).toLocaleString() },
        { key: 'todayEfficiency' as const, header: "Today's Effi", align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v || 0)) },
        { key: 'uptoDateEfficiency' as const, header: "Upto Date Effi", align: 'right' as const, render: (v: unknown) => formatEfficiency(Number(v || 0)) },
    ];

    const totalTodayProd = data.reduce((acc, curr) => acc + (curr.todayProduction || 0), 0);
    const totalUptoDateProd = data.reduce((acc, curr) => acc + (curr.uptoDateProduction || 0), 0);
    const avgTodayEff = overallTodayEff;
    const avgUptoDateEff = overallMtdEff;

    return (
        <ReportContainer
            title="Shift Production Report"
            description={`Production summary by shift • ${format(date, 'MMM d, yyyy')}`}
            onExport={handleExport}
            onPrint={handlePrint}
            chartView={
                <div className="h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 25 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                            <XAxis dataKey="shift" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shift', position: 'insideBottom', offset: -10 }} />
                            <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Production', angle: -90, position: 'insideLeft' }} />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                            />
                            <Legend verticalAlign="top" height={36} />
                            <Bar yAxisId="left" dataKey="todayProduction" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Today's Production">
                                <LabelList dataKey="todayProduction" position="top" style={{ fontSize: '10px', fill: 'hsl(var(--foreground))' }} />
                            </Bar>
                            <Bar yAxisId="left" dataKey="uptoDateProduction" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} name="Upto Date Production">
                                <LabelList dataKey="uptoDateProduction" position="top" style={{ fontSize: '10px', fill: 'hsl(var(--foreground))' }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            }
            tableView={
                <div className="space-y-4">
                    <div className="hidden print:block print:overflow-visible">
                        <style dangerouslySetInnerHTML={{
                            __html: `
                            @media print {
                                * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
                                body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
                                .print\\:block { display: block !important; }
                                .break-inside-avoid { break-inside: avoid !important; }
                                @page { size: portrait !important; margin: 0.5cm !important; }
                                .print-text { font-size: 6.5pt !important; }
                                .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
                                .print-table th, .print-table td { border: 0.5pt solid black; padding: 2px 4px; line-height: 1.15; }
                            }
                        `}} />
                    </div>

                    <div className="print:hidden">
                        <DataTable data={filteredData} columns={columns} keyField="shift" />
                    </div>

                    <div className="hidden print:block">
                        <table className="print-table print-text">
                            <thead>
                                <tr className="bg-gray-100 font-bold uppercase">
                                    <th className="text-left w-32">Shift</th>
                                    <th className="text-right w-32">Today's Production</th>
                                    <th className="text-right w-32">Upto Date Production</th>
                                    <th className="text-right w-32">Today's Effi (%)</th>
                                    <th className="text-right w-32">Upto Date Effi (%)</th>
                                </tr>
                            </thead>
                            <tbody>
                                {filteredData.map((row, index) => (
                                    <tr key={row.shift + index.toString()}>
                                        <td>{row.shift}</td>
                                        <td className="text-right">{Number(row.todayProduction || 0).toLocaleString()}</td>
                                        <td className="text-right">{Number(row.uptoDateProduction || 0).toLocaleString()}</td>
                                        <td className="text-right">{formatEfficiency(Number(row.todayEfficiency || 0))}</td>
                                        <td className="text-right">{formatEfficiency(Number(row.uptoDateEfficiency || 0))}</td>
                                    </tr>
                                ))}
                            </tbody>
                            <tfoot>
                                <tr className="bg-gray-100 font-bold">
                                    <td className="text-right uppercase">Total / Average:</td>
                                    <td className="text-right bg-yellow-100">
                                        {totalTodayProd.toLocaleString()}
                                    </td>
                                    <td className="text-right bg-yellow-100">
                                        {totalUptoDateProd.toLocaleString()}
                                    </td>
                                    <td className="text-right bg-yellow-100">
                                        {formatEfficiency(avgTodayEff)}
                                    </td>
                                    <td className="text-right bg-yellow-100">
                                        {formatEfficiency(avgUptoDateEff)}
                                    </td>
                                </tr>
                            </tfoot>
                        </table>
                    </div>

                    <div className="mt-4 p-4 bg-muted/50 rounded-lg border border-border print:hidden">
                        <div className="grid grid-cols-2 lg:grid-cols-4 gap-4 font-semibold text-sm">
                            <div className="flex flex-col gap-1">
                                <span className="text-muted-foreground">Total Today's Prod:</span>
                                <span className="text-primary text-lg">{totalTodayProd.toLocaleString()}</span>
                            </div>
                            <div className="flex flex-col gap-1">
                                <span className="text-muted-foreground">Total Upto Date Prod:</span>
                                <span className="text-primary text-lg">{totalUptoDateProd.toLocaleString()}</span>
                            </div>
                            <div className="flex flex-col gap-1">
                                <span className="text-muted-foreground">Avg Today's Effi:</span>
                                <span className="text-primary text-lg">{formatEfficiency(avgTodayEff)}</span>
                            </div>
                            <div className="flex flex-col gap-1">
                                <span className="text-muted-foreground">Avg Upto Date Effi:</span>
                                <span className="text-primary text-lg">{formatEfficiency(avgUptoDateEff)}</span>
                            </div>
                        </div>
                    </div>
                </div>
            }
        >
            <div className="mb-4">
                <ReportFilterBar
                    filterMode={filterMode}
                    onFilterModeChange={isPrintHub ? undefined : setFilterMode}
                    date={date}
                    onDateChange={setDate}
                    dateRange={dateRange}
                    onDateRangeChange={setDateRange}
                    showSearch={!isPrintHub}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    searchPlaceholder="Search shift..."
                    onRefresh={fetchData}
                    loading={loading}
                />
            </div>

            {error && (
                <div className="text-destructive p-4 text-center">{error}</div>
            )}
        </ReportContainer>
    );
}
