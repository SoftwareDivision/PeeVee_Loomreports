import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Ruler, Scale, Calculator, Calendar, Activity, Download } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { getGLMData, getGSMData, getAVGCountData, ExternalReportResponse } from '@/services/reportService';
import { formatDateForApi } from '@/lib/dateUtils';
import { Card, CardContent, CardHeader, CardTitle } from '@/components/ui/card';

export default function AverageReportsPage() {
  const [loading, setLoading] = useState(true);
  const [error, setError] = useState<string | null>(null);
  const [fromDate, setFromDate] = useState<Date>(new Date());
  const [toDate, setToDate] = useState<Date>(new Date());

  const [glmData, setGlmData] = useState<ExternalReportResponse | null>(null);
  const [gsmData, setGsmData] = useState<ExternalReportResponse | null>(null);
  const [countData, setCountData] = useState<ExternalReportResponse | null>(null);

  useEffect(() => {
    fetchData();
  }, [fromDate, toDate]);

  const subtractOneDay = (date: Date): Date => {
    const newDate = new Date(date);
    newDate.setDate(newDate.getDate() - 1);
    return newDate;
  };

  const fetchData = async () => {
    setLoading(true);
    setError(null);
    try {
      const fromStr = formatDateForApi(fromDate);
      const toStr = formatDateForApi(toDate);

      // Special handling for Count report: Subtract 1 day
      const countFromDate = subtractOneDay(fromDate);
      const countToDate = subtractOneDay(toDate);
      const countFromStr = formatDateForApi(countFromDate);
      const countToStr = formatDateForApi(countToDate);

      const [glm, gsm, count] = await Promise.all([
        getGLMData(fromStr, toStr),
        getGSMData(fromStr, toStr),
        getAVGCountData(countFromStr, countToStr)
      ]);

      setGlmData(glm);
      setGsmData(gsm);
      setCountData(count);
    } catch (err) {
      setError(err instanceof Error ? err.message : 'Failed to fetch report data');
      console.error('Error fetching external reports:', err);
    } finally {
      setLoading(false);
    }
  };

  const MetricCard = ({ title, icon: Icon, data, colorClass }: { title: string, icon: any, data: ExternalReportResponse | null, colorClass: string }) => {
    if (!data) return null;

    // Mapping based on spec: series[0]=Warp, series[1]=Weft, series[2]=Total
    const warpVal = data.series[0]?.toFixed(2) ?? "0.00";
    const weftVal = data.series[1]?.toFixed(2) ?? "0.00";
    const totalVal = data.series[2]?.toFixed(2) ?? "0.00";

    return (
      <GlassCard className="overflow-hidden">
        <div className={`p-4 border-b ${colorClass} bg-opacity-10 flex items-center gap-3`}>
          <div className={`p-2 rounded-lg ${colorClass} bg-opacity-20 text-foreground`}>
            <Icon className="h-5 w-5" />
          </div>
          <h3 className="font-semibold text-lg">{title}</h3>
        </div>
        <div className="p-6 grid grid-cols-3 gap-4 text-center">
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground uppercase tracking-wider">Warp</p>
            <p className="text-2xl font-bold">{warpVal}</p>
          </div>
          <div className="space-y-1">
            <p className="text-sm text-muted-foreground uppercase tracking-wider">Weft</p>
            <p className="text-2xl font-bold">{weftVal}</p>
          </div>
          <div className="space-y-1 pt-2 md:pt-0 relative">
            <div className="absolute left-0 top-1/2 -translate-y-1/2 h-8 w-px bg-border hidden md:block"></div>
            <p className="text-sm font-bold text-primary uppercase tracking-wider">Average</p>
            <p className="text-3xl font-bold text-primary">{totalVal}</p>
          </div>
        </div>
      </GlassCard>
    );
  };

  return (
    <div className="space-y-8">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-3xl font-bold gradient-text">Average Reports</h1>
          <p className="text-muted-foreground">Key performance metrics (GLM, GSM, Count)</p>
        </div>
        <Button variant="outline" size="sm">
          <Download className="h-4 w-4 mr-1" />
          Export
        </Button>
      </motion.div>

      {/* Filters */}
      <GlassCard className="p-4">
        <div className="flex flex-wrap gap-4 items-end">
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium mb-2">
              <Calendar className="h-4 w-4 inline mr-1" />
              From Date
            </label>
            <input
              type="date"
              value={formatDateForApi(fromDate)}
              onChange={(e) => setFromDate(new Date(e.target.value))}
              className="w-full px-3 py-2 border rounded-md bg-background"
            />
          </div>
          <div className="flex-1 min-w-[200px]">
            <label className="block text-sm font-medium mb-2">
              <Calendar className="h-4 w-4 inline mr-1" />
              To Date
            </label>
            <input
              type="date"
              value={formatDateForApi(toDate)}
              onChange={(e) => setToDate(new Date(e.target.value))}
              className="w-full px-3 py-2 border rounded-md bg-background"
            />
          </div>
          <Button onClick={fetchData} disabled={loading}>
            {loading ? 'Refreshing...' : 'Refresh Data'}
          </Button>
        </div>
      </GlassCard>

      {error && (
        <GlassCard className="p-4 bg-destructive/10 border-destructive">
          <p className="text-destructive font-medium">{error}</p>
        </GlassCard>
      )}

      {loading ? (
        <div className="flex items-center justify-center py-20">
          <div className="animate-spin rounded-full h-12 w-12 border-b-2 border-primary"></div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
          <MetricCard
            title="Avg GLM"
            icon={Ruler}
            data={glmData}
            colorClass="bg-blue-500/10 border-blue-500/20"
          />
          <MetricCard
            title="Avg GSM"
            icon={Scale}
            data={gsmData}
            colorClass="bg-green-500/10 border-green-500/20"
          />
          <MetricCard
            title="Avg Count"
            icon={Calculator}
            data={countData}
            colorClass="bg-amber-500/10 border-amber-500/20"
          />
        </div>
      )}

      {!loading && !error && (!glmData || !gsmData || !countData) && (
        <div className="text-center py-12 text-muted-foreground">
          No data available for the selected range.
        </div>
      )}
    </div>
  );
}
