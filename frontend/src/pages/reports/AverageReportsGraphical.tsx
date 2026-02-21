import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { BarChart3, Calendar, Clock, Download, Filter, TrendingUp } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { getAverageReports, AverageReportData } from '@/services/reportService';
import { formatDateForApi } from '@/lib/dateUtils';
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

type FilterMode = 'current' | 'month' | 'custom';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function AverageReportsGraphical() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [reportData, setReportData] = useState<AverageReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [selectedMonth, setSelectedMonth] = useState<string>(
        `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    );
    const [customStartDate, setCustomStartDate] = useState<Date>(new Date());
    const [customEndDate, setCustomEndDate] = useState<Date>(new Date());
    const [selectedShift, setSelectedShift] = useState<string>('');

    useEffect(() => {
        fetchReportData();
    }, [filterMode, selectedDate, selectedMonth, customStartDate, customEndDate, selectedShift]);

    const fetchReportData = async () => {
        setLoading(true);
        setError(null);
        try {
            let dateParam: string | undefined;
            let startDateParam: string | undefined;
            let endDateParam: string | undefined;

            if (filterMode === 'current') {
                dateParam = formatDateForApi(selectedDate);
            } else if (filterMode === 'month') {
                const [year, month] = selectedMonth.split('-');
                const firstDay = new Date(parseInt(year), parseInt(month) - 1, 1);
                const lastDay = new Date(parseInt(year), parseInt(month), 0);
                startDateParam = formatDateForApi(firstDay);
                endDateParam = formatDateForApi(lastDay);
            } else if (filterMode === 'custom') {
                startDateParam = formatDateForApi(customStartDate);
                endDateParam = formatDateForApi(customEndDate);
            }

            const data = await getAverageReports(
                dateParam,
                selectedShift || undefined,
                startDateParam,
                endDateParam
            );
            setReportData(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to fetch report data');
            console.error('Error fetching average reports:', err);
        } finally {
            setLoading(false);
        }
    };

    const renderFilters = () => (
        <GlassCard className="p-4 mb-6">
            <div className="space-y-4">
                {/* Filter Mode Selection */}
                <div>
                    <label className="block text-sm font-medium mb-2">
                        <Filter className="h-4 w-4 inline mr-1" />
                        Filter Mode
                    </label>
                    <div className="flex gap-2 flex-wrap">
                        <Button
                            variant={filterMode === 'current' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setFilterMode('current')}
                        >
                            Current Date
                        </Button>
                        <Button
                            variant={filterMode === 'month' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setFilterMode('month')}
                        >
                            Month Wise
                        </Button>
                        <Button
                            variant={filterMode === 'custom' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setFilterMode('custom')}
                        >
                            Custom Range
                        </Button>
                    </div>
                </div>

                {/* Date Filters based on mode */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {filterMode === 'current' && (
                        <div>
                            <label className="block text-sm font-medium mb-2">
                                <Calendar className="h-4 w-4 inline mr-1" />
                                Date
                            </label>
                            <input
                                type="date"
                                value={formatDateForApi(selectedDate)}
                                onChange={(e) => setSelectedDate(new Date(e.target.value))}
                                className="w-full px-3 py-2 border rounded-md bg-background"
                            />
                        </div>
                    )}

                    {filterMode === 'month' && (
                        <div>
                            <label className="block text-sm font-medium mb-2">
                                <Calendar className="h-4 w-4 inline mr-1" />
                                Month
                            </label>
                            <input
                                type="month"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                className="w-full px-3 py-2 border rounded-md bg-background"
                            />
                        </div>
                    )}

                    {filterMode === 'custom' && (
                        <>
                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    <Calendar className="h-4 w-4 inline mr-1" />
                                    Start Date
                                </label>
                                <input
                                    type="date"
                                    value={formatDateForApi(customStartDate)}
                                    onChange={(e) => setCustomStartDate(new Date(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-md bg-background"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    <Calendar className="h-4 w-4 inline mr-1" />
                                    End Date
                                </label>
                                <input
                                    type="date"
                                    value={formatDateForApi(customEndDate)}
                                    onChange={(e) => setCustomEndDate(new Date(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-md bg-background"
                                />
                            </div>
                        </>
                    )}

                    <div>
                        <label className="block text-sm font-medium mb-2">
                            <Clock className="h-4 w-4 inline mr-1" />
                            Shift
                        </label>
                        <select
                            value={selectedShift}
                            onChange={(e) => setSelectedShift(e.target.value)}
                            className="w-full px-3 py-2 border rounded-md bg-background"
                        >
                            <option value="">All Shifts</option>
                            <option value="A">Shift A</option>
                            <option value="B">Shift B</option>
                            <option value="C">Shift C</option>
                        </select>
                    </div>
                </div>

                <div className="flex justify-end">
                    <Button onClick={fetchReportData} disabled={loading}>
                        {loading ? 'Loading...' : 'Refresh'}
                    </Button>
                </div>
            </div>
        </GlassCard>
    );

    return (
        <div className="space-y-6">
            <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex flex-col sm:flex-row items-start sm:items-center justify-between gap-3 sm:gap-4"
            >
                <div>
                    <h1 className="text-xl sm:text-2xl lg:text-3xl font-bold gradient-text">Average Reports - Graphical View</h1>
                    <p className="text-muted-foreground">Visual analysis of production averages</p>
                </div>
                <Button variant="outline" size="sm">
                    <Download className="h-4 w-4 mr-1" />
                    Export
                </Button>
            </motion.div>

            {renderFilters()}

            {error && (
                <GlassCard className="p-4 bg-destructive/10 border-destructive">
                    <p className="text-destructive">{error}</p>
                </GlassCard>
            )}

            {loading ? (
                <GlassCard className="p-12">
                    <div className="flex items-center justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                </GlassCard>
            ) : !reportData || reportData.warpCount.length === 0 ? (
                <GlassCard className="p-12">
                    <div className="text-center text-muted-foreground">
                        <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>No data available for the selected filters</p>
                    </div>
                </GlassCard>
            ) : (
                <>
                    {/* Loom Count Distribution */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4 flex items-center">
                            <TrendingUp className="h-5 w-5 mr-2" />
                            Loom Count by Sort
                        </h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={reportData.warpCount} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="sortNo"
                                        label={{ value: 'Sort Number', position: 'insideBottom', offset: -10 }}
                                    />
                                    <YAxis
                                        label={{ value: 'Loom Count', angle: -90, position: 'insideLeft' }}
                                    />
                                    <Tooltip />
                                    <Legend verticalAlign="top" />
                                    <Bar dataKey="loomCount" fill="#3b82f6" name="Loom Count">
                                        <LabelList dataKey="loomCount" position="top" />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* Warp & Weft Count Comparison */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Warp & Weft Count Comparison</h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={reportData.warpCount.map((w, i) => ({
                                        sortNo: w.sortNo,
                                        warpCount: w.warpCount,
                                        weftCount: reportData.weftCount[i]?.weftCount || '',
                                    }))}
                                    margin={{ top: 20, right: 30, left: 20, bottom: 20 }}
                                >
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="sortNo"
                                        label={{ value: 'Sort Number', position: 'insideBottom', offset: -10 }}
                                    />
                                    <YAxis
                                        label={{ value: 'Count Value', angle: -90, position: 'insideLeft' }}
                                    />
                                    <Tooltip />
                                    <Legend verticalAlign="top" />
                                    <Bar dataKey="warpCount" fill="#10b981" name="Warp Count">
                                        <LabelList dataKey="warpCount" position="top" />
                                    </Bar>
                                    <Bar dataKey="weftCount" fill="#f59e0b" name="Weft Count">
                                        <LabelList dataKey="weftCount" position="top" />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* GLM Analysis */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">GLM (Grams per Linear Meter) Analysis</h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={reportData.glm} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="sortNo"
                                        label={{ value: 'Sort Number', position: 'insideBottom', offset: -10 }}
                                    />
                                    <YAxis
                                        label={{ value: 'GLM', angle: -90, position: 'insideLeft' }}
                                    />
                                    <Tooltip />
                                    <Legend verticalAlign="top" />
                                    <Line type="monotone" dataKey="warpGlm" stroke="#3b82f6" name="Warp GLM" strokeWidth={2}>
                                        <LabelList dataKey="warpGlm" position="top" offset={10} />
                                    </Line>
                                    <Line type="monotone" dataKey="weftGlm" stroke="#10b981" name="Weft GLM" strokeWidth={2}>
                                        <LabelList dataKey="weftGlm" position="top" offset={10} />
                                    </Line>
                                    <Line type="monotone" dataKey="totalGlm" stroke="#8b5cf6" name="Total GLM" strokeWidth={2}>
                                        <LabelList dataKey="totalGlm" position="top" offset={10} />
                                    </Line>
                                </LineChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* GSM Analysis */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">GSM (Grams per Square Meter) Analysis</h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={reportData.gsm} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis
                                        dataKey="sortNo"
                                        label={{ value: 'Sort Number', position: 'insideBottom', offset: -10 }}
                                    />
                                    <YAxis
                                        label={{ value: 'GSM', angle: -90, position: 'insideLeft' }}
                                    />
                                    <Tooltip />
                                    <Legend verticalAlign="top" />
                                    <Line type="monotone" dataKey="warpGsm" stroke="#ef4444" name="Warp GSM" strokeWidth={2}>
                                        <LabelList dataKey="warpGsm" position="top" offset={10} />
                                    </Line>
                                    <Line type="monotone" dataKey="weftGsm" stroke="#f59e0b" name="Weft GSM" strokeWidth={2}>
                                        <LabelList dataKey="weftGsm" position="top" offset={10} />
                                    </Line>
                                    <Line type="monotone" dataKey="totalGsm" stroke="#ec4899" name="Total GSM" strokeWidth={2}>
                                        <LabelList dataKey="totalGsm" position="top" offset={10} />
                                    </Line>
                                </LineChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* Loom Distribution Pie Chart */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Loom Distribution by Sort</h3>
                        <div className="h-[250px] sm:h-[300px]">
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
                                    <Tooltip />
                                    <Legend verticalAlign="top" />
                                </PieChart>
                            </ResponsiveContainer>
                    </GlassCard>
                </>
            )}
        </div>
    );
}

type FilterMode = 'current' | 'month' | 'custom';

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#ec4899'];

export default function AverageReportsGraphical() {
    const [searchParams, setSearchParams] = useSearchParams();
    const [reportData, setReportData] = useState<AverageReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [selectedDate, setSelectedDate] = useState<Date>(new Date());
    const [selectedMonth, setSelectedMonth] = useState<string>(
        `${new Date().getFullYear()}-${String(new Date().getMonth() + 1).padStart(2, '0')}`
    );
    const [customStartDate, setCustomStartDate] = useState<Date>(new Date());
    const [customEndDate, setCustomEndDate] = useState<Date>(new Date());
    const [selectedShift, setSelectedShift] = useState<string>('');

    useEffect(() => {
        fetchReportData();
    }, [filterMode, selectedDate, selectedMonth, customStartDate, customEndDate, selectedShift]);

    const fetchReportData = async () => {
        setLoading(true);
        setError(null);
        try {
            let dateParam: string | undefined;
            let startDateParam: string | undefined;
            let endDateParam: string | undefined;

            if (filterMode === 'current') {
                dateParam = formatDateForApi(selectedDate);
            } else if (filterMode === 'month') {
                const [year, month] = selectedMonth.split('-');
                const firstDay = new Date(parseInt(year), parseInt(month) - 1, 1);
                const lastDay = new Date(parseInt(year), parseInt(month), 0);
                startDateParam = formatDateForApi(firstDay);
                endDateParam = formatDateForApi(lastDay);
            } else if (filterMode === 'custom') {
                startDateParam = formatDateForApi(customStartDate);
                endDateParam = formatDateForApi(customEndDate);
            }

            const data = await getAverageReports(
                dateParam,
                selectedShift || undefined,
                startDateParam,
                endDateParam
            );
            setReportData(data);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Failed to fetch report data');
            console.error('Error fetching average reports:', err);
        } finally {
            setLoading(false);
        }
    };

    const renderFilters = () => (
        <GlassCard className="p-4 mb-6">
            <div className="space-y-4">
                {/* Filter Mode Selection */}
                <div>
                    <label className="block text-sm font-medium mb-2">
                        <Filter className="h-4 w-4 inline mr-1" />
                        Filter Mode
                    </label>
                    <div className="flex gap-2 flex-wrap">
                        <Button
                            variant={filterMode === 'current' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setFilterMode('current')}
                        >
                            Current Date
                        </Button>
                        <Button
                            variant={filterMode === 'month' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setFilterMode('month')}
                        >
                            Month Wise
                        </Button>
                        <Button
                            variant={filterMode === 'custom' ? 'default' : 'outline'}
                            size="sm"
                            onClick={() => setFilterMode('custom')}
                        >
                            Custom Range
                        </Button>
                    </div>
                </div>

                {/* Date Filters based on mode */}
                <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {filterMode === 'current' && (
                        <div>
                            <label className="block text-sm font-medium mb-2">
                                <Calendar className="h-4 w-4 inline mr-1" />
                                Date
                            </label>
                            <input
                                type="date"
                                value={formatDateForApi(selectedDate)}
                                onChange={(e) => setSelectedDate(new Date(e.target.value))}
                                className="w-full px-3 py-2 border rounded-md bg-background"
                            />
                        </div>
                    )}

                    {filterMode === 'month' && (
                        <div>
                            <label className="block text-sm font-medium mb-2">
                                <Calendar className="h-4 w-4 inline mr-1" />
                                Month
                            </label>
                            <input
                                type="month"
                                value={selectedMonth}
                                onChange={(e) => setSelectedMonth(e.target.value)}
                                className="w-full px-3 py-2 border rounded-md bg-background"
                            />
                        </div>
                    )}

                    {filterMode === 'custom' && (
                        <>
                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    <Calendar className="h-4 w-4 inline mr-1" />
                                    Start Date
                                </label>
                                <input
                                    type="date"
                                    value={formatDateForApi(customStartDate)}
                                    onChange={(e) => setCustomStartDate(new Date(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-md bg-background"
                                />
                            </div>
                            <div>
                                <label className="block text-sm font-medium mb-2">
                                    <Calendar className="h-4 w-4 inline mr-1" />
                                    End Date
                                </label>
                                <input
                                    type="date"
                                    value={formatDateForApi(customEndDate)}
                                    onChange={(e) => setCustomEndDate(new Date(e.target.value))}
                                    className="w-full px-3 py-2 border rounded-md bg-background"
                                />
                            </div>
                        </>
                    )}

                    <div>
                        <label className="block text-sm font-medium mb-2">
                            <Clock className="h-4 w-4 inline mr-1" />
                            Shift
                        </label>
                        <select
                            value={selectedShift}
                            onChange={(e) => setSelectedShift(e.target.value)}
                            className="w-full px-3 py-2 border rounded-md bg-background"
                        >
                            <option value="">All Shifts</option>
                            <option value="A">Shift A</option>
                            <option value="B">Shift B</option>
                            <option value="C">Shift C</option>
                        </select>
                    </div>
                </div>

                <div className="flex justify-end">
                    <Button onClick={fetchReportData} disabled={loading}>
                        {loading ? 'Loading...' : 'Refresh'}
                    </Button>
                </div>
            </div>
        </GlassCard>
    );

    return (
        <div className="space-y-6">
            <motion.div
                initial={{ opacity: 0, y: -10 }}
                animate={{ opacity: 1, y: 0 }}
                className="flex items-center justify-between"
            >
                <div>
                    <h1 className="text-3xl font-bold gradient-text">Average Reports - Graphical View</h1>
                    <p className="text-muted-foreground">Visual analysis of production averages</p>
                </div>
                <Button variant="outline" size="sm">
                    <Download className="h-4 w-4 mr-1" />
                    Export
                </Button>
            </motion.div>

            {renderFilters()}

            {error && (
                <GlassCard className="p-4 bg-destructive/10 border-destructive">
                    <p className="text-destructive">{error}</p>
                </GlassCard>
            )}

            {loading ? (
                <GlassCard className="p-12">
                    <div className="flex items-center justify-center">
                        <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
                    </div>
                </GlassCard>
            ) : !reportData || reportData.warpCount.length === 0 ? (
                <GlassCard className="p-12">
                    <div className="text-center text-muted-foreground">
                        <BarChart3 className="h-12 w-12 mx-auto mb-4 opacity-50" />
                        <p>No data available for the selected filters</p>
                    </div>
                </GlassCard>
            ) : (
                <>
                    {/* Loom Count Distribution */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4 flex items-center">
                            <TrendingUp className="h-5 w-5 mr-2" />
                            Loom Count by Sort
                        </h3>
                        <ResponsiveContainer width="100%" height={300}>
                            <BarChart data={reportData.warpCount}>
                                <CartesianGrid strokeDasharray="3 3" />
                                <XAxis dataKey="sortNo" />
                                <YAxis />
                                <Tooltip />
                                <Legend />
                                <Bar dataKey="loomCount" fill="#3b82f6" name="Loom Count" />
                            </BarChart>
                        </ResponsiveContainer>
                    </GlassCard>

                    {/* Warp & Weft Count Comparison */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Warp & Weft Count Comparison</h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={reportData.warpCount.map((w, i) => ({
                                        sortNo: w.sortNo,
                                        warpCount: w.warpCount,
                                        weftCount: reportData.weftCount[i]?.weftCount || '',
                                    }))}
                                >
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="sortNo" />
                                    <YAxis />
                                    <Tooltip />
                                    <Legend />
                                    <Bar dataKey="warpCount" fill="#10b981" name="Warp Count" />
                                    <Bar dataKey="weftCount" fill="#f59e0b" name="Weft Count" />
                                </BarChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* GLM Analysis */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">GLM (Grams per Linear Meter) Analysis</h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={reportData.glm}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="sortNo" />
                                    <YAxis />
                                    <Tooltip />
                                    <Legend />
                                    <Line type="monotone" dataKey="warpGlm" stroke="#3b82f6" name="Warp GLM" strokeWidth={2} />
                                    <Line type="monotone" dataKey="weftGlm" stroke="#10b981" name="Weft GLM" strokeWidth={2} />
                                    <Line type="monotone" dataKey="totalGlm" stroke="#8b5cf6" name="Total GLM" strokeWidth={2} />
                                </LineChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* GSM Analysis */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">GSM (Grams per Square Meter) Analysis</h3>
                        <div className="h-[250px] sm:h-[300px] overflow-x-auto">
                            <ResponsiveContainer width="100%" height="100%">
                                <LineChart data={reportData.gsm}>
                                    <CartesianGrid strokeDasharray="3 3" />
                                    <XAxis dataKey="sortNo" />
                                    <YAxis />
                                    <Tooltip />
                                    <Legend />
                                    <Line type="monotone" dataKey="warpGsm" stroke="#ef4444" name="Warp GSM" strokeWidth={2} />
                                    <Line type="monotone" dataKey="weftGsm" stroke="#f59e0b" name="Weft GSM" strokeWidth={2} />
                                    <Line type="monotone" dataKey="totalGsm" stroke="#ec4899" name="Total GSM" strokeWidth={2} />
                                </LineChart>
                            </ResponsiveContainer>
                    </GlassCard>

                    {/* Loom Distribution Pie Chart */}
                    <GlassCard className="p-3 sm:p-4 lg:p-6">
                        <h3 className="text-base sm:text-lg font-semibold mb-3 sm:mb-4">Loom Distribution by Sort</h3>
                        <div className="h-[250px] sm:h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={reportData.warpCount}
                                        dataKey="loomCount"
                                        nameKey="sortNo"
                                        cx="50%"
                                        cy="50%"
                                        outerRadius={100}
                                        label
                                    >
                                        {reportData.warpCount.map((entry, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                    </GlassCard>
                </>
            )}
        </div>
    );
}
