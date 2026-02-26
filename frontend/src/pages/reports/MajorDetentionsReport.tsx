import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { AlertTriangle, Zap, Wind, Users, HelpCircle, Loader2, RefreshCw } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { cn } from '@/lib/utils';
import { api } from '@/lib/api';
import { Button } from '@/components/ui/button';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Cell, LabelList } from 'recharts';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { DateRange } from 'react-day-picker';
import { handlePrintReport } from '@/utils/printUtils';

interface MajorDetention {
    type: string;
    today: number;
    upToDate: number;
    affectedLooms: number;
}

const iconMap: Record<string, React.ElementType> = {
    PowerFailure: Zap,
    Compressor: Wind,
    LabourShort: Users,
    Other: HelpCircle,
};

const colorMap: Record<string, string> = {
    PowerFailure: 'text-yellow-400',
    Compressor: 'text-blue-400',
    LabourShort: 'text-orange-400',
    Other: 'text-gray-400',
};

const barColors: Record<string, string> = {
    PowerFailure: '#facc15', // yellow-400
    Compressor: '#60a5fa',   // blue-400
    LabourShort: '#fb923c',  // orange-400
    Other: '#9ca3af',        // gray-400
};

export default function MajorDetentionsReport() {
    const [detentions, setDetentions] = useState<MajorDetention[]>([]);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [date, setDate] = useState<Date>(subDays(new Date(), 1));
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(new Date()),
        to: endOfMonth(new Date())
    });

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

            const res = await api.get(`/api/Reports/dashboard?${params.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch detention data');
            const data = await res.json();
            if (data && data.majorDetentions) {
                setDetentions(data.majorDetentions);
            } else {
                setDetentions([]);
            }
        } catch (err) {
            console.error(err);
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    const handlePrint = () => handlePrintReport({
        title: 'Major Detentions Report',
        dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'
    });

    if (loading && !detentions.length) {
        return (
            <div className="flex items-center justify-center min-h-[400px]">
                <Loader2 className="h-8 w-8 animate-spin text-primary" />
                <span className="ml-3 text-muted-foreground">Loading major detentions...</span>
            </div>
        );
    }

    const totalToday = detentions.reduce((sum, d) => sum + d.today, 0);
    const totalUpToDate = detentions.reduce((sum, d) => sum + d.upToDate, 0);
    const totalAffected = detentions.reduce((sum, d) => sum + d.affectedLooms, 0);

    return (
        <ReportContainer
            title="Major Detentions"
            description="Key detention categories affecting production"
            onPrint={handlePrint}
            chartView={
                <div className="h-[350px]">
                    <div className="h-[350px] w-full overflow-x-auto">
                        <div style={{ minWidth: Math.max(800, detentions.length * 100) }} className="h-full">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={detentions} layout="vertical" margin={{ top: 20, right: 30, left: 40, bottom: 5 }}>
                                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" horizontal={false} />
                                    <XAxis type="number" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Duration (min)', position: 'insideBottom', offset: -10 }} />
                                    <YAxis dataKey="type" type="category" stroke="hsl(var(--muted-foreground))" fontSize={12} width={100} label={{ value: 'Detention Type', angle: -90, position: 'insideLeft' }} />
                                    <Tooltip
                                        contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
                                        cursor={{ fill: 'hsl(var(--primary)/0.1)' }}
                                    />
                                    <Legend />
                                    <Bar dataKey="today" name="Today (min)" radius={[0, 4, 4, 0]}>
                                        {detentions.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={barColors[entry.type] || barColors.Other} />
                                        ))}
                                        <LabelList dataKey="today" position="right" />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </div>
                </div>
            }
            tableView={
                <div className="space-y-6">
                    {/* Summary */}
                    <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                        <GlassCard className="p-5 text-center">
                            <AlertTriangle className="h-8 w-8 text-yellow-400 mx-auto mb-2" />
                            <p className="text-sm text-muted-foreground">Today's Total</p>
                            <p className="text-3xl font-bold">{totalToday.toLocaleString()} min</p>
                        </GlassCard>
                        <GlassCard className="p-5 text-center">
                            <p className="text-sm text-muted-foreground">Up-to-Date Total</p>
                            <p className="text-3xl font-bold">{totalUpToDate.toLocaleString()} min</p>
                        </GlassCard>
                        <GlassCard className="p-5 text-center">
                            <p className="text-sm text-muted-foreground">Affected Looms</p>
                            <p className="text-3xl font-bold text-primary">{totalAffected}</p>
                        </GlassCard>
                    </div>

                    {/* Detention Cards */}
                    <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                        {detentions.map((det, index) => {
                            const Icon = iconMap[det.type] || HelpCircle;
                            const color = colorMap[det.type] || 'text-muted-foreground';

                            return (
                                <motion.div key={det.type} initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: index * 0.1 }}>
                                    <GlassCard className="p-6">
                                        <div className="flex items-center gap-3 mb-4">
                                            <div className={cn('p-3 rounded-xl bg-accent/50', color)}>
                                                <Icon className="h-6 w-6" />
                                            </div>
                                            <div>
                                                <h3 className="text-lg font-semibold text-foreground">{det.type}</h3>
                                                <p className="text-xs text-muted-foreground">{det.affectedLooms} looms affected</p>
                                            </div>
                                        </div>

                                        <div className="grid grid-cols-2 gap-4">
                                            <div className="p-3 rounded-lg bg-accent/30">
                                                <p className="text-xs text-muted-foreground">Today</p>
                                                <p className="text-xl font-bold">{det.today.toLocaleString()} min</p>
                                            </div>
                                            <div className="p-3 rounded-lg bg-accent/30">
                                                <p className="text-xs text-muted-foreground">Up-to-Date</p>
                                                <p className="text-xl font-bold">{det.upToDate.toLocaleString()} min</p>
                                            </div>
                                        </div>

                                        {/* Simple bar */}
                                        <div className="mt-4">
                                            <div className="flex justify-between text-xs text-muted-foreground mb-1">
                                                <span>Today vs Up-to-Date</span>
                                                <span>{det.upToDate > 0 ? Math.round((det.today / det.upToDate) * 100) : 0}%</span>
                                            </div>
                                            <div className="h-2 bg-accent/30 rounded-full overflow-hidden">
                                                <div
                                                    className={cn('h-full rounded-full', color.replace('text-', 'bg-'))}
                                                    style={{ width: `${det.upToDate > 0 ? Math.min((det.today / det.upToDate) * 100, 100) : 0}%` }}
                                                />
                                            </div>
                                        </div>
                                    </GlassCard>
                                </motion.div>
                            );
                        })}
                    </div>
                </div>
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
                    onRefresh={fetchData}
                    loading={loading}
                />
            </div>
        </ReportContainer>
    );
}
