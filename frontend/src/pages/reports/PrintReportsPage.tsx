import { useState, useEffect, useRef } from 'react';
import { Printer, FileText, CalendarDays, RefreshCw } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Card, CardContent, CardHeader, CardTitle, CardDescription } from '@/components/ui/card';
import { Checkbox } from '@/components/ui/checkbox';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Badge } from '@/components/ui/badge';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { CORE_REPORTS } from '@/types/reports';
import { subDays, format } from 'date-fns';
import { api } from '@/lib/api';

// Import actual report components — NO modifications made to them
import GroupWiseReport from './GroupWiseReport';
import EShedJacquardReport from './EShedJacquardReport';
import KnottingGaittingReport from './KnottingGaittingReport';
import MachineWiseReport from './MachineWiseReport';
import DetentionReport from './DetentionReport';
import MonthlyLoomReport from './MonthlyLoomReport';
import SortProductionReport from './SortProductionReport';
import SortWiseProductionReport from './SortWiseProductionReport';
import ShiftWiseRPMReport from './ShiftWiseRPMReport';
import ShiftWiseReport from './ShiftWiseReport';

// Filter out Testing Group-Wise
const CORE_REPORTS_TO_PRINT = CORE_REPORTS.filter(r => r.id !== 'testing-group-wise');

// Map report ID to its actual component
const REPORT_COMPONENT_MAP: Record<string, React.ComponentType<any>> = {
  'group-wise': GroupWiseReport,
  'e-shed-jacquard': EShedJacquardReport,
  'knotting-gaitting': KnottingGaittingReport,
  'machine-wise': MachineWiseReport,
  'detentions': DetentionReport,
  'monthly-loom': MonthlyLoomReport,
  'sort-production': SortProductionReport,
  'sort-wise-production': SortWiseProductionReport,
  'shift-wise-rpm': ShiftWiseRPMReport,
  'shift-wise': ShiftWiseReport,
};

// Default daily reports
const DAILY_SET = ['group-wise', 'sort-wise-production', 'shift-wise-rpm'];

export default function PrintReportsPage() {
  const [selectedIds, setSelectedIds] = useState<string[]>(DAILY_SET);
  const [refreshKey, setRefreshKey] = useState(0);
  const [isoNumber, setIsoNumber] = useState<string>('');

  // Global Filters
  const [globalDate, setGlobalDate] = useState<Date>(subDays(new Date(), 1));
  const [globalShift, setGlobalShift] = useState<string>('All');

  useEffect(() => {
    fetchIsoNumber();
  }, []);

  const fetchIsoNumber = async () => {
    try {
      const res = await api.get('/api/IsoNumberMasters');
      if (res.ok) {
        const data = await res.json();
        if (Array.isArray(data) && data.length > 0) {
          setIsoNumber(data[0].isoNumber);
        }
      }
    } catch (error) {
      console.error("Failed to fetch ISO number", error);
    }
  };

  const toggleReport = (id: string) => {
    setSelectedIds(prev =>
      prev.includes(id) ? prev.filter(x => x !== id) : [...prev, id]
    );
  };

  const handlePrint = () => window.print();
  const handleRefreshAll = () => setRefreshKey(k => k + 1);
  const selectedReports = CORE_REPORTS_TO_PRINT.filter(r => selectedIds.includes(r.id));

  return (
    <>
      {/*
        ═══════════════════════════════════════════════════════════
        CRITICAL CSS:
        Inside .print-hub-report, we:
        1. Force table tab to show & hide chart tab — screen-only
        2. Hide all tabs/buttons/headers during actual print
        ═══════════════════════════════════════════════════════════
      */}
      {/* Styles moved to global index.css */}

      <div className="flex flex-col gap-4 p-4 md:p-6 max-w-[1600px] mx-auto">

        {/* ── Page Header ── */}
        {/* ── Page Header ── */}
        <div className="no-print flex flex-col gap-6 mb-4">
          <div className="flex items-center gap-4">
            <div className="p-3 bg-primary/10 rounded-2xl">
              <Printer className="h-7 w-7 text-primary" />
            </div>
            <div>
              <h1 className="text-2xl font-black tracking-tight flex items-center gap-3">
                Daily Print Hub
              </h1>
              <p className="text-sm text-muted-foreground mt-0.5 flex items-center gap-1.5">
                <CalendarDays className="h-4 w-4" />
                Quick batch dispatch for daily production reports
              </p>
            </div>
          </div>

          {/* ── Global Filter & Action Bar (One Row) ── */}
          <div className="glass-card p-2 flex flex-wrap items-center gap-3 bg-card/40 border-primary/20">
            <div className="flex items-center gap-2 px-1">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-tight">Date:</span>
              <div className="flex items-center h-9 bg-background/50 rounded-md border-2 border-primary/10 px-2">
                <input
                  type="date"
                  className="bg-transparent text-sm border-none focus:ring-0 outline-none h-full w-[130px]"
                  value={format(globalDate, 'yyyy-MM-dd')}
                  onChange={(e) => e.target.value && setGlobalDate(new Date(e.target.value))}
                />
              </div>
            </div>
            
            <div className="flex items-center gap-2 px-1 border-l-2 border-primary/5 pl-3">
              <span className="text-xs font-bold text-muted-foreground uppercase tracking-tight">Shift:</span>
              <Select value={globalShift} onValueChange={setGlobalShift}>
                <SelectTrigger className="w-[100px] h-9 rounded-md border-2 border-primary/10 bg-background/50">
                  <SelectValue placeholder="Shift" />
                </SelectTrigger>
                <SelectContent className="rounded-md border-2">
                  <SelectItem value="All">All Shifts</SelectItem>
                  <SelectItem value="A">Shift A</SelectItem>
                  <SelectItem value="B">Shift B</SelectItem>
                  <SelectItem value="C">Shift C</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="flex items-center gap-2 ml-auto">
              <Button variant="outline" size="sm" onClick={handleRefreshAll} className="h-9 gap-1.5 font-bold">
                <RefreshCw className="h-3.5 w-3.5" />
                Refresh All
              </Button>
              <Button
                onClick={handlePrint}
                size="sm"
                className="h-9 gap-1.5 font-bold"
                disabled={selectedIds.length === 0}
              >
                <Printer className="h-4 w-4" />
                Print Bundle ({selectedIds.length})
              </Button>
            </div>
          </div>
        </div>

        {/* ── Selector strip ── */}
        <div className="no-print flex flex-wrap items-center gap-3 p-3 bg-card/30 rounded-2xl border-2 border-primary/5 backdrop-blur-sm">
          <div className="flex gap-2 mr-6 items-center">
            <span className="text-[9px] font-bold text-muted-foreground uppercase tracking-widest mr-2">Presets</span>
            <Button variant="outline" size="sm" className="text-[10px] h-8 rounded-lg font-bold" onClick={() => setSelectedIds([])}>Clear</Button>
            <Button variant="outline" size="sm" className="text-[10px] h-8 rounded-lg font-bold bg-primary/5 border-primary/20 text-primary" onClick={() => setSelectedIds(DAILY_SET)}>Daily Set</Button>
            <Button variant="outline" size="sm" className="text-[10px] h-8 rounded-lg font-bold" onClick={() => setSelectedIds(CORE_REPORTS_TO_PRINT.map(r => r.id))}>All</Button>
          </div>
          <div className="w-px h-6 bg-primary/10 mx-2" />
          <div className="flex flex-wrap gap-2 flex-1">
            {CORE_REPORTS_TO_PRINT.map(report => {
              const isSelected = selectedIds.includes(report.id);
              return (
                <button
                  key={report.id}
                  onClick={() => toggleReport(report.id)}
                  className={`flex items-center gap-2 px-4 py-2 rounded-xl text-xs font-bold border-2 transition-all duration-300 ${isSelected
                    ? 'bg-primary text-primary-foreground border-primary shadow-md shadow-primary/20 scale-[1.02]'
                    : 'bg-background/50 border-primary/10 text-muted-foreground hover:border-primary/30 hover:bg-primary/5'
                    }`}
                >
                  <Checkbox
                    checked={isSelected}
                    className="h-3.5 w-3.5 pointer-events-none shadow-none border-current"
                  />
                  {report.shortTitle}
                </button>
              );
            })}
          </div>
        </div>

        {/* ── Report Sections ── */}
        <div className="print-reports-grid">
          {/* Company header is now rendered per-report inside each wrapper */}

          {selectedIds.length === 0 && (
            <div className="no-print p-16 text-center border-2 border-dashed rounded-2xl bg-card/30 flex flex-col items-center">
              <FileText className="h-16 w-16 text-muted-foreground/20 mb-4" />
              <h3 className="text-lg font-bold text-muted-foreground">No reports selected</h3>
              <p className="text-sm text-muted-foreground/70 mt-2">
                Use the items above to pick reports for the daily set.
              </p>
            </div>
          )}

          <div className="space-y-6">
            {selectedReports.map((report, index) => {
              const ReportComponent = REPORT_COMPONENT_MAP[report.id];
              if (!ReportComponent) return null;
              
              return (
              <div
                  key={`${report.id}-${refreshKey}`}
                  className="print-hub-report"
                  data-report-id={report.id}
                >
                  {/* ── Per-report company header (print only) ── */}
                  {/* Modified: Only show full header for the first report; simple title for others */}
                  {index === 0 ? (
                    <div className="hidden print:block print-report-header">
                      {isoNumber && <div className="print-iso">{isoNumber}</div>}
                      <div className="print-company-name">Pee Vee Textiles Ltd. JAMB</div>
                      <div className="print-division">Weaving Division</div>
                      <div className="print-report-title">Daily Production Reports</div>
                      <div className="print-date-line">
                        Date: {format(globalDate, 'MMM d, yyyy')}
                        {globalShift && globalShift !== 'All' ? ` | Shift: ${globalShift}` : ''}
                      </div>
                    </div>
                  ) : (
                    <div className="hidden print:block text-center border-b border-black mb-2 py-1 bg-gray-50">
                      <span className="text-sm font-bold uppercase tracking-wider">{report.title}</span>
                    </div>
                  )}

                  {/* ── Inner wrapper — zoom-to-fit scales this to one page ── */}
                  <div className="print-hub-report-inner">
                    <ReportComponent 
                      date={globalDate} 
                      shift={globalShift} 
                      isPrintHub={true}
                    />
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      </div>
    </>
  );
}