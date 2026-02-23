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

export default function ShiftWiseReport() {
    const [data, setData] = useState<ShiftWiseData[]>([]);
    const [overallTodayEff, setOverallTodayEff] = useState(0);
    const [overallMtdEff, setOverallMtdEff] = useState(0);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const yesterday = subDays(new Date(), 1);
    const [date, setDate] = useState<Date>(yesterday);
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [dateRange, setDateRange] = useState<DateRange | undefined>({ from: startOfMonth(new Date()), to: endOfMonth(new Date()) });
    const [searchTerm, setSearchTerm] = useState('');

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
            const res = await api.get(`/api/Reports/machine-wise?${params.toString()}`);

            if (!res.ok) throw new Error('Failed to fetch data');
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const json: any = await res.json();

            if (json && json.machines && Array.isArray(json.machines)) {
                // If the API returns machine-wise data, we need to aggregate it for the Shift Wise report
                // This seems to be the case based on recent API changes/screenshots
                const machines = json.machines;

                const shiftAProd = machines.reduce((acc: number, curr: any) => acc + (Number(curr.shiftA) || 0), 0);
                const shiftBProd = machines.reduce((acc: number, curr: any) => acc + (Number(curr.shiftB) || 0), 0);
                const shiftCProd = machines.reduce((acc: number, curr: any) => acc + (Number(curr.shiftC) || 0), 0);

                // Efficiency aggregation (simple average for now, ideally weighted)
                const shiftAEff = machines.reduce((acc: number, curr: any) => acc + (Number(curr.efficiency) || 0), 0) / (machines.length || 1);
                // Note: Machine data might not have per-shift efficiency, usually just avg efficiency for the machine.
                // If per-shift efficiency is missing, we might default to machine avg or 0.

                const shiftsData: ShiftWiseData[] = [
                    {
                        shift: 'Shift A',
                        todayProduction: shiftAProd,
                        uptoDateProduction: 0, // Not available in daily machine-wise endpoint
                        todayEfficiency: 0, // formatting utility handles 0
                        uptoDateEfficiency: 0
                    },
                    {
                        shift: 'Shift B',
                        todayProduction: shiftBProd,
                        uptoDateProduction: 0,
                        todayEfficiency: 0,
                        uptoDateEfficiency: 0
                    },
                    {
                        shift: 'Shift C',
                        todayProduction: shiftCProd,
                        uptoDateProduction: 0,
                        todayEfficiency: 0,
                        uptoDateEfficiency: 0
                    }
                ];
                setData(shiftsData);
            } else if (json && json.shifts) {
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
                { key: 'loomCount', header: 'Looms' },
                { key: 'production', header: 'Production' },
                { key: 'efficiency', header: 'Efficiency' },
            ],
            filename: `shift-wise-${format(date, 'yyyy-MM-dd')}`,
            sheetName: 'Shift Wise',
        });
    };

    const handlePrint = () => {
        handlePrintReport({
            title: 'Shift Wise Production',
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
            title="Shift Wise Production Report"
            description={`Production summary by shift • ${format(date, 'MMM d, yyyy')}`}
            onExport={handleExport}
            onPrint={handlePrint}
            chartView={
                <div className="h-[350px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={data} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                            <XAxis dataKey="shift" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shift', position: 'insideBottom', offset: -10 }} />
                            <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Production', angle: -90, position: 'insideLeft' }} />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                            />
                            <Legend />
                            <Bar yAxisId="left" dataKey="todayProduction" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Today's Production">
                                <LabelList dataKey="todayProduction" position="top" />
                            </Bar>
                            <Bar yAxisId="left" dataKey="uptoDateProduction" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} name="Upto Date Production">
                                <LabelList dataKey="uptoDateProduction" position="top" />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            }
            tableView={<DataTable data={filteredData} columns={columns} keyField="shift" />}
        >
            <div className="mb-4">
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
                    searchPlaceholder="Search shift..."
                    onRefresh={fetchData}
                    loading={loading}
                />
            </div>

            {error ? (
                <div className="text-destructive p-4 text-center">{error}</div>
            ) : (
                <DataTable data={filteredData} columns={columns} keyField="shift" />
            )}
        </ReportContainer>
    );
}
