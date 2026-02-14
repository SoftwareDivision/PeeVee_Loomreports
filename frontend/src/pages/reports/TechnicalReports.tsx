import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Loader2 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { DataTable } from '@/components/reports/DataTable';
import { getCountLoomReport, type CountLoomData } from '@/services/countLoomService';

const TABS = [
    { key: 'sort-summary', label: 'Sort Summary' },
    { key: 'weave-wise', label: 'Weave Wise' },
    { key: 'frame-wise', label: 'Frame Wise' },
    { key: 'ags-details', label: 'AGS Details' },
    { key: 'name-selvedge', label: 'Name Selvedge' },
];

export default function TechnicalReports() {
    const [data, setData] = useState<Record<string, CountLoomData>>({});
    const [loading, setLoading] = useState(true);
    const [error, setError] = useState<string | null>(null);
    const [activeTab, setActiveTab] = useState('sort-summary');

    useEffect(() => { fetchData(); }, []);

    const fetchData = async () => {
        setLoading(true);
        setError(null);
        try {
            const results = await Promise.all(
                TABS.map(async (tab) => {
                    const result = await getCountLoomReport(tab.key);
                    return { key: tab.key, result };
                })
            );
            const mapped: Record<string, CountLoomData> = {};
            results.forEach(r => { mapped[r.key] = r.result; });
            setData(mapped);
        } catch (err) {
            setError(err instanceof Error ? err.message : 'Error loading data');
        } finally {
            setLoading(false);
        }
    };

    if (loading) return (
        <div className="flex items-center justify-center py-20">
            <Loader2 className="h-8 w-8 animate-spin text-primary" />
            <span className="ml-3 text-muted-foreground">Loading technical reports...</span>
        </div>
    );

    if (error) return (
        <GlassCard className="p-8 text-center">
            <p className="text-destructive mb-4">{error}</p>
            <button onClick={fetchData} className="px-4 py-2 bg-primary text-primary-foreground rounded-md">Retry</button>
        </GlassCard>
    );

    const getCols = (tabKey: string) => {
        const base = [
            { key: 'groupKey' as const, header: tabKey === 'sort-summary' ? 'Sort No' : 'Category' },
            { key: 'description' as const, header: 'Description' },
        ];
        const current = data[tabKey];
        if (current && current.data.length > 0) {
            const row = current.data[0];
            if (row.value1Label) base.push({ key: 'value1' as const, header: row.value1Label });
            if (row.value2Label) base.push({ key: 'value2' as const, header: row.value2Label });
        }
        return base;
    };

    return (
        <div className="space-y-6">
            <motion.div initial={{ opacity: 0, y: -10 }} animate={{ opacity: 1, y: 0 }}>
                <h1 className="text-3xl font-bold gradient-text">Technical Reports</h1>
                <p className="text-muted-foreground">Sort, weave, frame, AGS and selvedge analysis</p>
            </motion.div>

            <GlassCard className="p-6">
                <Tabs value={activeTab} onValueChange={setActiveTab}>
                    <TabsList className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-5 mb-4">
                        {TABS.map(tab => (
                            <TabsTrigger key={tab.key} value={tab.key}>{tab.label}</TabsTrigger>
                        ))}
                    </TabsList>

                    {TABS.map(tab => (
                        <TabsContent key={tab.key} value={tab.key}>
                            {data[tab.key] ? (
                                <>
                                    <p className="text-sm text-muted-foreground mb-4">Total Looms: {data[tab.key].totalLooms}</p>
                                    <DataTable data={data[tab.key].data} columns={getCols(tab.key)} keyField="id" />
                                </>
                            ) : (
                                <p className="text-muted-foreground">No data available</p>
                            )}
                        </TabsContent>
                    ))}
                </Tabs>
            </GlassCard>
        </div>
    );
}
