import { motion } from 'framer-motion';
import { Layers, Pin, Download } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/reports/DataTable';
import { ChartWidget } from '@/components/dashboard/ChartWidget';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';

// Mock data
const mockData = [
  { id: 1, shed: 'E-Shed', loomCount: 24, production: 4250, efficiency: 87.5, avgRPM: 175 },
  { id: 2, shed: 'Jacquard', loomCount: 12, production: 1850, efficiency: 82.3, avgRPM: 145 },
];

export default function EShedJacquardReport() {
  const { isPinned, togglePin } = usePinnedReportsContext();
  const reportId = 'e-shed-jacquard';

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-3xl font-bold gradient-text">E-Shed & Jacquard Report</h1>
          <p className="text-muted-foreground">Production comparison between E-Shed and Jacquard looms</p>
        </div>
        <div className="flex gap-2">
          <Button
            variant={isPinned(reportId) ? 'default' : 'outline'}
            size="sm"
            onClick={() => togglePin(reportId)}
          >
            <Pin className="h-4 w-4 mr-1" />
            {isPinned(reportId) ? 'Pinned' : 'Pin'}
          </Button>
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-1" />
            Export
          </Button>
        </div>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
        <GlassCard className="p-6">
          <h3 className="text-lg font-semibold mb-4 flex items-center gap-2">
            <Layers className="h-5 w-5 text-primary" />
            Shed Comparison
          </h3>
          <DataTable
            columns={[
              { key: 'shed', header: 'Shed Type', sortable: true },
              { key: 'loomCount', header: 'Looms', sortable: true },
              { key: 'production', header: 'Production (m)', sortable: true },
              { key: 'efficiency', header: 'Efficiency (%)', sortable: true },
              { key: 'avgRPM', header: 'Avg RPM', sortable: true },
            ]}
            data={mockData}
          />
        </GlassCard>

        <ChartWidget
          title="Production by Shed Type"
          type="bar"
          data={mockData.map(r => ({ name: r.shed, production: r.production, efficiency: r.efficiency }))}
          dataKeys={{ x: 'name', y: 'production' }}
        />
      </div>

      <div className="grid grid-cols-2 md:grid-cols-4 gap-4">
        {mockData.map((shed) => (
          <GlassCard key={shed.shed} className="p-4 text-center">
            <p className="text-sm text-muted-foreground mb-1">{shed.shed}</p>
            <p className="text-2xl font-bold text-foreground">{shed.production.toLocaleString()} m</p>
            <p className="text-xs text-muted-foreground">{shed.efficiency}% efficiency</p>
          </GlassCard>
        ))}
      </div>
    </div>
  );
}
