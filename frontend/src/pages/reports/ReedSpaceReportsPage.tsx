import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Maximize2, Minimize2, AlignHorizontalDistributeCenter, Pin, Download } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/reports/DataTable';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';

// Mock data for reed space
const mockReedData = {
  '190cm': [
    { id: 1, loomNo: 1, sortNo: 'S-101', reedSpace: 185.5, status: 'Running' },
    { id: 2, loomNo: 2, sortNo: 'S-102', reedSpace: 188.2, status: 'Running' },
    { id: 3, loomNo: 5, sortNo: 'S-101', reedSpace: 186.8, status: 'Stopped' },
    { id: 4, loomNo: 8, sortNo: 'S-103', reedSpace: 189.5, status: 'Running' },
  ],
  '210cm': [
    { id: 1, loomNo: 3, sortNo: 'S-104', reedSpace: 205.2, status: 'Running' },
    { id: 2, loomNo: 4, sortNo: 'S-105', reedSpace: 208.5, status: 'Running' },
    { id: 3, loomNo: 6, sortNo: 'S-104', reedSpace: 206.8, status: 'Stopped' },
  ],
  'below74': [
    { id: 1, loomNo: 10, sortNo: 'S-106', widthInch: 72.5, reedSpace: 184.2, status: 'Running' },
    { id: 2, loomNo: 12, sortNo: 'S-107', widthInch: 70.0, reedSpace: 177.8, status: 'Running' },
    { id: 3, loomNo: 15, sortNo: 'S-106', widthInch: 74.0, reedSpace: 188.0, status: 'Running' },
  ],
  ranges: [
    { range: '60 - 65"', loomCount: 4, avgReedSpace: 158.5 },
    { range: '65.01 - 68"', loomCount: 6, avgReedSpace: 168.2 },
    { range: '68.01 - 70"', loomCount: 8, avgReedSpace: 175.4 },
    { range: '70.01 - 74.50"', loomCount: 10, avgReedSpace: 183.6 },
    { range: '74.51 - 80.0"', loomCount: 7, avgReedSpace: 195.2 },
    { range: '80.01 - 82.6"', loomCount: 3, avgReedSpace: 206.8 },
  ],
};

const tabConfig = [
  { id: '190cm', label: 'Reed 190 cm', icon: Maximize2, reportId: 'reed-190' },
  { id: '210cm', label: 'Reed 210 cm', icon: Maximize2, reportId: 'reed-210' },
  { id: 'overall', label: 'Overall', icon: Maximize2, reportId: 'reed-overall' },
  { id: 'below-74', label: 'Below 74.5"', icon: Minimize2, reportId: 'reed-below-74' },
  { id: 'ranges', label: 'Width Ranges', icon: AlignHorizontalDistributeCenter, reportId: 'reed-ranges' },
];

export default function ReedSpaceReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || '190cm';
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
          <h1 className="text-3xl font-bold gradient-text">Reed Space Reports</h1>
          <p className="text-muted-foreground">Loom reed space analysis by dimensions and ranges</p>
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
          <TabsList className="grid grid-cols-5 gap-1 h-auto p-1 mb-6">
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

          <TabsContent value="190cm">
            <DataTable
              columns={[
                { key: 'loomNo', header: 'Loom No', sortable: true },
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'reedSpace', header: 'Reed Space (cm)', sortable: true },
                { key: 'status', header: 'Status' },
              ]}
              data={mockReedData['190cm']}
            />
            <div className="mt-4 p-4 bg-accent/50 rounded-lg flex justify-between">
              <span className="text-sm text-muted-foreground">
                <strong>Total Looms:</strong> {mockReedData['190cm'].length}
              </span>
              <span className="text-sm text-muted-foreground">
                <strong>Avg Reed Space:</strong>{' '}
                {(mockReedData['190cm'].reduce((sum, r) => sum + r.reedSpace, 0) / mockReedData['190cm'].length).toFixed(1)} cm
              </span>
            </div>
          </TabsContent>

          <TabsContent value="210cm">
            <DataTable
              columns={[
                { key: 'loomNo', header: 'Loom No', sortable: true },
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'reedSpace', header: 'Reed Space (cm)', sortable: true },
                { key: 'status', header: 'Status' },
              ]}
              data={mockReedData['210cm']}
            />
            <div className="mt-4 p-4 bg-accent/50 rounded-lg flex justify-between">
              <span className="text-sm text-muted-foreground">
                <strong>Total Looms:</strong> {mockReedData['210cm'].length}
              </span>
              <span className="text-sm text-muted-foreground">
                <strong>Avg Reed Space:</strong>{' '}
                {(mockReedData['210cm'].reduce((sum, r) => sum + r.reedSpace, 0) / mockReedData['210cm'].length).toFixed(1)} cm
              </span>
            </div>
          </TabsContent>

          <TabsContent value="overall">
            <DataTable
              columns={[
                { key: 'loomNo', header: 'Loom No', sortable: true },
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'reedSpace', header: 'Reed Space (cm)', sortable: true },
                { key: 'status', header: 'Status' },
              ]}
              data={[...mockReedData['190cm'], ...mockReedData['210cm']]}
            />
          </TabsContent>

          <TabsContent value="below-74">
            <DataTable
              columns={[
                { key: 'loomNo', header: 'Loom No', sortable: true },
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'widthInch', header: 'Width (inch)', sortable: true },
                { key: 'reedSpace', header: 'Reed Space (cm)', sortable: true },
                { key: 'status', header: 'Status' },
              ]}
              data={mockReedData['below74']}
            />
            <div className="mt-4 p-4 bg-warning/20 rounded-lg">
              <p className="text-sm text-foreground">
                <strong>Note:</strong> Showing looms with width below 74.5 inch running on 210 cm loom
              </p>
            </div>
          </TabsContent>

          <TabsContent value="ranges">
            <DataTable
              columns={[
                { key: 'range', header: 'Width Range', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
                { key: 'avgReedSpace', header: 'Avg Reed Space (cm)', sortable: true },
              ]}
              data={mockReedData.ranges}
            />
          </TabsContent>
        </Tabs>
      </GlassCard>
    </div>
  );
}
