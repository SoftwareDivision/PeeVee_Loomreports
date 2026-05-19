import { useState, useEffect, useMemo } from 'react';
import { format, startOfMonth, endOfMonth } from 'date-fns';
import { useLocation, useNavigate } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, Line, ComposedChart, LabelList } from 'recharts';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, type FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { getCountLoomReport, type CountLoomData, type CountLoomDetail } from '@/services/countLoomService';
import { getLoomGroups, getLoomMasters } from '@/services/masterService';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

export default function CountReportsPage() {
    const location = useLocation();
    const navigate = useNavigate();
    const [warpData, setWarpData] = useState<CountLoomData | null>(null);
    const [weftData, setWeftData] = useState<CountLoomData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    // Derived active tab from URL path
    const activeTab = location.pathname.includes('weft-loom-number') ? 'weft-loom-number' : 'weft-count-wise';
    const [searchTerm, setSearchTerm] = useState('');
    const [date, setDate] = useState<Date | undefined>(new Date());
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(new Date()),
        to: new Date()
    });
    const [filterMode, setFilterMode] = useState<FilterMode>('current');
    const [shift, setShift] = useState<string>('All');
    const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);
    const [selectedSheds, setSelectedSheds] = useState<string[]>([]);
    const [availableSheds, setAvailableSheds] = useState<string[]>([]);
    const [loomGroups, setLoomGroups] = useState<{ groupId: number, groupName: string }[]>([]);

    const setActiveTab = (tab: string) => {
        navigate(`/reports/${tab}`);
    };

    useEffect(() => {
        const fetchMetadata = async () => {
            try {
                const [groups, looms] = await Promise.all([
                    getLoomGroups(),
                    getLoomMasters()
                ]);
                setLoomGroups(groups);
                
                const uniqueSheds = Array.from(
                    new Set(
                        looms
                            .map((l: any) => l.wvgShed || l.WvgShed)
                            .filter(Boolean)
                    )
                ).sort();
                setAvailableSheds(uniqueSheds as string[]);
            } catch (err) {
                console.error("Failed to fetch filter metadata", err);
            }
        };
        fetchMetadata();
    }, []);

    useEffect(() => { fetchData(); }, [date, dateRange, filterMode, shift, selectedGroupIds, selectedSheds]);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            let startDate: Date | undefined;
            let endDate: Date | undefined;

            if (filterMode === 'current' && date) {
                startDate = date;
                endDate = date;
            } else if (filterMode === 'month' && date) {
                startDate = startOfMonth(date);
                endDate = endOfMonth(date);
            } else if (filterMode === 'custom' && dateRange?.from) {
                startDate = dateRange.from;
                endDate = dateRange.to || dateRange.from;
            }

            const [weft, warp] = await Promise.all([
                getCountLoomReport('weft-count-wise', startDate, endDate, shift, selectedGroupIds, selectedSheds),
                getCountLoomReport('weft-loom-number', startDate, endDate, shift, selectedGroupIds, selectedSheds),
            ]);
            setWeftData(weft);
            setWarpData(warp);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    const currentData = activeTab === 'weft-count-wise' ? weftData?.data : warpData?.data;

    const filteredData = useMemo(() => {
        if (!currentData) return [];
        if (!searchTerm) return currentData;
        const term = searchTerm.toLowerCase();
        return currentData.filter(r =>
            (r.loomNo && String(r.loomNo).toLowerCase().includes(term)) ||
            (r.sortNo && String(r.sortNo).toLowerCase().includes(term)) ||
            (r.groupKey && String(r.groupKey).toLowerCase().includes(term))
        );
    }, [currentData, searchTerm]);

    const handleExport = () => {
        exportToExcel({
            data: filteredData as unknown as Record<string, unknown>[],
            columns: currentCols,
            filename: `count-report-${activeTab}`,
            sheetName: activeTab === 'weft-count-wise' ? 'Weft Count Wise' : 'Weft Loom Number',
        });
    };

    const handlePrint = () => {
        const tabLabel = activeTab === 'weft-count-wise' ? 'Weft Count Wise' : 'Weft Loom Number';
        handlePrintReport({
            title: `${tabLabel} - Count & Loom Reports`,
            dateLabel: `${format(new Date(), 'dd.MM.yyyy')}`,
        });
    };

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading count reports...</span>
        </div>
    );

    if (error) return (
        <GlassCard className="p-8 text-center">
            <p className="text-destructive mb-4">{error}</p>
            <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
        </GlassCard>
    );

    const weftCountCols = [
        { key: 'sortNo' as const, header: 'Sort No.' },
        { key: 'groupKey' as const, header: 'Weft Count' },
        { key: 'WeftMaterial' as const, header: 'Material' },
        { key: 'WeftYarnType' as const, header: 'Yarn Type' },
        { key: 'WeftBlend' as const, header: 'Blend' },
        { key: 'value1' as const, header: 'Loom Count', align: 'right' as const },
        { key: 'value3' as const, header: 'Loom Nos' },
    ];
    
    const loomDetailCols = [
        { key: 'sortNo' as const, header: 'Sort No.' },
        { key: 'value1' as const, header: 'Loom Nos' },
        { key: 'groupKey' as const, header: 'Weft Count' },
        { key: 'WeftMaterial' as const, header: 'Material' },
        { key: 'WeftYarnType' as const, header: 'Yarn Type' },
        { key: 'WeftBlend' as const, header: 'Blend' },
        { key: 'extra' as const, header: 'Shed' },
    ];

    const currentCols = activeTab === 'weft-count-wise' ? weftCountCols : loomDetailCols;

    const chartView = (
        <div className="grid grid-cols-1 lg:grid-cols-2 gap-4 sm:gap-6">
            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-sm font-medium text-muted-foreground mb-3 sm:mb-4 text-center">Loom Distribution by Count (Top 15)</h3>
                <div className="h-[250px] sm:h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <BarChart data={(() => {
                            if (!currentData) return [];
                            const chartData = Object.values(currentData.reduce((acc, item) => {
                                const key = item.groupKey || 'Unknown';
                                if (!acc[key]) acc[key] = { name: key, loomCount: 0, totalEff: 0, count: 0 };
                                acc[key].loomCount += 1;
                                acc[key].totalEff += item.value2;
                                acc[key].count += 1;
                                return acc;
                            }, {} as Record<string, { name: string; loomCount: number; totalEff: number; count: number }>))
                                .map(item => ({
                                    ...item,
                                    avgEfficiency: parseFloat((item.totalEff / item.count).toFixed(1))
                                }))
                                .sort((a, b) => b.loomCount - a.loomCount)
                                .slice(0, 15);
                            return chartData;
                        })()} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                            <defs>
                                <linearGradient id="barGradient" x1="0" y1="0" x2="0" y2="1">
                                    <stop offset="5%" stopColor="hsl(var(--primary))" stopOpacity={0.8} />
                                    <stop offset="95%" stopColor="hsl(var(--primary))" stopOpacity={0.3} />
                                </linearGradient>
                            </defs>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                            <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false}
                                label={{ value: 'Weft Count', position: 'insideBottom', offset: -25, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 11 } }}
                            />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false}
                                label={{ value: 'Loom Count', angle: -90, position: 'insideLeft', offset: 10, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 11 } }}
                            />
                            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                            <Legend verticalAlign="top" iconType="circle" />
                            <Bar dataKey="loomCount" fill="url(#barGradient)" radius={[4, 4, 0, 0]} name="Loom Count">
                                <LabelList dataKey="loomCount" position="top" style={{ fontSize: '10px', fill: 'hsl(var(--muted-foreground))' }} />
                            </Bar>
                        </BarChart>
                    </ResponsiveContainer>
                </div>
            </GlassCard>

            <GlassCard className="p-3 sm:p-4 lg:p-6">
                <h3 className="text-sm font-medium text-muted-foreground mb-3 sm:mb-4 text-center">Average Efficiency by Count</h3>
                <div className="h-[250px] sm:h-[300px]">
                    <ResponsiveContainer width="100%" height="100%">
                        <ComposedChart data={(() => {
                            if (!currentData) return [];
                            const chartData = Object.values(currentData.reduce((acc, item) => {
                                const key = item.groupKey || 'Unknown';
                                if (!acc[key]) acc[key] = { name: key, loomCount: 0, totalEff: 0, count: 0 };
                                acc[key].loomCount += 1;
                                acc[key].totalEff += item.value2;
                                acc[key].count += 1;
                                return acc;
                            }, {} as Record<string, { name: string; loomCount: number; totalEff: number; count: number }>))
                                .map(item => ({
                                    ...item,
                                    avgEfficiency: parseFloat((item.totalEff / item.count).toFixed(1))
                                }))
                                .sort((a, b) => b.loomCount - a.loomCount)
                                .slice(0, 15);
                            return chartData;
                        })()} margin={{ top: 20, right: 30, left: 20, bottom: 40 }}>
                            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" vertical={false} />
                            <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false}
                                label={{ value: 'Weft Count', position: 'insideBottom', offset: -25, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 11 } }}
                            />
                            <YAxis stroke="hsl(var(--muted-foreground))" fontSize={10} tickLine={false} axisLine={false} domain={[0, 100]}
                                label={{ value: 'Efficiency (%)', angle: -90, position: 'insideLeft', offset: 10, style: { fill: 'hsl(var(--muted-foreground))', fontSize: 11 } }}
                            />
                            <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 8 }} />
                            <Legend verticalAlign="top" iconType="circle" />
                            <Line type="monotone" dataKey="avgEfficiency" stroke="hsl(217, 91%, 60%)" strokeWidth={3} dot={{ r: 4, fill: 'hsl(217, 91%, 60%)' }} name="Eff %">
                                <LabelList dataKey="avgEfficiency" position="top" style={{ fontSize: '10px', fill: 'hsl(var(--muted-foreground))' }} />
                            </Line>
                        </ComposedChart>
                    </ResponsiveContainer>
                </div>
            </GlassCard>
        </div>
    );

    const tableView = (
        <Tabs value={activeTab} onValueChange={setActiveTab}>
            <TabsList className="grid grid-cols-2 mb-4 print:hidden">
                <TabsTrigger value="weft-count-wise">Weft Count Wise</TabsTrigger>
                <TabsTrigger value="weft-loom-number">Weft Loom Number</TabsTrigger>
            </TabsList>

            <TabsContent value="weft-count-wise">
                {weftData && (
                    <>
                        <p className="text-sm text-muted-foreground mb-4 print:hidden">Total Looms: {weftData.totalLooms}</p>
                        <DataTable 
                            data={activeTab === 'weft-count-wise' ? filteredData : weftData.data} 
                            columns={currentCols} 
                            keyField="id" 
                            message={weftData.message}
                        />
                    </>
                )}
            </TabsContent>

            <TabsContent value="weft-loom-number">
                {warpData && (
                    <>
                        <p className="text-sm text-muted-foreground mb-4 print:hidden">Total Looms: {warpData.totalLooms}</p>
                        <DataTable 
                            data={activeTab === 'weft-loom-number' ? filteredData : warpData.data} 
                            columns={currentCols} 
                            keyField="id" 
                            message={warpData.message}
                        />
                    </>
                )}
            </TabsContent>
        </Tabs>
    );

    return (
        <ReportContainer
            title="Count & Loom Reports"
            description={`Warp and weft count wise production details • ${activeTab === 'weft-count-wise' ? 'Weft Count Wise' : 'Weft Loom Number'}`}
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
                    showDate={true}
                    date={date}
                    onDateChange={setDate}
                    dateRange={dateRange}
                    onDateRangeChange={setDateRange}
                    filterMode={filterMode}
                    onFilterModeChange={setFilterMode}
                    showShift={true}
                    shift={shift}
                    onShiftChange={setShift}
                    showMultiGroup={true}
                    groupIds={selectedGroupIds}
                    onGroupIdsChange={setSelectedGroupIds}
                    availableGroups={loomGroups}
                    showShed={true}
                    sheds={selectedSheds}
                    onShedsChange={setSelectedSheds}
                    availableSheds={availableSheds}
                    showSearch={true}
                    searchTerm={searchTerm}
                    onSearchChange={setSearchTerm}
                    searchPlaceholder="Search loom/sort/count..."
                    onRefresh={fetchData}
                    loading={loading}
                    className="print:hidden"
                />
            </div>
        </ReportContainer>
    );
}
