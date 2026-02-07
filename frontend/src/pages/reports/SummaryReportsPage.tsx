import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Gauge, TrendingUp, BarChart3, Activity, RefreshCw, LayoutDashboard, Pin, Download } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/reports/DataTable';
import { ChartWidget } from '@/components/dashboard/ChartWidget';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';

// Mock data for summary reports
const mockSummaryData = {
  rpm: [
    { shed: 'E-Shed', avgRPM: 175.5, targetRPM: 180, variance: -4.5, loomCount: 24 },
    { shed: 'Jacquard', avgRPM: 145.2, targetRPM: 150, variance: -4.8, loomCount: 12 },
    { shed: 'Dobby', avgRPM: 162.8, targetRPM: 165, variance: -2.2, loomCount: 18 },
  ],
  production: [
    { shed: 'E-Shed', today: 4250, mtd: 85600, ytd: 1025000, avgDaily: 4280 },
    { shed: 'Jacquard', today: 1850, mtd: 38500, ytd: 462000, avgDaily: 1925 },
    { shed: 'Dobby', today: 2780, mtd: 56200, ytd: 674400, avgDaily: 2810 },
  ],
  epiPpi: [
    { shed: 'E-Shed', avgEPI: 72.5, avgPPI: 68.2, avgReedCount: 58.5 },
    { shed: 'Jacquard', avgEPI: 85.3, avgPPI: 78.6, avgReedCount: 62.4 },
    { shed: 'Dobby', avgEPI: 76.8, avgPPI: 72.4, avgReedCount: 60.2 },
  ],
  efficiency: [
    { shed: 'E-Shed', today: 87.5, mtd: 85.2, target: 90, trend: 'up' },
    { shed: 'Jacquard', today: 82.3, mtd: 80.5, target: 85, trend: 'stable' },
    { shed: 'Dobby', today: 84.8, mtd: 83.6, target: 88, trend: 'up' },
  ],
  ktgGtg: [
    { shed: 'E-Shed', knotting: 12.5, gaitting: 8.2, reedChange: 3, totalHours: 23.7 },
    { shed: 'Jacquard', knotting: 8.5, gaitting: 6.8, reedChange: 2, totalHours: 17.3 },
    { shed: 'Dobby', knotting: 10.2, gaitting: 7.5, reedChange: 4, totalHours: 21.7 },
  ],
  overall: [
    { metric: 'Total Looms', value: 54, unit: '' },
    { metric: 'Running Looms', value: 48, unit: '' },
    { metric: 'Total Production', value: 8880, unit: 'm' },
    { metric: 'Avg Efficiency', value: 84.9, unit: '%' },
    { metric: 'Avg RPM', value: 161.2, unit: '' },
    { metric: 'Total Detention', value: 4.5, unit: 'hrs' },
  ],
};

const tabConfig = [
  { id: 'rpm', label: 'Shed RPM', icon: Gauge, reportId: 'shed-rpm' },
  { id: 'production', label: 'Shed Production', icon: TrendingUp, reportId: 'shed-production' },
  { id: 'epi-ppi', label: 'EPI/PPI/Reed', icon: BarChart3, reportId: 'shed-epi-ppi' },
  { id: 'efficiency', label: 'Efficiency', icon: Activity, reportId: 'shed-efficiency' },
  { id: 'ktg-gtg', label: 'Ktg/Gtg/Reed', icon: RefreshCw, reportId: 'shed-ktg-gtg' },
  { id: 'overall', label: 'Overall', icon: LayoutDashboard, reportId: 'overall' },
];

export default function SummaryReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'rpm';
  const { isPinned, togglePin } = usePinnedReportsContext();

  const currentTabConfig = tabConfig.find(t => t.id === activeTab);

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value });
  };

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-3xl font-bold gradient-text">Summary Reports</h1>
          <p className="text-muted-foreground">Shed-wise aggregated performance metrics</p>
        </div>
        <div className="flex gap-2">
          {currentTabConfig && (
            <Button
              variant={isPinned(currentTabConfig.reportId) ? 'default' : 'outline'}
              size="sm"
              onClick={() => togglePin(currentTabConfig.reportId)}
            >
              <Pin className="h-4 w-4 mr-1" />
              {isPinned(currentTabConfig.reportId) ? 'Pinned' : 'Pin'}
            </Button>
          )}
          <Button variant="outline" size="sm">
            <Download className="h-4 w-4 mr-1" />
            Export
          </Button>
        </div>
      </motion.div>

      <GlassCard className="p-6">
        <Tabs value={activeTab} onValueChange={handleTabChange}>
          <TabsList className="grid grid-cols-3 lg:grid-cols-6 gap-1 h-auto p-1 mb-6">
            {tabConfig.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="text-xs py-2 px-3"
              >
                <tab.icon className="h-3 w-3 mr-1 hidden sm:inline" />
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="rpm">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DataTable
                columns={[
                  { key: 'shed', header: 'Shed', sortable: true },
                  { key: 'avgRPM', header: 'Avg RPM', sortable: true },
                  { key: 'targetRPM', header: 'Target RPM', sortable: true },
                  { key: 'variance', header: 'Variance', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={mockSummaryData.rpm}
              />
              <ChartWidget
                title="RPM by Shed"
                type="bar"
                data={mockSummaryData.rpm.map(r => ({ name: r.shed, value: r.avgRPM }))}
                dataKeys={{ x: 'name', y: 'value' }}
              />
            </div>
          </TabsContent>

          <TabsContent value="production">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DataTable
                columns={[
                  { key: 'shed', header: 'Shed', sortable: true },
                  { key: 'today', header: 'Today (m)', sortable: true },
                  { key: 'mtd', header: 'MTD (m)', sortable: true },
                  { key: 'ytd', header: 'YTD (m)', sortable: true },
                  { key: 'avgDaily', header: 'Avg Daily', sortable: true },
                ]}
                data={mockSummaryData.production}
              />
              <ChartWidget
                title="Today's Production by Shed"
                type="bar"
                data={mockSummaryData.production.map(r => ({ name: r.shed, value: r.today }))}
                dataKeys={{ x: 'name', y: 'value' }}
              />
            </div>
          </TabsContent>

          <TabsContent value="epi-ppi">
            <DataTable
              columns={[
                { key: 'shed', header: 'Shed', sortable: true },
                { key: 'avgEPI', header: 'Avg EPI', sortable: true },
                { key: 'avgPPI', header: 'Avg PPI', sortable: true },
                { key: 'avgReedCount', header: 'Avg Reed Count', sortable: true },
              ]}
              data={mockSummaryData.epiPpi}
            />
          </TabsContent>

          <TabsContent value="efficiency">
            <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
              <DataTable
                columns={[
                  { key: 'shed', header: 'Shed', sortable: true },
                  { key: 'today', header: 'Today (%)', sortable: true },
                  { key: 'mtd', header: 'MTD (%)', sortable: true },
                  { key: 'target', header: 'Target (%)', sortable: true },
                  { key: 'trend', header: 'Trend' },
                ]}
                data={mockSummaryData.efficiency}
              />
              <ChartWidget
                title="Efficiency by Shed"
                type="bar"
                data={mockSummaryData.efficiency.map(r => ({ name: r.shed, value: r.today }))}
                dataKeys={{ x: 'name', y: 'value' }}
              />
            </div>
          </TabsContent>

          <TabsContent value="ktg-gtg">
            <DataTable
              columns={[
                { key: 'shed', header: 'Shed', sortable: true },
                { key: 'knotting', header: 'Knotting (hrs)', sortable: true },
                { key: 'gaitting', header: 'Gaitting (hrs)', sortable: true },
                { key: 'reedChange', header: 'Reed Change', sortable: true },
                { key: 'totalHours', header: 'Total Hours', sortable: true },
              ]}
              data={mockSummaryData.ktgGtg}
            />
          </TabsContent>

          <TabsContent value="overall">
            <div className="grid grid-cols-2 md:grid-cols-3 lg:grid-cols-6 gap-4">
              {mockSummaryData.overall.map((item) => (
                <div key={item.metric} className="p-4 rounded-xl bg-accent/50 text-center">
                  <p className="text-xs text-muted-foreground mb-1">{item.metric}</p>
                  <p className="text-2xl font-bold text-foreground">
                    {item.value}{item.unit}
                  </p>
                </div>
              ))}
            </div>
          </TabsContent>
        </Tabs>
      </GlassCard>
    </div>
  );
}
