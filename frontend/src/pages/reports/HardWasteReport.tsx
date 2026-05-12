import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth, parseISO } from 'date-fns';
import { Trash2, TrendingUp, PieChart as PieChartIcon, Upload, Loader2, Info, CheckCircle2, Edit, X, Save } from 'lucide-react';
import { toast } from 'sonner';
import { api } from '@/lib/api';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { GlassCard } from '@/components/ui/glass-card';
import { StatCard } from '@/components/ui/stat-card';
import { DateRange } from 'react-day-picker';
import { 
    BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, 
    ResponsiveContainer, Legend, PieChart, Pie, Cell, 
    LabelList 
} from 'recharts';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

const COLORS = ['#8b5cf6', '#10b981', '#f59e0b', '#3b82f6', '#ef4444', '#ec4899'];
const PREDEFINED_ORDER = [
    'W-1', 'W-2', 'W-3', 'W-10', 'W-4', 'W-5', 'W-6', 'W-11', 'W-7', 'W-8', 'W-9', 'JAC', 'W-21', 'W-22', 'W-25',
    'L-1', 'L-2', 'L-3', 'L-4', 'D-1', 'D-2', 'D-3'
];

interface HardWasteReportData {
    dailyData: any[];
    categorySummaries: any[];
    unitSummaries: any[];
    grandTotal: number;
    mtdTotal: number;
    avgDaily: number;
    message?: string;
}

export default function HardWasteReport() {
    const [data, setData] = useState<HardWasteReportData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [isEditOpen, setIsEditOpen] = useState(false);
    const [editingRow, setEditingRow] = useState<any>(null);

    // Filters
    const [filterMode, setFilterMode] = useState<FilterMode>('month');
    const [date, setDate] = useState<Date>(subDays(new Date(), 1));
    const [dateRange, setDateRange] = useState<DateRange | undefined>({
        from: startOfMonth(subDays(new Date(), 1)),
        to: endOfMonth(subDays(new Date(), 1))
    });

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const params = new URLSearchParams();
            if (filterMode === 'current') {
                params.append('startDate', format(date, 'yyyy-MM-dd'));
                params.append('endDate', format(date, 'yyyy-MM-dd'));
            } else if (filterMode === 'month') {
                params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
                params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
            } else if (filterMode === 'custom' && dateRange?.from) {
                params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
                if (dateRange.to) params.append('endDate', format(dateRange.to, 'yyyy-MM-dd'));
            }

            const res = await api.get(`/api/HardWaste?${params.toString()}`);
            if (!res.ok) throw new Error('Failed to fetch hard waste data');
            const d = await res.json();
            
            // Normalize property names for consistency (backend may return PascalCase or camelCase)
            if (d.dailyData) {
                d.dailyData = d.dailyData.map((row: any) => ({
                    ...row,
                    date: row.date || row.Date,
                    unitWeights: row.unitWeights || row.UnitWeights || {},
                    grandTotal: row.grandTotal ?? row.GrandTotal ?? 0,
                    loomTotal: row.loomTotal ?? row.LoomTotal ?? 0,
                    leasingTotal: row.leasingTotal ?? row.LeasingTotal ?? 0,
                    drawingTotal: row.drawingTotal ?? row.DrawingTotal ?? 0,
                    ldTotal: row.ldTotal ?? row.LDTotal ?? 0,
                    plasticWaste: row.plasticWaste ?? row.PlasticWaste ?? 0
                }));
            }
            setData(d);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    useEffect(() => { fetchData(); }, [date, filterMode, dateRange]);

    const handleImport = async (importedRows: any[]) => {
        if (!importedRows || importedRows.length === 0) return;

        try {
            const payload: any[] = [];
            
            const unitMappings: Record<string, string> = {
                'W-1': 'Loom', 'W-2': 'Loom', 'W-3': 'Loom', 'W-10': 'Loom', 'W-4': 'Loom', 'W-5': 'Loom', 
                'W-6': 'Loom', 'W-11': 'Loom', 'W-7': 'Loom', 'W-8': 'Loom', 'W-9': 'Loom', 'JAC': 'Loom', 
                'W-21': 'Loom', 'W-22': 'Loom', 'W-25': 'Loom',
                'L-1': 'Leasing', 'L-2': 'Leasing', 'L-3': 'Leasing', 'L-4': 'Leasing',
                'D-1': 'Drawing', 'D-2': 'Drawing', 'D-3': 'Drawing',
                'PLASTIC WASTE': 'Plastic'
            };

            importedRows.forEach((row) => {
                const rowDateRaw = row.DATE || row.Date;
                if (!rowDateRaw) return;

                let rowDate: string;
                if (rowDateRaw instanceof Date) {
                    const yyyy = rowDateRaw.getUTCFullYear();
                    const mm = String(rowDateRaw.getUTCMonth() + 1).padStart(2, '0');
                    const dd = String(rowDateRaw.getUTCDate()).padStart(2, '0');
                    rowDate = `${yyyy}-${mm}-${dd}`;
                } else {
                    rowDate = String(rowDateRaw);
                }

                Object.entries(row).forEach(([header, weightRaw]) => {
                    if (header === 'DATE' || header === 'Date') return;
                    
                    const weight = parseFloat(String(weightRaw));
                    if (!isNaN(weight) && weight > 0) {
                        if (unitMappings[header]) {
                            payload.push({
                                date: rowDate,
                                category: unitMappings[header],
                                unitName: header,
                                weight: weight
                            });
                        }
                    }
                });
            });

            const res = await api.post('/api/HardWaste/bulk', payload);
            if (!res.ok) throw new Error('Failed to upload data');
            
            toast.success('Data imported successfully');
            fetchData();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to import data');
        }
    };

    const handleDelete = async (dateStr: string) => {
        if (!confirm(`Are you sure you want to delete all records for ${dateStr}?`)) return;
        
        try {
            const res = await api.delete(`/api/HardWaste/sheet?date=${dateStr}`);
            if (!res.ok) throw new Error('Failed to delete records');
            toast.success('Records deleted successfully');
            fetchData();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to delete records');
        }
    };

    const handleEdit = (row: any) => {
        setEditingRow(row);
        setIsEditOpen(true);
    };

    const handleSaveEdit = async (payload: any[]) => {
        try {
            const res = await api.post('/api/HardWaste/bulk', payload);
            if (!res.ok) throw new Error('Failed to update records');
            toast.success('Records updated successfully');
            setIsEditOpen(false);
            fetchData();
        } catch (err) {
            toast.error(err instanceof Error ? err.message : 'Failed to update records');
        }
    };

    const dynamicColumns = useMemo(() => {
        const cols: any[] = [{ 
            key: 'date', 
            header: 'Date', 
            width: '120px', 
            render: (v: string) => v ? format(parseISO(v), 'dd-MMM-yy') : '-' 
        }];
        
        PREDEFINED_ORDER.forEach(u => {
            cols.push({ 
                key: `unitWeights.${u}`, 
                header: u,
                align: 'right',
                render: (v: any) => (typeof v === 'number' ? v : 0).toFixed(1)
            });
        });

        cols.push({ key: 'loomTotal', header: 'LOOM', align: 'right', className: 'font-bold bg-primary/5', render: (v: any) => (v || 0).toFixed(1) });
        cols.push({ key: 'leasingTotal', header: 'LEASING', align: 'right', className: 'font-medium', render: (v: any) => (v || 0).toFixed(1) });
        cols.push({ key: 'drawingTotal', header: 'DRAWING', align: 'right', className: 'font-medium', render: (v: any) => (v || 0).toFixed(1) });
        cols.push({ key: 'ldTotal', header: 'L & D', align: 'right', className: 'font-bold bg-primary/5', render: (v: any) => (v || 0).toFixed(1) });
        cols.push({ key: 'grandTotal', header: 'TOTAL', align: 'right', className: 'font-bold text-primary', render: (v: any) => (v || 0).toFixed(1) });
        cols.push({ key: 'plasticWaste', header: 'PLASTIC WASTE', align: 'right', className: 'font-medium text-blue-600', render: (v: any) => (v || 0).toFixed(1) });

        cols.push({
            key: 'actions',
            header: 'Actions',
            className: 'no-print text-center',
            render: (_: any, row: any) => (
                <div className="flex items-center justify-center gap-2">
                    <button onClick={() => handleEdit(row)} className="p-1 text-primary hover:bg-primary/10 rounded transition-colors" title="Edit">
                        <Edit className="h-4 w-4" />
                    </button>
                    <button onClick={() => handleDelete(row.date)} className="p-1 text-destructive hover:bg-destructive/10 rounded transition-colors" title="Delete">
                        <Trash2 className="h-4 w-4" />
                    </button>
                </div>
            )
        });

        return cols;
    }, [data]);

    const renderFooter = () => {
        if (!data?.dailyData.length) return null;

        const sum = (key: string) => data.dailyData.reduce((acc, row) => acc + (row[key] || 0), 0);
        const sumUnit = (unit: string) => data.dailyData.reduce((acc, row) => acc + (row.unitWeights?.[unit] || 0), 0);

        return (
            <tr>
                <td className="px-4 py-3 text-sm font-bold bg-muted/30">TOTAL</td>
                {PREDEFINED_ORDER.map(u => (
                    <td key={u} className="px-4 py-3 text-sm text-right font-bold bg-muted/30">{sumUnit(u).toFixed(1)}</td>
                ))}
                <td className="px-4 py-3 text-sm text-right font-bold bg-primary/10">{sum('loomTotal').toFixed(1)}</td>
                <td className="px-4 py-3 text-sm text-right font-bold bg-muted/30">{sum('leasingTotal').toFixed(1)}</td>
                <td className="px-4 py-3 text-sm text-right font-bold bg-muted/30">{sum('drawingTotal').toFixed(1)}</td>
                <td className="px-4 py-3 text-sm text-right font-bold bg-primary/10">{sum('ldTotal').toFixed(1)}</td>
                <td className="px-4 py-3 text-sm text-right font-bold bg-primary/20 text-primary">{sum('grandTotal').toFixed(1)}</td>
                <td className="px-4 py-3 text-sm text-right font-bold bg-blue-50 text-blue-600">{sum('plasticWaste').toFixed(1)}</td>
                <td className="no-print bg-muted/30"></td>
            </tr>
        );
    };

    const handleExport = () => {
        if (!data?.dailyData.length) return;

        // Prepare data for export including a TOTAL row at the bottom
        const exportData = [...data.dailyData];
        
        // Calculate Totals
        const totalRow: any = {
            date: 'TOTAL',
            unitWeights: {}
        };

        PREDEFINED_ORDER.forEach(u => {
            totalRow.unitWeights[u] = data.dailyData.reduce((acc, row) => acc + (row.unitWeights?.[u] || 0), 0);
        });

        totalRow.loomTotal = data.dailyData.reduce((acc, row) => acc + (row.loomTotal || 0), 0);
        totalRow.leasingTotal = data.dailyData.reduce((acc, row) => acc + (row.leasingTotal || 0), 0);
        totalRow.drawingTotal = data.dailyData.reduce((acc, row) => acc + (row.drawingTotal || 0), 0);
        totalRow.ldTotal = data.dailyData.reduce((acc, row) => acc + (row.ldTotal || 0), 0);
        totalRow.grandTotal = data.dailyData.reduce((acc, row) => acc + (row.grandTotal || 0), 0);
        totalRow.plasticWaste = data.dailyData.reduce((acc, row) => acc + (row.plasticWaste || 0), 0);

        exportData.push(totalRow);

        exportToExcel({
            data: exportData,
            columns: dynamicColumns.filter(c => c.key !== 'actions'),
            filename: `Hard_Waste_Report_${format(new Date(), 'yyyyMMdd')}`
        });
    };

    return (
        <div className="space-y-6">
            <style>{`
                @media print {
                    .no-print, .print-hide-force, [data-print-hide], .StatCard { 
                        display: none !important; 
                        height: 0 !important; 
                        margin: 0 !important; 
                        padding: 0 !important;
                        visibility: hidden !important;
                        opacity: 0 !important;
                    }
                }
            `}</style>

            {/* Stat Cards - Moved OUTSIDE ReportContainer for absolute print hiding */}
            <div className="no-print print-hide-force grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4" data-print-hide>
                <StatCard title="Total Waste (Period)" value={`${(data?.grandTotal ?? 0).toFixed(1)} kg`} icon={Trash2} color="text-primary" />
                <StatCard title="MTD Total Waste" value={`${(data?.mtdTotal ?? 0).toFixed(1)} kg`} icon={TrendingUp} color="text-purple-500" />
                <StatCard title="Avg Daily Waste" value={`${(data?.avgDaily ?? 0).toFixed(1)} kg/day`} icon={PieChartIcon} color="text-green-500" />
                <StatCard title="Plastic Waste" value={`${(data?.categorySummaries?.find(c => c.category === 'Plastic')?.totalWeight ?? 0).toFixed(1)} kg`} icon={Info} color="text-blue-500" />
            </div>

            <div className="no-print print-hide-force grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4" data-print-hide>
                <StatCard title="Loom Waste" value={`${(data?.categorySummaries?.find(c => c.category === 'Loom')?.totalWeight ?? 0).toFixed(1)} kg`} icon={TrendingUp} color="text-purple-500" />
                <StatCard title="Leasing & Drawing" value={`${((data?.categorySummaries?.find(c => c.category === 'Leasing')?.totalWeight ?? 0) + (data?.categorySummaries?.find(c => c.category === 'Drawing')?.totalWeight ?? 0)).toFixed(1)} kg`} icon={PieChartIcon} color="text-green-500" />
                <StatCard title="Total Production Waste" value={`${(data?.grandTotal ?? 0).toFixed(1)} kg`} icon={CheckCircle2} color="text-primary" />
            </div>

            <ReportContainer
            title="Hard Waste Analysis"
            description="Waste production tracking across departments"
            onPrint={() => handlePrintReport({ 
                title: 'Hard Waste Analysis Report', 
                dateLabel: filterMode === 'current' ? format(date, 'dd-MMM-yy') : 
                           filterMode === 'month' ? format(date, 'MMMM yyyy') :
                           `${format(dateRange?.from || new Date(), 'dd-MMM-yy')} - ${format(dateRange?.to || new Date(), 'dd-MMM-yy')}`
            })}
            onExport={handleExport}
            actions={
                <div className="flex flex-col gap-1 items-end no-print">
                    <p className="text-sm font-medium text-primary">Pee Vee Textiles Ltd. JAMB</p>
                    <p className="text-xs text-muted-foreground">Weaving Division</p>
                </div>
            }
            chartView={
                <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                    <GlassCard title="Waste by Category" subtitle="Category distribution for period">
                        <div className="h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <PieChart>
                                    <Pie
                                        data={data?.categorySummaries?.filter(c => c.category !== 'Plastic') || []}
                                        cx="50%"
                                        cy="50%"
                                        innerRadius={60}
                                        outerRadius={80}
                                        paddingAngle={5}
                                        dataKey="totalWeight"
                                        nameKey="category"
                                        label={({ name, percent }) => `${name} ${(percent * 100).toFixed(0)}%`}
                                    >
                                        {(data?.categorySummaries || []).map((_, index) => (
                                            <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                                        ))}
                                    </Pie>
                                    <Tooltip />
                                    <Legend />
                                </PieChart>
                            </ResponsiveContainer>
                        </div>
                    </GlassCard>

                    <GlassCard title="Daily Trend" subtitle="Total waste produced per day">
                        <div className="h-[300px]">
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart data={data?.dailyData || []}>
                                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--muted-foreground))" opacity={0.1} />
                                    <XAxis dataKey="date" fontSize={10} axisLine={false} tickLine={false} />
                                    <YAxis fontSize={10} axisLine={false} tickLine={false} />
                                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', borderRadius: '12px' }} />
                                    <Bar dataKey="grandTotal" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Total Waste (kg)">
                                        <LabelList dataKey="grandTotal" position="top" fontSize={9} />
                                    </Bar>
                                </BarChart>
                            </ResponsiveContainer>
                        </div>
                    </GlassCard>
                </div>
            }
            tableView={
                <div className="space-y-6">
                    <div className="flex justify-end no-print">
                        <button 
                            onClick={() => setIsImportOpen(true)}
                            className="flex items-center gap-2 px-4 py-2 bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity"
                        >
                            <Upload className="h-4 w-4" /> Import Excel
                        </button>
                    </div>
                    {data?.dailyData?.length ? (
                        <div id="hard-waste-report">
                            <DataTable 
                                data={data.dailyData} 
                                columns={dynamicColumns} 
                                keyField="date"
                                className="text-xs"
                                renderFooter={renderFooter}
                            />
                        </div>
                    ) : (
                        <div className="text-center py-20 bg-muted/20 rounded-xl border border-dashed">
                            <p className="text-muted-foreground">{data?.message || 'No data found for the selected range.'}</p>
                        </div>
                    )}
                </div>
            }
        >

            <div className="mb-6 no-print">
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

            <ExcelImportModal
                isOpen={isImportOpen}
                onClose={() => setIsImportOpen(false)}
                onUpload={handleImport}
                title="Import Hard Waste Data"
                sampleFileLink="/templates/Hard_Waste_Template.csv"
                expectedColumns={['DATE', 'W-1', 'W-2', 'W-3', 'W-10', 'W-4', 'W-5', 'W-6', 'W-11', 'W-7', 'W-8', 'W-9', 'JAC', 'W-21', 'W-22', 'W-25', 'L-1', 'L-2', 'L-3', 'L-4', 'D-1', 'D-2', 'D-3', 'PLASTIC WASTE']}
                validationRules={[
                    "Column 'DATE' is mandatory.",
                    "Numeric values are expected for all unit columns.",
                    "Plastic waste is tracked separately from production waste."
                ]}
            />

            <EditWasteModal
                isOpen={isEditOpen}
                onClose={() => setIsEditOpen(false)}
                row={editingRow}
                onSave={handleSaveEdit}
            />
        </ReportContainer>
        </div>
    );
}

interface EditWasteModalProps {
    isOpen: boolean;
    onClose: () => void;
    row: any;
    onSave: (payload: any[]) => void;
}

function EditWasteModal({ isOpen, onClose, row, onSave }: EditWasteModalProps) {
    const [weights, setWeights] = useState<Record<string, string>>({});

    useEffect(() => {
        if (row) {
            const initial: Record<string, string> = {};
            const units = [
                'W-1', 'W-2', 'W-3', 'W-10', 'W-4', 'W-5', 'W-6', 'W-11', 'W-7', 'W-8', 'W-9', 'JAC', 'W-21', 'W-22', 'W-25',
                'L-1', 'L-2', 'L-3', 'L-4', 'D-1', 'D-2', 'D-3', 'PLASTIC WASTE'
            ];
            const weightsSource = row.unitWeights || row.UnitWeights || {};
            units.forEach(u => {
                const val = weightsSource[u] || (u === 'PLASTIC WASTE' ? (row.plasticWaste ?? row.PlasticWaste) : 0);
                initial[u] = (val || 0).toString();
            });
            setWeights(initial);
        }
    }, [row, isOpen]);

    if (!isOpen || !row) return null;

    const handleSubmit = (e: React.FormEvent) => {
        e.preventDefault();
        const payload: any[] = [];
        const unitMappings: Record<string, string> = {
            'W-1': 'Loom', 'W-2': 'Loom', 'W-3': 'Loom', 'W-10': 'Loom', 'W-4': 'Loom', 'W-5': 'Loom', 'W-6': 'Loom', 'W-11': 'Loom',
            'W-7': 'Loom', 'W-8': 'Loom', 'W-9': 'Loom', 'JAC': 'Loom', 'W-21': 'Loom', 'W-22': 'Loom', 'W-25': 'Loom',
            'L-1': 'Leasing', 'L-2': 'Leasing', 'L-3': 'Leasing', 'L-4': 'Leasing',
            'D-1': 'Drawing', 'D-2': 'Drawing', 'D-3': 'Drawing',
            'PLASTIC WASTE': 'Plastic'
        };

        Object.entries(weights).forEach(([unit, weight]) => {
            const w = parseFloat(weight);
            if (!isNaN(w) && w > 0) {
                payload.push({
                    date: row.date,
                    category: unitMappings[unit] || 'Loom',
                    unitName: unit,
                    weight: w
                });
            }
        });

        onSave(payload);
    };

    return (
        <div className="fixed inset-0 z-[100] flex items-center justify-center bg-background/80 backdrop-blur-sm p-4 no-print">
            <GlassCard className="w-full max-w-4xl max-h-[90vh] flex flex-col" title={`Edit Waste: ${row.date}`}>
                <form onSubmit={handleSubmit} className="flex flex-col h-full overflow-hidden">
                    <div className="flex-1 overflow-y-auto p-6 grid grid-cols-2 sm:grid-cols-3 md:grid-cols-4 lg:grid-cols-5 gap-4">
                        {Object.entries(weights).map(([unit, weight]) => (
                            <div key={unit} className="space-y-1">
                                <label className="text-[10px] font-bold uppercase text-muted-foreground">{unit}</label>
                                <input
                                    type="number"
                                    step="0.1"
                                    value={weight}
                                    onChange={(e) => setWeights(prev => ({ ...prev, [unit]: e.target.value }))}
                                    className="w-full px-2 py-1 text-sm bg-background border rounded focus:ring-1 focus:ring-primary outline-none"
                                />
                            </div>
                        ))}
                    </div>
                    <div className="p-4 border-t flex justify-end gap-3 bg-muted/10">
                        <button type="button" onClick={onClose} className="px-4 py-2 text-sm font-medium hover:bg-muted rounded-lg transition-colors flex items-center gap-2">
                            <X className="h-4 w-4" /> Cancel
                        </button>
                        <button type="submit" className="px-6 py-2 text-sm font-medium bg-primary text-primary-foreground rounded-lg hover:opacity-90 transition-opacity flex items-center gap-2">
                            <Save className="h-4 w-4" /> Save Changes
                        </button>
                    </div>
                </form>
            </GlassCard>
        </div>
    );
}
