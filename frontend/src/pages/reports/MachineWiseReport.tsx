import { useMemo, useState } from 'react';
import { BarChart, Bar, XAxis, YAxis, CartesianGrid, Tooltip, ResponsiveContainer, Legend } from 'recharts';
import { Edit2, Save, X } from 'lucide-react';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { DataTable } from '@/components/reports/DataTable';
import { getMachineWiseProduction, type MachineProduction } from '@/services/reportMockData';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Badge } from '@/components/ui/badge';
import { GlassCard } from '@/components/ui/glass-card';
import { toast } from 'sonner';

export default function MachineWiseReport() {
  const [data, setData] = useState<MachineProduction[]>(() => getMachineWiseProduction());
  const [editingId, setEditingId] = useState<string | null>(null);
  const [editValues, setEditValues] = useState({ shiftA: 0, shiftB: 0, shiftC: 0 });

  const chartData = useMemo(() => 
    data.map((item) => ({
      name: item.machineName,
      'Shift A': item.shiftA,
      'Shift B': item.shiftB,
      'Shift C': item.shiftC,
    })),
    [data]
  );

  const handleEdit = (machine: MachineProduction) => {
    setEditingId(machine.id);
    setEditValues({
      shiftA: machine.shiftA,
      shiftB: machine.shiftB,
      shiftC: machine.shiftC,
    });
  };

  const handleSave = () => {
    if (!editingId) return;
    
    setData(prev => prev.map(m => {
      if (m.id === editingId) {
        const total = editValues.shiftA + editValues.shiftB + editValues.shiftC;
        return {
          ...m,
          shiftA: editValues.shiftA,
          shiftB: editValues.shiftB,
          shiftC: editValues.shiftC,
          total,
          isManualEntry: true,
        };
      }
      return m;
    }));
    
    setEditingId(null);
    toast.success('Production data updated');
  };

  const handleCancel = () => {
    setEditingId(null);
  };

  const columns = [
    { 
      key: 'machineName', 
      header: 'Machine', 
      align: 'left' as const,
      render: (value: unknown, row: MachineProduction) => (
        <div className="flex items-center gap-2">
          <span>{value as string}</span>
          {row.isManualEntry && (
            <Badge variant="outline" className="text-xs">Manual</Badge>
          )}
        </div>
      ),
    },
    { 
      key: 'shiftA', 
      header: 'Shift A', 
      align: 'right' as const,
      render: (value: unknown, row: MachineProduction) => 
        editingId === row.id ? (
          <Input
            type="number"
            value={editValues.shiftA}
            onChange={(e) => setEditValues(prev => ({ ...prev, shiftA: parseInt(e.target.value) || 0 }))}
            className="w-20 h-8 text-right"
          />
        ) : value as number,
    },
    { 
      key: 'shiftB', 
      header: 'Shift B', 
      align: 'right' as const,
      render: (value: unknown, row: MachineProduction) => 
        editingId === row.id ? (
          <Input
            type="number"
            value={editValues.shiftB}
            onChange={(e) => setEditValues(prev => ({ ...prev, shiftB: parseInt(e.target.value) || 0 }))}
            className="w-20 h-8 text-right"
          />
        ) : value as number,
    },
    { 
      key: 'shiftC', 
      header: 'Shift C', 
      align: 'right' as const,
      render: (value: unknown, row: MachineProduction) => 
        editingId === row.id ? (
          <Input
            type="number"
            value={editValues.shiftC}
            onChange={(e) => setEditValues(prev => ({ ...prev, shiftC: parseInt(e.target.value) || 0 }))}
            className="w-20 h-8 text-right"
          />
        ) : value as number,
    },
    { 
      key: 'total', 
      header: 'Total', 
      align: 'right' as const,
      render: (value: unknown, row: MachineProduction) => 
        editingId === row.id 
          ? editValues.shiftA + editValues.shiftB + editValues.shiftC
          : (value as number),
    },
    { 
      key: 'actions', 
      header: '', 
      align: 'center' as const,
      render: (_: unknown, row: MachineProduction) => 
        editingId === row.id ? (
          <div className="flex gap-1">
            <Button size="icon" variant="ghost" onClick={handleSave} className="h-8 w-8">
              <Save className="h-4 w-4 text-success" />
            </Button>
            <Button size="icon" variant="ghost" onClick={handleCancel} className="h-8 w-8">
              <X className="h-4 w-4 text-destructive" />
            </Button>
          </div>
        ) : (
          <Button size="icon" variant="ghost" onClick={() => handleEdit(row)} className="h-8 w-8">
            <Edit2 className="h-4 w-4" />
          </Button>
        ),
    },
  ];

  const totalRow = useMemo(() => ({
    shiftA: data.reduce((sum, m) => sum + m.shiftA, 0),
    shiftB: data.reduce((sum, m) => sum + m.shiftB, 0),
    shiftC: data.reduce((sum, m) => sum + m.shiftC, 0),
    total: data.reduce((sum, m) => sum + m.total, 0),
  }), [data]);

  const chartView = (
    <div className="h-[400px]">
      <ResponsiveContainer width="100%" height="100%">
        <BarChart data={chartData} margin={{ top: 20, right: 30, left: 20, bottom: 60 }}>
          <CartesianGrid strokeDasharray="3 3" stroke="hsl(var(--border))" />
          <XAxis 
            dataKey="name" 
            tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }}
            angle={-45}
            textAnchor="end"
            height={80}
          />
          <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 12 }} />
          <Tooltip 
            contentStyle={{ 
              backgroundColor: 'hsl(var(--card))',
              border: '1px solid hsl(var(--border))',
              borderRadius: '8px',
            }}
          />
          <Legend />
          <Bar dataKey="Shift A" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Shift B" fill="hsl(var(--chart-2))" radius={[4, 4, 0, 0]} />
          <Bar dataKey="Shift C" fill="hsl(var(--chart-3))" radius={[4, 4, 0, 0]} />
        </BarChart>
      </ResponsiveContainer>
    </div>
  );

  const tableView = (
    <div className="space-y-4">
      <DataTable data={data} columns={columns} keyField="id" />
      <GlassCard className="p-4">
        <div className="flex justify-between items-center font-semibold">
          <span>Grand Total</span>
          <div className="flex gap-8 text-right">
            <span>A: {totalRow.shiftA}</span>
            <span>B: {totalRow.shiftB}</span>
            <span>C: {totalRow.shiftC}</span>
            <span className="text-primary">Total: {totalRow.total}</span>
          </div>
        </div>
      </GlassCard>
    </div>
  );

  return (
    <ReportContainer
      title="Machine-wise Production"
      description="Production by auxiliary machines with manual entry support"
      chartView={chartView}
      tableView={tableView}
      onExport={() => console.log('Export Machine-wise')}
      onPrint={() => window.print()}
    >
      {null}
    </ReportContainer>
  );
}
