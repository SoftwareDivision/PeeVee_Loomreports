import { useState, useEffect } from 'react';
import { Loader2, Filter, Search } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { api } from '@/lib/api';
import { subDays, format } from 'date-fns';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { handlePrintReport } from '@/utils/printUtils';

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
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const yesterday = subDays(new Date(), 1);
    const [date, setDate] = useState<Date>(yesterday);

    useEffect(() => {
        fetchData();
    }, [date]);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const dateStr = format(date, 'yyyy-MM-dd');
            const res = await api.get(`/api/Reports/shift-wise?date=${dateStr}`);

            if (!res.ok) throw new Error('Failed to fetch data');
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
            const json: any = await res.json();

            if (json && json.shifts) {
                setData(json.shifts);
            } else {
                setData([]);
            }
        } catch (err) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    const handleExport = () => {
        if (!data.length) return;
        const csvHeader = 'Shift,Today Production,Upto Date Production,Today Eff,Upto Date Eff\n';
        const csvRows = data.map(r =>
            `${r.shift},${r.todayProduction},${r.uptoDateProduction},${r.todayEfficiency},${r.uptoDateEfficiency}`
        ).join('\n');
        const blob = new Blob([csvHeader + csvRows], { type: 'text/csv' });
        const url = URL.createObjectURL(blob);
        const a = document.createElement('a');
        a.href = url;
        a.download = `shift-wise-${format(date, 'yyyy-MM-dd')}.csv`;
        a.click();
        URL.revokeObjectURL(url);
    };

    const handlePrint = () => handlePrintReport({
        title: 'Shift Wise Production Report',
        dateLabel: format(date, 'MMM d, yyyy'),
    });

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
    // Weighted efficiency calculation is ideal, but straight average might be acceptable if loom counts are similar.
    // Given the data structure doesn't return loom counts per shift explicitly in the new DTO, we might just average efficiency or sum/count if we had count.
    // For now, let's just Average the efficiencies as a simple approximation or leave blank if strictly weighted needed.
    // Request asked for "Total of all column", implying sum or average.
    const avgTodayEff = data.length ? data.reduce((acc, curr) => acc + (curr.todayEfficiency || 0), 0) / data.length : 0;
    const avgUptoDateEff = data.length ? data.reduce((acc, curr) => acc + (curr.uptoDateEfficiency || 0), 0) / data.length : 0;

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
                            <XAxis dataKey="shift" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                            <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} />
                            <Tooltip
                                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                            />
                            <Legend />
                            <Bar yAxisId="left" dataKey="todayProduction" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Today's Production" />
                            <Bar yAxisId="left" dataKey="uptoDateProduction" fill="hsl(var(--secondary))" radius={[4, 4, 0, 0]} name="Upto Date Production" />
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            }
            tableView={
                <div>
                    <DataTable data={data} columns={columns} keyField="shift" />
                    <div className="mt-4 p-4 bg-muted/50 rounded-lg grid grid-cols-1 md:grid-cols-5 gap-4 font-semibold border border-border text-sm">
                        <span>Grand Total</span>
                        <div className="text-right">{totalTodayProd.toLocaleString()}</div>
                        <div className="text-right">{totalUptoDateProd.toLocaleString()}</div>
                        <div className="text-right">{formatEfficiency(avgTodayEff)}</div>
                        <div className="text-right">{formatEfficiency(avgUptoDateEff)}</div>
                    </div>
                </div>
            }
        >
            <div className="mb-4 flex items-center gap-2">
                <div className="flex items-center gap-2 bg-card p-2 rounded border">
                    <Filter className="h-4 w-4 text-muted-foreground" />
                    <input
                        type="date"
                        value={format(date, 'yyyy-MM-dd')}
                        onChange={(e) => e.target.value && setDate(new Date(e.target.value))}
                        className="bg-transparent border-none focus:outline-none text-sm"
                    />
                </div>
                <Button variant="outline" size="sm" onClick={fetchData}>
                    <Search className="h-4 w-4 mr-2" /> Refresh
                </Button>
            </div>

            {error ? (
                <div className="text-destructive p-4 text-center">{error}</div>
            ) : (
                <DataTable data={data} columns={columns} keyField="shift" />
            )}
        </ReportContainer>
    );
}
