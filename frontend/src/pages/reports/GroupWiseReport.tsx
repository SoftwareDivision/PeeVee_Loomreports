import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, PieChart, Pie, Cell, Legend } from 'recharts';
import { ChevronDown, ChevronRight } from 'lucide-react';
import { motion, AnimatePresence } from 'framer-motion';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { getGroupWiseProduction, type GroupProduction } from '@/services/reportMockData';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { formatEfficiency } from '@/utils/rpmCalculator';
import { cn } from '@/lib/utils';

const COLORS = ['hsl(var(--primary))', 'hsl(var(--chart-2))', 'hsl(var(--chart-3))', 'hsl(var(--chart-4))'];

export default function GroupWiseReport() {
  const data = useMemo(() => getGroupWiseProduction(), []);
  const [expandedGroups, setExpandedGroups] = useState<Set<string>>(new Set());

  const toggleGroup = (groupId: string) => {
    setExpandedGroups(prev => {
      const next = new Set(prev);
      if (next.has(groupId)) {
        next.delete(groupId);
      } else {
        next.add(groupId);
      }
      return next;
    });
  };

  const pieData = useMemo(() => 
    data.map((group) => ({
      name: group.groupName,
      value: group.totalProduction,
    })),
    [data]
  );

  const barData = useMemo(() => 
    data.map((group) => ({
      name: group.groupName.replace('Group ', '').split(' - ')[0],
      production: group.totalProduction,
      efficiency: Math.round(group.averageEfficiency * 100),
      looms: group.loomCount,
    })),
    [data]
  );

  const totals = useMemo(() => ({
    looms: data.reduce((sum, g) => sum + g.loomCount, 0),
    production: data.reduce((sum, g) => sum + g.totalProduction, 0),
    efficiency: data.reduce((sum, g) => sum + g.averageEfficiency, 0) / data.length,
  }), [data]);

  const chartView = (
    <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
      {/* Bar Chart */}
      <div className="h-[350px]">
        <h4 className="text-sm font-medium mb-4 text-muted-foreground">Production by Group</h4>
        <ResponsiveContainer width="100%" height="100%">
          <BarChart data={barData} margin={{ top: 20, right: 30, left: 20, bottom: 20 }}>
            <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
            <XAxis 
              dataKey="name" 
              tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }}
            />
            <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} />
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
              formatter={(value: number, name: string) => [
                name === 'efficiency' ? `${value}%` : value.toLocaleString(),
                name === 'production' ? 'Production' : 'Efficiency'
              ]}
            />
            <Bar dataKey="production" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          </BarChart>
        </ResponsiveContainer>
      </div>

      {/* Pie Chart */}
      <div className="h-[350px]">
        <h4 className="text-sm font-medium mb-4 text-muted-foreground">Production Share</h4>
        <ResponsiveContainer width="100%" height="100%">
          <PieChart>
            <Pie
              data={pieData}
              cx="50%"
              cy="50%"
              labelLine={false}
              outerRadius={120}
              fill="#8884d8"
              dataKey="value"
              label={({ name, percent }) => `${name.split(' - ')[0]} ${(percent * 100).toFixed(0)}%`}
            >
              {pieData.map((_, index) => (
                <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
              ))}
            </Pie>
            <Tooltip 
              contentStyle={{ 
                backgroundColor: 'hsl(var(--card))',
                border: '1px solid hsl(var(--border))',
                borderRadius: '8px',
              }}
              formatter={(value: number) => value.toLocaleString()}
            />
          </PieChart>
        </ResponsiveContainer>
      </div>
    </div>
  );

  const tableView = (
    <div className="space-y-2">
      {/* Header Row */}
      <div className="grid grid-cols-5 gap-4 px-4 py-2 text-sm font-semibold text-muted-foreground border-b border-border">
        <span>Group / Loom</span>
        <span className="text-center">Looms</span>
        <span className="text-right">Production</span>
        <span className="text-right">Efficiency</span>
        <span></span>
      </div>

      {/* Group Rows */}
      {data.map((group, gIdx) => (
        <div key={group.groupId}>
          {/* Group Header */}
          <GlassCard 
            className={cn(
              "p-4 cursor-pointer hover:bg-accent/50 transition-colors",
              expandedGroups.has(group.groupId) && "bg-accent/30"
            )}
            onClick={() => toggleGroup(group.groupId)}
          >
            <div className="grid grid-cols-5 gap-4 items-center">
              <div className="flex items-center gap-2 font-medium">
                {expandedGroups.has(group.groupId) ? (
                  <ChevronDown className="h-4 w-4" />
                ) : (
                  <ChevronRight className="h-4 w-4" />
                )}
                <span style={{ color: COLORS[gIdx] }}>{group.groupName}</span>
              </div>
              <span className="text-center">{group.loomCount}</span>
              <span className="text-right font-semibold">{group.totalProduction.toLocaleString()}</span>
              <span className="text-right">{formatEfficiency(group.averageEfficiency)}</span>
              <span></span>
            </div>
          </GlassCard>

          {/* Loom Details */}
          <AnimatePresence>
            {expandedGroups.has(group.groupId) && (
              <motion.div
                initial={{ opacity: 0, height: 0 }}
                animate={{ opacity: 1, height: 'auto' }}
                exit={{ opacity: 0, height: 0 }}
                className="ml-8 border-l-2 border-border pl-4"
              >
                {group.looms.map((loom) => (
                  <div 
                    key={loom.loomNo}
                    className="grid grid-cols-5 gap-4 py-2 px-4 text-sm hover:bg-accent/30 rounded"
                  >
                    <span className="text-muted-foreground">Loom #{loom.loomNo}</span>
                    <span></span>
                    <span className="text-right">{loom.production.toLocaleString()}</span>
                    <span className="text-right">{formatEfficiency(loom.efficiency)}</span>
                    <span></span>
                  </div>
                ))}
              </motion.div>
            )}
          </AnimatePresence>
        </div>
      ))}

      {/* Total Row */}
      <GlassCard className="p-4 mt-4 bg-primary/5">
        <div className="grid grid-cols-5 gap-4 items-center font-semibold">
          <span>Grand Total</span>
          <span className="text-center">{totals.looms}</span>
          <span className="text-right text-primary">{totals.production.toLocaleString()}</span>
          <span className="text-right">{formatEfficiency(totals.efficiency)}</span>
          <span></span>
        </div>
      </GlassCard>
    </div>
  );

  return (
    <ReportContainer
      title="Group-wise Production"
      description="Production aggregated by loom groups with drill-down"
      chartView={chartView}
      tableView={tableView}
      onExport={() => console.log('Export Group-wise')}
      onPrint={() => window.print()}
    >
      {null}
    </ReportContainer>
  );
}
