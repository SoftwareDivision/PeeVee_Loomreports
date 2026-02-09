import { useState, useEffect } from 'react';
import { useSearchParams } from 'react-router-dom';
import { motion } from 'framer-motion';
import { Calculator, Ruler, Scale, Pin, Download, Calendar, Clock, Table2, BarChart3 } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { Button } from '@/components/ui/button';
import { DataTable } from '@/components/reports/DataTable';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';
import { getAverageReports, AverageReportData } from '@/services/reportService';
import { formatDateForApi } from '@/lib/dateUtils';
import AverageReportsGraphical from './AverageReportsGraphical';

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

  const [viewMode, setViewMode] = useState<'table' | 'graphical'>('table');
  const [reportData, setReportData] = useState<AverageReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [selectedDate, setSelectedDate] = useState<Date>(new Date());
  const [selectedShift, setSelectedShift] = useState<string>('');

  const currentTabConfig = tabConfig.find(t => t.id === activeTab);

  useEffect(() => {
    if (viewMode === 'table') {
      fetchReportData();
    }
  }, [selectedDate, selectedShift, viewMode]);

  const fetchReportData = async () => {
    setLoading(true);
    setError(null);
    try {
      const dateStr = selectedDate ? formatDateForApi(selectedDate) : undefined;
      const data = await getAverageReports(dateStr, selectedShift || undefined);
      setReportData(data);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch report data');
      console.error('Error fetching average reports:', err);
    } finally {
      setLoading(false);
    }
  };

  const handleTabChange = (value: string) => {
    setSearchParams({ tab: value });
  };

  // If graphical view is selected, render the graphical component
  if (viewMode === 'graphical') {
    return <AverageReportsGraphical />;
  }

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
          <div className="flex gap-1 border rounded-md p-1">
            <Button
              variant={viewMode === 'table' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('table')}
            >
              <Table2 className="h-4 w-4 mr-1" />
              Table
            </Button>
            <Button
              variant={viewMode === 'graphical' ? 'default' : 'ghost'}
              size="sm"
              onClick={() => setViewMode('graphical')}
            >
              <BarChart3 className="h-4 w-4 mr-1" />
              Charts
            </Button>
          </div>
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

      {/* Filters */}
      <GlassCard className="p-4">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium mb-2">
              <Calendar className="h-4 w-4 inline mr-1" />
              Date
            </label>
            <input
              type="date"
              value={formatDateForApi(selectedDate)}
              onChange={(e) => setSelectedDate(new Date(e.target.value))}
              className="w-full px-3 py-2 border rounded-md bg-background"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium mb-2">
              <Clock className="h-4 w-4 inline mr-1" />
              Shift
            </label>
            <select
              value={selectedShift}
              onChange={(e) => setSelectedShift(e.target.value)}
              className="w-full px-3 py-2 border rounded-md bg-background"
            >
              <option value="">All Shifts</option>
              <option value="A">Shift A</option>
              <option value="B">Shift B</option>
              <option value="C">Shift C</option>
            </select>
          </div>
          <Button onClick={fetchReportData} disabled={loading}>
            {loading ? 'Loading...' : 'Refresh'}
          </Button>
        </div>
      </GlassCard>

      {error && (
        <GlassCard className="p-4 bg-destructive/10 border-destructive">
          <p className="text-destructive">{error}</p>
        </GlassCard>
      )}

      <GlassCard className="p-6">
        {loading ? (
          <div className="flex items-center justify-center py-12">
            <div className="animate-spin rounded-full h-8 w-8 border-b-2 border-primary"></div>
          </div>
        ) : !reportData ? (
          <div className="text-center py-12 text-muted-foreground">
            No data available
          </div>
        ) : (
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
                data={reportData.warpCount}
              />
            </TabsContent>

            <TabsContent value="weft-count">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'description', header: 'Description' },
                  { key: 'weftCount', header: 'Weft Count', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.weftCount}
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
                data={reportData.warpCount.map((w, i) => ({
                  ...w,
                  weftCount: reportData.weftCount[i]?.weftCount || '',
                }))}
              />
            </TabsContent>

            <TabsContent value="warp-glm">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'warpGlm', header: 'Warp GLM (g/m)', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.glm}
              />
            </TabsContent>

            <TabsContent value="weft-glm">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'weftGlm', header: 'Weft GLM (g/m)', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.glm}
              />
            </TabsContent>

            <TabsContent value="glm">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'warpGlm', header: 'Warp GLM', sortable: true },
                  { key: 'weftGlm', header: 'Weft GLM', sortable: true },
                  { key: 'totalGlm', header: 'Total GLM', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.glm}
              />
            </TabsContent>

            <TabsContent value="warp-gsm">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'warpGsm', header: 'Warp GSM (g/m²)', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.gsm}
              />
            </TabsContent>

            <TabsContent value="weft-gsm">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'weftGsm', header: 'Weft GSM (g/m²)', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.gsm}
              />
            </TabsContent>

            <TabsContent value="gsm">
              <DataTable
                columns={[
                  { key: 'sortNo', header: 'Sort No', sortable: true },
                  { key: 'warpGsm', header: 'Warp GSM', sortable: true },
                  { key: 'weftGsm', header: 'Weft GSM', sortable: true },
                  { key: 'totalGsm', header: 'Total GSM', sortable: true },
                  { key: 'loomCount', header: 'Loom Count', sortable: true },
                ]}
                data={reportData.gsm}
              />
            </TabsContent>
          </Tabs>
        )}
      </GlassCard>
    </div>
  );
}
