import { useState, useEffect } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend, LabelList } from 'recharts';
import { GlassCard } from '@/components/ui/glass-card';
import { ShiftCard } from '@/components/dashboard/ShiftCard';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { motion } from 'framer-motion';
import { api } from '@/lib/api';
import { Loader2, RefreshCw, Printer } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { handlePrintReport } from '@/utils/printUtils';

interface ShiftPerformance {
  shift: string;
  todayProduction: number;
  todayEfficiency: number;
  mtdProduction: number;
  mtdEfficiency: number;
  trend: 'up' | 'down' | 'stable';
}

export default function ShiftEfficiencyReport() {
  const [shiftData, setShiftData] = useState<ShiftPerformance[]>([]);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);

  useEffect(() => {
    fetchData();
  }, []);

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      // Use dashboard endpoint which contains ShiftPerformance
      const res = await api.get('/api/Reports/dashboard');
      if (!res.ok) throw new Error('Failed to fetch shift data');
      const data = await res.json();
      if (data && data.shiftPerformance) {
        setShiftData(data.shiftPerformance);
      } else {
        setShiftData([]);
      }
    } catch (err) {
      console.error(err);
      setError(err instanceof Error ? err.message : 'Error loading data');
    } finally {
      setLoading(false);
    }
  };

  if (loading && !shiftData.length) {
    return (
      <div className="flex items-center justify-center min-h-[400px]">
        <Loader2 className="h-8 w-8 animate-spin text-primary" />
        <span className="ml-3 text-muted-foreground">Loading shift efficiency...</span>
      </div>
    );
  }

  const chartData = shiftData.map((s) => ({
    name: `Shift ${s.shift}`,
    'Today Production': s.todayProduction,
    'MTD Production': Math.round(s.mtdProduction / 30), // Visualize daily avg of MTD for scale comparison? Or just full MTD? Reference was /30
    'Today Efficiency': s.todayEfficiency,
    'MTD Efficiency': s.mtdEfficiency,
  }));

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex justify-between items-start"
      >
        <div>
          <h1 className="text-3xl font-bold gradient-text">Shift Efficiency Report</h1>
          <p className="text-muted-foreground">Production efficiency comparison across shifts</p>
        </div>
        <div className="flex gap-2">
          <Button variant="outline" size="sm" onClick={() => handlePrintReport({
            title: 'Shift Efficiency Report',
            dateLabel: new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
          })}>
            <Printer className="h-4 w-4 mr-2" /> Print
          </Button>
          <Button variant="outline" size="sm" onClick={fetchData}>
            <RefreshCw className="h-4 w-4 mr-2" /> Refresh
          </Button>
        </div>
      </motion.div>

      {error ? (
        <div className="text-destructive p-4 text-center bg-destructive/10 rounded-md">
          {error}
        </div>
      ) : (
        <>
          {/* Shift Cards */}
          <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
            {shiftData.map((shift, idx) => (
              <ShiftCard
                key={shift.shift}
                data={shift}
                delay={idx * 0.1}
              />
            ))}
          </div>

          {/* Production Comparison Chart */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.3 }}>
            <GlassCard className="p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Shift Production Comparison</h3>
              <div className="h-[350px]">
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 0 }}>
                    <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
                    <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Shift', position: 'insideBottom', offset: -10 }} />
                    <YAxis stroke="hsl(var(--muted-foreground))" fontSize={12} label={{ value: 'Production', angle: -90, position: 'insideLeft' }} />
                    <Tooltip contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: '12px' }} />
                    <Legend />
                    <Bar dataKey="Today Production" fill="hsl(201, 68%, 51%)" radius={[4, 4, 0, 0]}>
                      <LabelList dataKey="Today Production" position="top" />
                    </Bar>
                    <Bar dataKey="MTD Production" fill="hsl(36, 100%, 50%)" radius={[4, 4, 0, 0]} name="MTD Prod (Avg)">
                      <LabelList dataKey="MTD Production" position="top" />
                    </Bar>
                  </BarChart>
                </ResponsiveContainer>
              </div>
            </GlassCard>
          </motion.div>

          {/* Detailed Metrics Table */}
          <motion.div initial={{ opacity: 0, y: 20 }} animate={{ opacity: 1, y: 0 }} transition={{ delay: 0.5 }}>
            <GlassCard className="p-6">
              <h3 className="text-lg font-semibold text-foreground mb-4">Detailed Shift Metrics</h3>
              <div className="overflow-x-auto">
                <table className="w-full">
                  <thead>
                    <tr className="border-b border-border">
                      <th className="text-left p-3 text-sm font-medium text-muted-foreground">Shift</th>
                      <th className="text-right p-3 text-sm font-medium text-muted-foreground">Today Prod (m)</th>
                      <th className="text-right p-3 text-sm font-medium text-muted-foreground">Today Eff %</th>
                      <th className="text-right p-3 text-sm font-medium text-muted-foreground">MTD Prod (m)</th>
                      <th className="text-right p-3 text-sm font-medium text-muted-foreground">MTD Eff %</th>
                      <th className="text-center p-3 text-sm font-medium text-muted-foreground">Trend</th>
                    </tr>
                  </thead>
                  <tbody>
                    {shiftData.map((s) => (
                      <tr key={s.shift} className="border-b border-border/50 hover:bg-accent/30 transition-colors">
                        <td className="p-3 font-semibold">Shift {s.shift}</td>
                        <td className="p-3 text-right">{s.todayProduction.toLocaleString()}</td>
                        <td className="p-3 text-right">{formatEfficiency(s.todayEfficiency)}</td>
                        <td className="p-3 text-right">{s.mtdProduction.toLocaleString()}</td>
                        <td className="p-3 text-right">{formatEfficiency(s.mtdEfficiency)}</td>
                        <td className="p-3 text-center">
                          <span className={`text-sm font-semibold ${s.trend === 'up' ? 'text-green-400' : s.trend === 'down' ? 'text-red-400' : 'text-muted-foreground'}`}>
                            {s.trend === 'up' ? '↗ Up' : s.trend === 'down' ? '↘ Down' : '→ Stable'}
                          </span>
                        </td>
                      </tr>
                    ))}
                  </tbody>
                </table>
              </div>
            </GlassCard>
          </motion.div>
        </>
      )}
    </div>
  );
}
