import { useState } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calculator, Ruler, Scale, Pin, Download } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/reports/DataTable';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';
import { AVERAGE_REPORTS } from '@/types/reports';

// Mock data for averages
const mockAverageData = {
  warpCount: [
    { id: 1, sortNo: 'S-101', description: 'Plain Cotton 40s', warpCount: 40, loomCount: 6 },
    { id: 2, sortNo: 'S-102', description: 'Twill Polyester', warpCount: 60, loomCount: 4 },
    { id: 3, sortNo: 'S-103', description: 'Satin Blend 60s', warpCount: 60, loomCount: 5 },
    { id: 4, sortNo: 'S-104', description: 'Dobby Pattern A', warpCount: 80, loomCount: 3 },
    { id: 5, sortNo: 'S-105', description: 'Plain Cotton 30s', warpCount: 30, loomCount: 8 },
  ],
  weftCount: [
    { id: 1, sortNo: 'S-101', description: 'Plain Cotton 40s', weftCount: 40, loomCount: 6 },
    { id: 2, sortNo: 'S-102', description: 'Twill Polyester', weftCount: 50, loomCount: 4 },
    { id: 3, sortNo: 'S-103', description: 'Satin Blend 60s', weftCount: 60, loomCount: 5 },
  ],
  glm: [
    { id: 1, sortNo: 'S-101', warpGLM: 125.5, weftGLM: 98.2, totalGLM: 223.7, loomCount: 6 },
    { id: 2, sortNo: 'S-102', warpGLM: 142.3, weftGLM: 110.5, totalGLM: 252.8, loomCount: 4 },
    { id: 3, sortNo: 'S-103', warpGLM: 135.8, weftGLM: 105.3, totalGLM: 241.1, loomCount: 5 },
  ],
  gsm: [
    { id: 1, sortNo: 'S-101', warpGSM: 85.2, weftGSM: 72.5, totalGSM: 157.7, loomCount: 6 },
    { id: 2, sortNo: 'S-102', warpGSM: 92.1, weftGSM: 78.4, totalGSM: 170.5, loomCount: 4 },
    { id: 3, sortNo: 'S-103', warpGSM: 88.6, weftGSM: 75.2, totalGSM: 163.8, loomCount: 5 },
  ],
};

const tabConfig = [
  { id: 'warp-count', label: 'Warp Count', icon: Calculator, reportId: 'avg-warp-count' },
  { id: 'weft-count', label: 'Weft Count', icon: Calculator, reportId: 'avg-weft-count' },
  { id: 'count', label: 'Avg Count', icon: Calculator, reportId: 'avg-count' },
  { id: 'warp-glm', label: 'Warp GLM', icon: Ruler, reportId: 'avg-warp-glm' },
  { id: 'weft-glm', label: 'Weft GLM', icon: Ruler, reportId: 'avg-weft-glm' },
  { id: 'glm', label: 'Avg GLM', icon: Ruler, reportId: 'avg-glm' },
  { id: 'warp-gsm', label: 'Warp GSM', icon: Scale, reportId: 'avg-warp-gsm' },
  { id: 'weft-gsm', label: 'Weft GSM', icon: Scale, reportId: 'avg-weft-gsm' },
  { id: 'gsm', label: 'Avg GSM', icon: Scale, reportId: 'avg-gsm' },
];

export default function AverageReportsPage() {
  const [searchParams, setSearchParams] = useSearchParams();
  const activeTab = searchParams.get('tab') || 'warp-count';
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
          <h1 className="text-3xl font-bold gradient-text">Average Reports</h1>
          <p className="text-muted-foreground">Count, GLM, and GSM averages across sorts</p>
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
          <TabsList className="grid grid-cols-3 lg:grid-cols-9 gap-1 h-auto p-1 mb-6">
            {tabConfig.map((tab) => (
              <TabsTrigger
                key={tab.id}
                value={tab.id}
                className="text-xs py-2 px-2"
              >
                <tab.icon className="h-3 w-3 mr-1 hidden sm:inline" />
                {tab.label}
              </TabsTrigger>
            ))}
          </TabsList>

          <TabsContent value="warp-count">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'description', header: 'Description' },
                { key: 'warpCount', header: 'Warp Count', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.warpCount}
            />
            <div className="mt-4 p-4 bg-accent/50 rounded-lg">
              <p className="text-sm text-muted-foreground">
                <strong>Average Warp Count:</strong>{' '}
                {(mockAverageData.warpCount.reduce((sum, r) => sum + r.warpCount, 0) / mockAverageData.warpCount.length).toFixed(1)}
              </p>
            </div>
          </TabsContent>

          <TabsContent value="weft-count">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'description', header: 'Description' },
                { key: 'weftCount', header: 'Weft Count', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.weftCount}
            />
          </TabsContent>

          <TabsContent value="count">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'description', header: 'Description' },
                { key: 'warpCount', header: 'Warp Count', sortable: true },
                { key: 'weftCount', header: 'Weft Count', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.warpCount.map((w, i) => ({
                ...w,
                weftCount: mockAverageData.weftCount[i]?.weftCount || 0,
              }))}
            />
          </TabsContent>

          <TabsContent value="warp-glm">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'warpGLM', header: 'Warp GLM (g/m)', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.glm}
            />
          </TabsContent>

          <TabsContent value="weft-glm">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'weftGLM', header: 'Weft GLM (g/m)', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.glm}
            />
          </TabsContent>

          <TabsContent value="glm">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'warpGLM', header: 'Warp GLM', sortable: true },
                { key: 'weftGLM', header: 'Weft GLM', sortable: true },
                { key: 'totalGLM', header: 'Total GLM', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.glm}
            />
          </TabsContent>

          <TabsContent value="warp-gsm">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'warpGSM', header: 'Warp GSM (g/m²)', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.gsm}
            />
          </TabsContent>

          <TabsContent value="weft-gsm">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'weftGSM', header: 'Weft GSM (g/m²)', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.gsm}
            />
          </TabsContent>

          <TabsContent value="gsm">
            <DataTable
              columns={[
                { key: 'sortNo', header: 'Sort No', sortable: true },
                { key: 'warpGSM', header: 'Warp GSM', sortable: true },
                { key: 'weftGSM', header: 'Weft GSM', sortable: true },
                { key: 'totalGSM', header: 'Total GSM', sortable: true },
                { key: 'loomCount', header: 'Loom Count', sortable: true },
              ]}
              data={mockAverageData.gsm}
            />
          </TabsContent>
        </Tabs>
      </GlassCard>
    </div>
  );
}
