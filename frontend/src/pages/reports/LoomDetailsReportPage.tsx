import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { DataTable } from '@/components/reports/DataTable';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';

export default function LoomDetailsReportPage() {
    const [data, setData] = useState<CountLoomData | null>(null);
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);

    useEffect(() => { fetchData(); }, []);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const result = await getCountLoomReport('loom-program');
            setData(result);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading loom details...</span>
        </div>
    );

    if (error) return (
        <GlassCard className="p-8 text-center">
            <p className="text-destructive mb-4">{error}</p>
            <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
        </GlassCard>
    );

    const cols = [
        { key: 'loomNo' as const, header: 'Loom No', align: 'right' as const },
        { key: 'sortNo' as const, header: 'Sort No' },
        { key: 'groupKey' as const, header: 'Shed' },
        { key: 'description' as const, header: 'Type / Status' },
        { key: 'value1' as const, header: 'RPM', align: 'right' as const, render: (v: unknown) => Number(v).toFixed(1) },
        { key: 'value2' as const, header: 'Efficiency %', align: 'right' as const, render: (v: unknown) => `${Number(v).toFixed(1)}%` },
        { key: 'extra' as const, header: 'Beam No' },
    ];

    return (
        <div className="space-y-6">
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="text-3xl font-bold gradient-text">Loom Details</h1>
                <p className="text-muted-foreground">Comprehensive loom program and details</p>
            </motion.div>

            <GlassCard className="p-6">
                {data && (
                    <>
                        <p className="text-sm text-muted-foreground mb-4">Total Looms: {data.totalLooms}</p>
                        <DataTable data={data.data} columns={cols} keyField="id" />
                    </>
                )}
            </GlassCard>
        </div>
    );
}
