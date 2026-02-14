import { useState, useEffect } from 'react';
import { format, subDays } from 'date-fns';
import { Calendar, RefreshCw, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { GlassCard } from '@/components/ui/glass-card';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';

// --- Types ---
interface ShiftMetrics {
  production: number;
  efficiency: number;
  lossEfficiency: number;
  totalEfficiency: number;
}

interface GroupProductionDto {
  groupId: number;
  groupName: string;
  loomRanges: string;
  shiftA: ShiftMetrics;
  shiftB: ShiftMetrics;
  shiftC: ShiftMetrics;
  totalMeters: number;
  averageEfficiency: number;
  avgEPI: number;
  avgPick: number;
  avgRPM: number;
}

interface MajorDetention {
  type: string;
  today: number;
  upToDate: number;
}

export default function GroupWiseReport() {
  const [data, setData] = useState<GroupProductionDto[]>([]);
  const [detentions, setDetentions] = useState<MajorDetention[]>([]);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));

  useEffect(() => {
    fetchData();
  }, [date]);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch Group (Group-wise) Data
      const res = await api.get(`/api/Reports/group-wise?date=${format(date, 'yyyy-MM-dd')}`);
      if (res.ok) {
        const json = await res.json();
        setData(json.groups || []);
      }

      // Fetch Dashboard Data for Side Panel (Detentions, etc.)
      const resDash = await api.get('/api/Reports/dashboard');
      if (resDash.ok) {
        const jsonDash = await resDash.json();
        setDetentions(jsonDash.majorDetentions || []);
      }
    } catch (error) {
      console.error("Failed to fetch report data", error);
      toast.error("Failed to load report data");
    } finally {
      setLoading(false);
    }
  };

  const handleExport = () => {
    if (!data.length) return;
    exportToExcel({
      data: data as unknown as Record<string, unknown>[],
      columns: [
        { key: 'groupName', header: 'Group' },
        { key: 'loomRanges', header: 'Range' },
        { key: 'totalMeters', header: 'Total Meters' },
        { key: 'averageEfficiency', header: 'Avg Efficiency' },
        { key: 'avgEPI', header: 'Avg EPI' },
        { key: 'avgPick', header: 'Avg Pick' },
        { key: 'avgRPM', header: 'Avg RPM' },
      ],
      filename: `group-wise-report-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const handlePrint = () => handlePrintReport({
    title: 'Group-wise Production',
    dateLabel: format(date, 'MMM d, yyyy'),
  });

  // --- Calculations for Sidebar Summary ---
  const totalShiftA = data.reduce((sum, item) => sum + item.shiftA.production, 0);
  const totalShiftB = data.reduce((sum, item) => sum + item.shiftB.production, 0);
  const totalShiftC = data.reduce((sum, item) => sum + item.shiftC.production, 0);
  const grandTotal = totalShiftA + totalShiftB + totalShiftC;

  const activeGroupsA = data.filter(d => d.shiftA.efficiency > 0);
  const avgEffA = activeGroupsA.length ? activeGroupsA.reduce((sum, d) => sum + d.shiftA.efficiency, 0) / activeGroupsA.length : 0;

  const activeGroupsB = data.filter(d => d.shiftB.efficiency > 0);
  const avgEffB = activeGroupsB.length ? activeGroupsB.reduce((sum, d) => sum + d.shiftB.efficiency, 0) / activeGroupsB.length : 0;

  const activeGroupsC = data.filter(d => d.shiftC.efficiency > 0);
  const avgEffC = activeGroupsC.length ? activeGroupsC.reduce((sum, d) => sum + d.shiftC.efficiency, 0) / activeGroupsC.length : 0;

  const overallAvgEff = (avgEffA + avgEffB + avgEffC) / ((avgEffA ? 1 : 0) + (avgEffB ? 1 : 0) + (avgEffC ? 1 : 0) || 1);

  const activeGroups = data.filter(d => d.totalMeters > 0);
  const plantAvgPick = activeGroups.length ? activeGroups.reduce((sum, d) => sum + d.avgPick, 0) / activeGroups.length : 0;
  const plantAvgEPI = activeGroups.length ? activeGroups.reduce((sum, d) => sum + d.avgEPI, 0) / activeGroups.length : 0;
  const plantAvgRPM = activeGroups.length ? activeGroups.reduce((sum, d) => sum + d.avgRPM, 0) / activeGroups.length : 0;

  // Chart Data Preparation
  const chartData = data.map(g => ({
    name: g.groupName.replace('Group ', 'G'),
    Production: g.totalMeters,
    Efficiency: g.averageEfficiency
  }));

  return (
    <ReportContainer
      title="Group-wise Production"
      description={`Production summary by Group • ${format(date, 'MMM d, yyyy')}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="h-[350px]">
          <ResponsiveContainer width="100%" height="100%">
            <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 5 }}>
              <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
              <XAxis dataKey="name" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis yAxisId="left" stroke="hsl(var(--muted-foreground))" fontSize={12} />
              <YAxis yAxisId="right" orientation="right" stroke="hsl(var(--muted-foreground))" fontSize={12} domain={[0, 100]} />
              <Tooltip
                contentStyle={{ backgroundColor: 'hsl(var(--card))', border: '1px solid hsl(var(--border))', borderRadius: 12 }}
              />
              <Legend />
              <Bar yAxisId="left" dataKey="Production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Production (Mtr)" />
              <Bar yAxisId="right" dataKey="Efficiency" fill="hsl(var(--destructive))" radius={[4, 4, 0, 0]} name="Efficiency (%)" />
            </BarChart>
          </ResponsiveContainer>
        </div>
      }
      tableView={
        <div className="flex flex-col lg:flex-row gap-6">
          {/* Main Grid: Groups */}
          <div className="flex-1 grid grid-cols-1 md:grid-cols-2 gap-4">
            {data.map((group) => {
              const groupTitle = `${group.groupName}:(${group.loomRanges})`;

              return (
                <GlassCard key={group.groupId} className="p-0 overflow-hidden border-2 border-primary/10">
                  {/* Group Header */}
                  <div className="bg-primary/5 px-4 py-2 border-b border-primary/10 flex justify-between items-center">
                    <span className="font-bold text-sm block truncate" title={groupTitle}>{groupTitle}</span>
                    <div className="text-right">
                      <span className="text-[10px] text-muted-foreground uppercase block">Today's</span>
                      <span className="text-[10px] text-muted-foreground uppercase block">UpTo Date</span>
                    </div>
                  </div>

                  <div className="flex text-xs">
                    {/* Left Table (Shifts) */}
                    <div className="flex-1 border-r border-primary/10">
                      <div className="grid grid-cols-4 bg-muted/30 font-semibold text-center border-b border-primary/10 py-1">
                        <div></div>
                        <div>A</div>
                        <div>B</div>
                        <div>C</div>
                      </div>
                      {/* Rows */}
                      <div className="grid grid-cols-4 text-center border-b border-primary/10 py-1 bg-card/50">
                        <div className="font-medium text-muted-foreground pl-1 text-left">Total Mtrs</div>
                        <div>{(group.shiftA.production || 0).toLocaleString()}</div>
                        <div>{(group.shiftB.production || 0).toLocaleString()}</div>
                        <div>{(group.shiftC.production || 0).toLocaleString()}</div>
                      </div>
                      <div className="grid grid-cols-4 text-center border-b border-primary/10 py-1">
                        <div className="font-medium text-muted-foreground pl-1 text-left">Efficiency</div>
                        <div className={group.shiftA.efficiency ? "" : "text-muted-foreground/30"}>{group.shiftA.efficiency || "--"}</div>
                        <div className={group.shiftB.efficiency ? "" : "text-muted-foreground/30"}>{group.shiftB.efficiency || "--"}</div>
                        <div className={group.shiftC.efficiency ? "" : "text-muted-foreground/30"}>{group.shiftC.efficiency || "--"}</div>
                      </div>
                      <div className="grid grid-cols-4 text-center border-b border-primary/10 py-1 bg-card/50">
                        <div className="font-medium text-muted-foreground pl-1 text-left">Loss Eff</div>
                        <div className="text-muted-foreground/50">{group.shiftA.lossEfficiency ? group.shiftA.lossEfficiency : "0.00"}</div>
                        <div className="text-muted-foreground/50">{group.shiftB.lossEfficiency ? group.shiftB.lossEfficiency : "0.00"}</div>
                        <div className="text-muted-foreground/50">{group.shiftC.lossEfficiency ? group.shiftC.lossEfficiency : "0.00"}</div>
                      </div>
                      <div className="grid grid-cols-4 text-center border-b border-primary/10 py-1 font-semibold">
                        <div className="text-muted-foreground pl-1 text-left">Total</div>
                        <div>{group.shiftA.totalEfficiency || "--"}</div>
                        <div>{group.shiftB.totalEfficiency || "--"}</div>
                        <div>{group.shiftC.totalEfficiency || "--"}</div>
                      </div>
                    </div>

                    {/* Right List (Summary) */}
                    <div className="w-1/3 p-2 space-y-2 bg-muted/5">
                      <div className="flex justify-between items-center border-b border-dashed border-muted/20 pb-1">
                        <span className="text-muted-foreground scale-90 origin-left">Total Mtr</span>
                        <span className="font-bold">{group.totalMeters.toLocaleString()}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground scale-90 origin-left">Avg Effi</span>
                        <span className="font-bold text-primary">{group.averageEfficiency.toFixed(2)}%</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground scale-90 origin-left">Avg EPI</span>
                        <span className="">{group.avgEPI.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground scale-90 origin-left">Avg Pick</span>
                        <span className="">{group.avgPick.toFixed(2)}</span>
                      </div>
                      <div className="flex justify-between items-center">
                        <span className="text-muted-foreground scale-90 origin-left">Avg RPM</span>
                        <span className="">{group.avgRPM.toFixed(0)}</span>
                      </div>
                    </div>
                  </div>
                </GlassCard>
              );
            })}
          </div>

          {/* Sidebar Summary */}
          <div className="w-full lg:w-80 space-y-6">
            <GlassCard className="p-4">
              <h3 className="font-semibold mb-3 text-sm uppercase tracking-wider text-muted-foreground">Shift Summary</h3>
              <div className="text-sm">
                <div className="grid grid-cols-3 font-semibold mb-2 border-b pb-1">
                  <span>Shift</span>
                  <span className="text-right">Prod.</span>
                  <span className="text-right">Eff %</span>
                </div>
                <div className="grid grid-cols-3 py-1 border-b border-dashed">
                  <span>A</span>
                  <span className="text-right font-mono">{totalShiftA.toLocaleString()}</span>
                  <span className="text-right font-mono">{avgEffA.toFixed(1)}</span>
                </div>
                <div className="grid grid-cols-3 py-1 border-b border-dashed">
                  <span>B</span>
                  <span className="text-right font-mono">{totalShiftB.toLocaleString()}</span>
                  <span className="text-right font-mono">{avgEffB.toFixed(1)}</span>
                </div>
                <div className="grid grid-cols-3 py-1 border-b border-dashed">
                  <span>C</span>
                  <span className="text-right font-mono">{totalShiftC.toLocaleString()}</span>
                  <span className="text-right font-mono">{avgEffC.toFixed(1)}</span>
                </div>
                <div className="grid grid-cols-3 py-2 font-bold bg-muted/20 mt-1">
                  <span>Total</span>
                  <span className="text-right font-mono">{grandTotal.toLocaleString()}</span>
                  <span className="text-right font-mono">{overallAvgEff.toFixed(1)}</span>
                </div>
              </div>
            </GlassCard>

            <GlassCard className="p-4 bg-primary/5 border-primary/20">
              <h3 className="font-semibold mb-3 text-sm uppercase tracking-wider text-primary">Plant Avg</h3>
              <div className="space-y-2 text-sm">
                <div className="flex justify-between">
                  <span>Avg Pick</span>
                  <span className="font-bold">{plantAvgPick.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Avg EPI</span>
                  <span className="font-bold">{plantAvgEPI.toFixed(2)}</span>
                </div>
                <div className="flex justify-between">
                  <span>Avg RPM</span>
                  <span className="font-bold">{plantAvgRPM.toFixed(2)}</span>
                </div>
              </div>
            </GlassCard>

            <GlassCard className="p-0 overflow-hidden">
              <div className="p-3 bg-red-500/10 border-b border-red-500/10">
                <h3 className="font-semibold text-sm text-red-500">Major Detentions</h3>
              </div>
              <table className="w-full text-xs">
                <thead>
                  <tr className="bg-muted/30">
                    <th className="text-left p-2">Reason</th>
                    <th className="text-right p-2">Today</th>
                    <th className="text-right p-2">UptD</th>
                  </tr>
                </thead>
                <tbody>
                  {detentions.map((d, i) => (
                    <tr key={i} className="border-b border-muted/20 last:border-0 hover:bg-muted/10">
                      <td className="p-2 font-medium">{d.type}</td>
                      <td className="p-2 text-right">{d.today}</td>
                      <td className="p-2 text-right text-muted-foreground">{d.upToDate}</td>
                    </tr>
                  ))}
                  {!detentions.length && (
                    <tr><td colSpan={3} className="p-4 text-center text-muted-foreground">No detentions</td></tr>
                  )}
                </tbody>
              </table>
            </GlassCard>
          </div>
        </div>
      }
    >
      <div className="mb-4">
        <ReportFilterBar
          date={date}
          onDateChange={setDate}
          onRefresh={fetchData}
          loading={loading}
          showShift={false} // Group wise usually isn't filtered by shift in the view, it shows all shifts in table
        />
      </div>
    </ReportContainer>
  );
}
