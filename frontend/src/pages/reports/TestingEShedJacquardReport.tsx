import React, { useState, useEffect } from 'react';
import { format, subDays } from 'date-fns';
import { 
  Calculator, 
  Save, 
  Info, 
  AlertTriangle, 
  CheckCircle2, 
  ChevronDown, 
  ChevronUp,
  FileSpreadsheet,
  Printer,
  RefreshCw
} from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar } from '@/components/reports/ReportFilterBar';
import { 
  Table, 
  TableBody, 
  TableCell, 
  TableHead, 
  TableHeader, 
  TableRow 
} from '@/components/ui/table';
import { 
  Card, 
  CardContent, 
  CardDescription, 
  CardHeader, 
  CardTitle 
} from '@/components/ui/card';
import {
  Alert,
  AlertDescription,
  AlertTitle,
} from "@/components/ui/alert";
import { Badge } from '@/components/ui/badge';
import { ScrollArea } from '@/components/ui/scroll-area';
import { 
  Collapsible, 
  CollapsibleContent, 
  CollapsibleTrigger 
} from '@/components/ui/collapsible';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { 
  Tabs, 
  TabsContent, 
  TabsList, 
  TabsTrigger 
} from '@/components/ui/tabs';
import { Database, Table as TableIcon, Layers as LayersIcon } from 'lucide-react';

// --- Types ---
interface CalculationStep {
  number: number;
  title: string;
  formula: string;
  substitution: string;
  result: string;
  description: string;
}

interface ValidationMessage {
  type: 'Info' | 'Warning' | 'Error';
  message: string;
}

interface RawDailyProduction {
  loomNo: string;
  shiftName: string;
  rpm: number | null;
  productionMeters: number | null;
  productionDate: string;
}

interface RawLoomStatus {
  loomNo: number;
  shift: string;
  epi: number | null;
  ppi: number | null;
  sortNo: string;
}

interface RawLoomGroup {
  groupName: string;
  loomRanges: string;
}

interface RawDataSource {
  loomGroups: RawLoomGroup[];
  productionRecords: RawDailyProduction[];
  loomStatusRecords: RawLoomStatus[];
}

interface TestingGroupDetail {
  groupName: string;
  date: string;
  shift: string;
  loomNo: string;
  sortNo: string;
  totalLooms: number;
  runningLooms: number;
  avgRPM: number;
  actualProduction: number;
  avgEPI: number;
  avgPPI: number;
  calculatedProduction: number;
  efficiency: number;
  steps: CalculationStep[];
  validations: ValidationMessage[];
}

interface TestingReportData {
  groups: TestingGroupDetail[];
  shiftSummaries: TestingGroupDetail[];
  plantAverages: TestingGroupDetail[];
  loomDetails: TestingGroupDetail[];
  rawData: RawDataSource;
  generatedAt: string;
}

export default function TestingEShedJacquardReport() {
  const [data, setData] = useState<TestingReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(subDays(new Date(), 1));
  const [shift, setShift] = useState<string>('All');
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [isSaving, setIsSaving] = useState(false);
  const [prodSearch, setProdSearch] = useState('');
  const [prodShiftFilter, setProdShiftFilter] = useState('All');
  const [prodLoomFilter, setProdLoomFilter] = useState('');

  useEffect(() => {
    fetchData();
  }, [date, shift]);

  const fetchData = async () => {
    setLoading(true);
    try {
      const formattedDate = format(date, 'yyyy-MM-dd');
      const res = await api.get(`/api/Reports/testing-eshed-jacquard?date=${formattedDate}&shift=${shift}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      } else {
        toast.error("Failed to fetch testing report data");
      }
    } catch (error) {
      console.error("Error fetching testing data:", error);
      toast.error("An error occurred while fetching data");
    } finally {
      setLoading(false);
    }
  };

  const handleSaveToAudit = async () => {
    if (!data || !data.groups.length) return;
    
    setIsSaving(true);
    try {
      const res = await api.post('/api/Reports/testing-group-wise/save', data.groups);
      if (res.ok) {
        toast.success("Audit records saved successfully");
      } else {
        toast.error("Failed to save audit records");
      }
    } catch (error) {
      toast.error("Error saving audit data");
    } finally {
      setIsSaving(false);
    }
  };

  const toggleType = (dateStr: string, groupName: string, shiftName: string, loomNo: string, sortNo: string) => {
    const key = `${dateStr}-${groupName}-${shiftName}-${loomNo}-${sortNo}`;
    setExpandedGroups(prev => ({
      ...prev,
      [key]: !prev[key]
    }));
  };

  const handleExport = () => {
    if (!data?.groups.length) return;
    exportToExcel({
      data: data.groups.map(g => ({
        date: g.date,
        shift: g.shift,
        type: g.groupName,
        loomNo: g.loomNo,
        sortNo: g.sortNo,
        totalLooms: g.totalLooms,
        runningLooms: g.runningLooms,
        avgRpm: g.avgRPM,
        actualProd: g.actualProduction,
        avgEpi: g.avgEPI,
        avgPpi: g.avgPPI,
        calcProd: g.calculatedProduction,
        efficiency: g.efficiency
      })),
      columns: [
        { key: 'date', header: 'Date' },
        { key: 'shift', header: 'Shift' },
        { key: 'type', header: 'Loom Type' },
        { key: 'loomNo', header: 'Loom No' },
        { key: 'sortNo', header: 'Sort No' },
        { key: 'totalLooms', header: 'Total Looms' },
        { key: 'runningLooms', header: 'Running Looms' },
        { key: 'avgRpm', header: 'Avg RPM' },
        { key: 'actualProd', header: 'Actual Production' },
        { key: 'avgEpi', header: 'Avg EPI' },
        { key: 'avgPpi', header: 'Avg PPI' },
        { key: 'calcProd', header: 'Calculated Production' },
        { key: 'efficiency', header: 'Efficiency (%)' },
      ],
      filename: `testing-report-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  const filteredProdRecords = data?.rawData.productionRecords.filter(r => {
    const matchesSearch = 
      prodSearch === '' || 
      r.loomNo.toLowerCase().includes(prodSearch.toLowerCase()) || 
      (r.sortNo && r.sortNo.toLowerCase().includes(prodSearch.toLowerCase())) || 
      (r.beamNo && r.beamNo.toLowerCase().includes(prodSearch.toLowerCase()));
      
    const matchesShift = 
      prodShiftFilter === 'All' || 
      r.shiftName.toLowerCase() === prodShiftFilter.toLowerCase();
      
    const matchesLoom = 
      prodLoomFilter === '' || 
      r.loomNo.includes(prodLoomFilter);

    return matchesSearch && matchesShift && matchesLoom;
  }) ?? [];

  return (
    <ReportContainer
      title="Testing E-Shed & Jacquard Report"
      description="Detailed production metric verification and calculation audit."
      onExport={handleExport}
      onPrint={() => handlePrintReport({ 
        title: 'Testing E-Shed & Jacquard Report',
        dateLabel: format(date, 'dd/MM/yyyy'),
        filters: { Shift: shift }
      })}
      actions={
        <div className="flex items-center gap-2">
          <Button 
            variant="default" 
            size="sm" 
            onClick={handleSaveToAudit}
            disabled={!data?.groups.length || isSaving}
            className="bg-emerald-600 hover:bg-emerald-700 text-white"
          >
            {isSaving ? (
              <RefreshCw className="mr-2 h-4 w-4 animate-spin" />
            ) : (
              <Save className="mr-2 h-4 w-4" />
            )}
            Save to Audit
          </Button>
        </div>
      }
    >
      <ReportFilterBar
        date={date}
        onDateChange={setDate}
        shift={shift}
        onShiftChange={setShift}
        showShift={true}
        onRefresh={fetchData}
        loading={loading}
      />

      <div className="grid grid-cols-1 lg:grid-cols-2 gap-6 mt-6">
        {/* SHIFT SUMMARY AUDIT */}
        <Card className="border-border/50 shadow-sm backdrop-blur-sm bg-card/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 font-bold text-primary">
              <TableIcon className="h-5 w-5" />
              Shift Summary Audit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead className="w-[60px]">Shift</TableHead>
                  <TableHead className="text-right">Running</TableHead>
                  <TableHead className="text-right">Actual Prod</TableHead>
                  <TableHead className="text-right font-bold text-emerald-600">Eff %</TableHead>
                  <TableHead className="w-[40px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.shiftSummaries.map((s, idx) => (
                  <React.Fragment key={`shift-${s.shift}-${idx}`}>
                    <TableRow className="hover:bg-muted/30">
                      <TableCell><Badge className="bg-blue-600">{s.shift}</Badge></TableCell>
                      <TableCell className="text-right font-mono">{s.runningLooms}</TableCell>
                      <TableCell className="text-right font-mono">{s.actualProduction.toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono font-bold text-emerald-600">{s.efficiency.toFixed(2)}%</TableCell>
                      <TableCell>
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => toggleType(s.date, s.groupName, s.shift, s.loomNo, s.sortNo)}>
                          {expandedGroups[`${s.date}-${s.groupName}-${s.shift}-${s.loomNo}-${s.sortNo}`] ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                      </TableCell>
                    </TableRow>
                    {expandedGroups[`${s.date}-${s.groupName}-${s.shift}-${s.loomNo}-${s.sortNo}`] && (
                      <TableRow className="bg-muted/20">
                        <TableCell colSpan={5} className="p-4">
                          <AuditWalkthrough steps={s.steps} />
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>

        {/* PLANT AVERAGES AUDIT */}
        <Card className="border-border/50 shadow-sm backdrop-blur-sm bg-card/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 font-bold text-primary">
              <Calculator className="h-5 w-5" />
              Plant Averages Audit
            </CardTitle>
          </CardHeader>
          <CardContent>
            <Table>
              <TableHeader className="bg-muted/50">
                <TableRow>
                  <TableHead>Parameter</TableHead>
                  <TableHead className="text-right">Today</TableHead>
                  <TableHead className="text-right">Upto Date</TableHead>
                  <TableHead className="w-[40px]"></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {data?.plantAverages.map((p, idx) => (
                  <React.Fragment key={`avg-${idx}`}>
                    <TableRow className="hover:bg-muted/30">
                      <TableCell className="font-medium">Avg Pick</TableCell>
                      <TableCell className="text-right font-mono">{(p.avgPPI ?? 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">{(p.mtdAvgPPI ?? 0).toFixed(2)}</TableCell>
                      <TableCell rowSpan={4} className="align-top">
                        <Button variant="ghost" size="sm" className="h-7 w-7 p-0" onClick={() => toggleType(p.date, p.groupName, p.shift, p.loomNo, p.sortNo)}>
                          {expandedGroups[`${p.date}-${p.groupName}-${p.shift}-${p.loomNo}-${p.sortNo}`] ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                        </Button>
                      </TableCell>
                    </TableRow>
                    <TableRow className="hover:bg-muted/30">
                      <TableCell className="font-medium">Avg EPI</TableCell>
                      <TableCell className="text-right font-mono">{(p.avgEPI ?? 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">{(p.mtdAvgEPI ?? 0).toFixed(2)}</TableCell>
                    </TableRow>
                    <TableRow className="hover:bg-muted/30">
                      <TableCell className="font-medium">Avg RPM</TableCell>
                      <TableCell className="text-right font-mono">{(p.avgRPM ?? 0).toFixed(2)}</TableCell>
                      <TableCell className="text-right font-mono">{(p.mtdAvgRPM ?? 0).toFixed(2)}</TableCell>
                    </TableRow>
                    <TableRow className="hover:bg-muted/30">
                      <TableCell className="font-medium">Total Pick</TableCell>
                      <TableCell className="text-right font-mono text-blue-600 font-bold">{(p.totalPick ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                      <TableCell className="text-right font-mono text-blue-600 font-bold">{(p.mtdTotalPick ?? 0).toLocaleString('en-IN', { maximumFractionDigits: 2 })}</TableCell>
                    </TableRow>
                    {expandedGroups[`${p.date}-${p.groupName}-${p.shift}-${p.loomNo}-${p.sortNo}`] && (
                      <TableRow className="bg-muted/20">
                        <TableCell colSpan={4} className="p-4">
                          <AuditWalkthrough steps={p.steps} />
                        </TableCell>
                      </TableRow>
                    )}
                  </React.Fragment>
                ))}
              </TableBody>
            </Table>
          </CardContent>
        </Card>
      </div>

      <div className="grid grid-cols-1 gap-6 mt-6">
        {/* Main Audit Table */}
        <Card className="border-border/50 shadow-sm backdrop-blur-sm bg-card/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2">
              <Calculator className="h-5 w-5 text-primary" />
              Calculation Audit Table
            </CardTitle>
            <CardDescription>
              Summary of production metrics and capacity calculations for {format(date, 'MMMM do, yyyy')}.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-border/40 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="w-[80px]">Date</TableHead>
                    <TableHead className="text-center w-[60px]">Shift</TableHead>
                    <TableHead className="font-bold w-[100px]">Loom Type</TableHead>
                    <TableHead className="text-center w-[80px]">Loom No</TableHead>
                    <TableHead className="text-left w-[120px]">Sort No</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Run</TableHead>
                    <TableHead className="text-right">RPM</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead className="text-right">EPI</TableHead>
                    <TableHead className="text-right">PPI</TableHead>
                    <TableHead className="text-right font-bold text-primary">Calc Prod</TableHead>
                    <TableHead className="text-right font-bold text-emerald-600">Eff %</TableHead>
                    <TableHead className="w-[40px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.groups.length === 0 ? (
                    <TableRow>
                      <TableCell colSpan={14} className="h-24 text-center text-muted-foreground">
                        No production data found for the selected criteria.
                      </TableCell>
                    </TableRow>
                    ) : (
                    data?.groups.map((group, idx) => {
                      const prevGroup = idx > 0 ? data.groups[idx - 1] : null;
                      const isNewGroup = !prevGroup || prevGroup.groupName !== group.groupName || prevGroup.date !== group.date;
                      const isAverageRow = group.loomNo === "Group Average";
                      
                      const expandedKey = `${group.date}-${group.groupName}-${group.shift}-${group.loomNo}-${group.sortNo}`;
                      const isExpanded = expandedGroups[expandedKey];

                      return (
                        <React.Fragment key={`${expandedKey}-${idx}`}>
                          {isNewGroup && (
                            <TableRow className="bg-muted/50 hover:bg-muted/60">
                              <TableCell colSpan={14} className="py-2 px-4 bg-muted/70">
                                <div className="flex items-center gap-2">
                                  <Badge className="bg-primary/10 text-primary border-primary/20 hover:bg-primary/20 transition-colors">
                                    TYPE: {group.groupName}
                                  </Badge>
                                  <span className="text-[10px] text-muted-foreground uppercase tracking-widest font-bold">
                                    {format(new Date(group.date), 'dd MMM')} • PRODUCTION AUDIT
                                  </span>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                          <TableRow className={`hover:bg-muted/30 transition-colors ${isAverageRow ? 'bg-emerald-50/30 dark:bg-emerald-950/20 font-bold border-t-2 border-emerald-100/50 dark:border-emerald-900/50' : ''}`}>
                            <TableCell className="text-xs font-mono">{format(new Date(group.date), 'dd/MM')}</TableCell>
                            <TableCell className="text-center">
                              <Badge variant={isAverageRow ? "default" : "outline"} className={`font-mono text-[10px] ${isAverageRow ? 'bg-emerald-600' : ''}`}>{group.shift}</Badge>
                            </TableCell>
                            <TableCell className="font-semibold text-xs">{group.groupName}</TableCell>
                            <TableCell className={`text-center text-xs font-mono font-bold ${isAverageRow ? 'text-emerald-700 dark:text-emerald-400' : 'text-blue-600'}`}>{group.loomNo === "Group Average" ? "Type Average" : group.loomNo}</TableCell>
                            <TableCell className="text-left text-xs font-mono text-muted-foreground">{group.sortNo}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{group.totalLooms}</TableCell>
                            <TableCell className="text-right font-mono text-blue-600 font-medium text-xs">{group.runningLooms}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{group.avgRPM.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{group.actualProduction.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{group.avgEPI.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{group.avgPPI.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-primary text-xs">{group.calculatedProduction.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-600 text-xs">{group.efficiency.toFixed(2)}%</TableCell>
                            <TableCell>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-7 w-7 p-0"
                                onClick={() => toggleType(group.date, group.groupName, group.shift, group.loomNo, group.sortNo)}
                              >
                                {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </Button>
                            </TableCell>
                          </TableRow>
                          
                          {/* Expanded Walkthrough Section */}
                          {isExpanded && (
                            <TableRow className="bg-muted/20 border-l-4 border-l-primary/40">
                              <TableCell colSpan={14} className="p-0">
                                <div className="p-6 space-y-6 animate-in slide-in-from-top-2 duration-300">
                                  {/* Validations Section */}
                                  {group.validations.length > 0 && (
                                    <div className="space-y-3">
                                      <h4 className="text-sm font-bold flex items-center gap-2 text-foreground/70">
                                        <AlertTriangle className="h-4 w-4" />
                                        Data Validations
                                      </h4>
                                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                                        {group.validations.map((v, i) => (
                                          <Alert key={i} variant={v.type === 'Error' ? 'destructive' : 'default'} className="py-2 bg-background/50 backdrop-blur-sm">
                                            {v.type === 'Warning' ? (
                                              <Info className="h-4 w-4 text-amber-500" />
                                            ) : v.type === 'Error' ? (
                                              <AlertTriangle className="h-4 w-4" />
                                            ) : (
                                              <CheckCircle2 className="h-4 w-4 text-emerald-500" />
                                            )}
                                            <AlertTitle className="text-xs font-bold uppercase tracking-wider">{v.type}</AlertTitle>
                                            <AlertDescription className="text-xs">
                                              {v.message}
                                            </AlertDescription>
                                          </Alert>
                                        ))}
                                      </div>
                                    </div>
                                  )}

                                  {/* Step-by-Step Maths */}
                                  <div className="space-y-4">
                                    <h4 className="text-sm font-bold flex items-center gap-2 text-foreground/70">
                                      <Calculator className="h-4 w-4" />
                                      Calculation Walkthrough
                                    </h4>
                                    <AuditWalkthrough steps={group.steps} />
                                  </div>
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      );
                    })
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* LOOM-WISE CALCULATION TABLE (NEW) */}
        <Card className="border-border/50 shadow-sm backdrop-blur-sm bg-card/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 font-bold text-primary">
              <Calculator className="h-5 w-5" />
              Loom-Wise Calculation Table
            </CardTitle>
            <CardDescription>
              Detailed breakdown for each individual loom across all groups.
            </CardDescription>
          </CardHeader>
          <CardContent>
            <div className="rounded-md border border-border/40 overflow-hidden">
              <Table>
                <TableHeader className="bg-muted/50">
                  <TableRow>
                    <TableHead className="w-[80px]">Date</TableHead>
                    <TableHead className="text-center w-[60px]">Shift</TableHead>
                    <TableHead className="font-bold w-[100px]">Loom Type</TableHead>
                    <TableHead className="text-center w-[80px]">Loom No</TableHead>
                    <TableHead className="text-left w-[120px]">Sort No</TableHead>
                    <TableHead className="text-right">Total</TableHead>
                    <TableHead className="text-right">Run</TableHead>
                    <TableHead className="text-right">RPM</TableHead>
                    <TableHead className="text-right">Actual</TableHead>
                    <TableHead className="text-right">EPI</TableHead>
                    <TableHead className="text-right">PPI</TableHead>
                    <TableHead className="text-right font-bold text-primary">Calc Prod</TableHead>
                    <TableHead className="text-right font-bold text-emerald-600">Eff %</TableHead>
                    <TableHead className="w-[40px]"></TableHead>
                  </TableRow>
                </TableHeader>
                <TableBody>
                  {data?.loomDetails && data.loomDetails.length > 0 ? (
                    data.loomDetails.map((loom, idx) => {
                      const expandedKey = `${loom.date}-${loom.groupName}-${loom.shift}-${loom.loomNo}-${loom.sortNo}`;
                      const isExpanded = expandedGroups[expandedKey];

                      return (
                        <React.Fragment key={`${expandedKey}-${idx}`}>
                          <TableRow className="hover:bg-muted/30 transition-colors">
                            <TableCell className="text-xs font-mono">{format(new Date(loom.date), 'dd/MM')}</TableCell>
                            <TableCell className="text-center">
                              <Badge variant="outline" className="font-mono text-[10px]">{loom.shift}</Badge>
                            </TableCell>
                            <TableCell className="font-semibold text-xs">{loom.groupName}</TableCell>
                            <TableCell className="text-center text-xs font-mono font-bold text-blue-600">{loom.loomNo}</TableCell>
                            <TableCell className="text-left text-xs font-mono text-muted-foreground">{loom.sortNo}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{loom.totalLooms}</TableCell>
                            <TableCell className="text-right font-mono text-blue-600 font-medium text-xs">{loom.runningLooms}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{loom.avgRPM.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{loom.actualProduction.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{loom.avgEPI.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono text-xs">{loom.avgPPI.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-primary text-xs">{loom.calculatedProduction.toFixed(2)}</TableCell>
                            <TableCell className="text-right font-mono font-bold text-emerald-600 text-xs">{loom.efficiency.toFixed(2)}%</TableCell>
                            <TableCell>
                              <Button 
                                variant="ghost" 
                                size="sm" 
                                className="h-7 w-7 p-0"
                                onClick={() => toggleType(loom.date, loom.groupName, loom.shift, loom.loomNo, loom.sortNo)}
                              >
                                {isExpanded ? <ChevronUp className="h-4 w-4" /> : <ChevronDown className="h-4 w-4" />}
                              </Button>
                            </TableCell>
                          </TableRow>
                          
                          {isExpanded && (
                            <TableRow className="bg-muted/20 border-l-4 border-l-primary/40">
                              <TableCell colSpan={14} className="p-0">
                                <div className="p-6 space-y-4 animate-in slide-in-from-top-2 duration-300">
                                  <h4 className="text-sm font-bold flex items-center gap-2 text-foreground/70">
                                    <Calculator className="h-4 w-4" />
                                    Loom {loom.loomNo} Calculation Walkthrough
                                  </h4>
                                  <AuditWalkthrough steps={loom.steps} />
                                </div>
                              </TableCell>
                            </TableRow>
                          )}
                        </React.Fragment>
                      );
                    })
                  ) : (
                    <TableRow>
                      <TableCell colSpan={14} className="h-24 text-center text-muted-foreground">
                        No individual loom data available for the selected criteria.
                      </TableCell>
                    </TableRow>
                  )}
                </TableBody>
              </Table>
            </div>
          </CardContent>
        </Card>

        {/* DETAILED LOOM TYPE RESULTS */}
        <Card className="border-border/50 shadow-sm backdrop-blur-sm bg-card/50">
          <CardHeader className="pb-2">
            <CardTitle className="text-lg flex items-center gap-2 font-bold text-primary">
              <LayersIcon className="h-5 w-5" />
              Detailed Loom Type Results
            </CardTitle>
            <CardDescription>Visual summary of each loom type with shift-wise breakdown.</CardDescription>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 md:grid-cols-2 xl:grid-cols-3 gap-4">
              {data && Array.from(new Set(data.groups.map(g => g.groupName))).map(groupName => {
                const groupDetails = data.groups.filter(g => g.groupName === groupName);
                const shiftA = groupDetails.find(g => g.shift === 'A');
                const shiftB = groupDetails.find(g => g.shift === 'B');
                const shiftC = groupDetails.find(g => g.shift === 'C');
                const groupAvg = groupDetails.find(g => g.shift === 'All');

                return (
                  <Card key={groupName} className="border-border/30 shadow-none bg-muted/10 overflow-hidden">
                    <CardHeader className="py-2 px-3 bg-muted/30 border-b border-border/20">
                      <CardTitle className="text-xs font-bold">{groupName} ({groupDetails[0]?.totalLooms} Looms)</CardTitle>
                    </CardHeader>
                    <CardContent className="p-0">
                      <div className="flex flex-col">
                        <div className="flex border-b border-border/10">
                          <div className="flex-1 p-2 text-center border-r border-border/10">
                            <div className="text-[10px] text-muted-foreground uppercase font-bold">Shift A</div>
                            <div className="text-xs font-mono font-bold text-blue-600 cursor-pointer hover:underline" onClick={() => shiftA && toggleGroup(shiftA.date, shiftA.groupName, shiftA.shift, shiftA.loomNo, shiftA.sortNo)}>
                              {shiftA?.efficiency.toFixed(2)}%
                            </div>
                          </div>
                          <div className="flex-1 p-2 text-center border-r border-border/10">
                            <div className="text-[10px] text-muted-foreground uppercase font-bold">Shift B</div>
                            <div className="text-xs font-mono font-bold text-blue-600 cursor-pointer hover:underline" onClick={() => shiftB && toggleGroup(shiftB.date, shiftB.groupName, shiftB.shift, shiftB.loomNo, shiftB.sortNo)}>
                              {shiftB?.efficiency.toFixed(2)}%
                            </div>
                          </div>
                          <div className="flex-1 p-2 text-center border-r border-border/10">
                            <div className="text-[10px] text-muted-foreground uppercase font-bold">Shift C</div>
                            <div className="text-xs font-mono font-bold text-blue-600 cursor-pointer hover:underline" onClick={() => shiftC && toggleGroup(shiftC.date, shiftC.groupName, shiftC.shift, shiftC.loomNo, shiftC.sortNo)}>
                              {shiftC?.efficiency.toFixed(2)}%
                            </div>
                          </div>
                          <div className="flex-1 p-2 text-center bg-emerald-500/10 dark:bg-emerald-500/20">
                            <div className="text-[10px] text-emerald-600 dark:text-emerald-400 uppercase font-bold">Today</div>
                            <div className="text-xs font-mono font-bold text-emerald-600 dark:text-emerald-400 cursor-pointer hover:underline" onClick={() => groupAvg && toggleGroup(groupAvg.date, groupAvg.groupName, groupAvg.shift, groupAvg.loomNo, groupAvg.sortNo)}>
                              {groupAvg?.efficiency.toFixed(2)}%
                            </div>
                          </div>
                        </div>
                        <div className="p-2 grid grid-cols-2 gap-2 text-[10px]">
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Total Mtr:</span>
                            <span className="font-mono font-bold">{(groupAvg?.actualProduction ?? 0).toFixed(0)}</span>
                          </div>
                          <div className="flex justify-between">
                            <span className="text-muted-foreground">Avg RPM:</span>
                            <span className="font-mono">{(groupAvg?.avgRPM ?? 0).toFixed(0)}</span>
                          </div>
                        </div>
                      </div>
                    </CardContent>
                  </Card>
                );
              })}
            </div>
          </CardContent>
        </Card>

        {/* Source Data Section */}
        {data && (
          <Collapsible className="w-full">
            <Card className="border-border/50 shadow-sm backdrop-blur-sm bg-card/50 overflow-hidden">
              <div className="bg-muted/30 px-6 py-3 flex items-center justify-between">
                <div className="flex items-center gap-2">
                  <Database className="h-5 w-5 text-primary" />
                  <div className="flex flex-col">
                    <h3 className="text-sm font-bold uppercase tracking-wider">Database Source Data</h3>
                    <p className="text-[10px] text-muted-foreground uppercase">Verify the raw records used in this report</p>
                  </div>
                </div>
                <CollapsibleTrigger asChild>
                  <Button variant="ghost" size="sm">
                    <ChevronDown className="h-4 w-4" />
                    <span className="ml-2">Show Raw Records</span>
                  </Button>
                </CollapsibleTrigger>
              </div>
              <CollapsibleContent>
                <CardContent className="pt-6">
                  <Tabs defaultValue="production" className="w-full">
                    <TabsList className="grid grid-cols-3 mb-6 bg-muted/40 p-1">
                      <TabsTrigger value="production" className="text-xs font-bold gap-2">
                        <TableIcon className="h-3 w-3" />
                        Daily Production
                      </TabsTrigger>
                      <TabsTrigger value="status" className="text-xs font-bold gap-2">
                        <LayersIcon className="h-3 w-3" />
                        Loom Status
                      </TabsTrigger>
                      <TabsTrigger value="groups" className="text-xs font-bold gap-2">
                        <Info className="h-3 w-3" />
                        Loom Groups
                      </TabsTrigger>
                    </TabsList>

                    <TabsContent value="production" className="animate-in fade-in duration-300">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase text-muted-foreground">Source: [DailyProduction] Table</h4>
                          <Badge variant="secondary" className="text-[10px] uppercase font-bold">
                            {filteredProdRecords.length === data.rawData.productionRecords.length 
                              ? `${data.rawData.productionRecords.length} Records` 
                              : `${filteredProdRecords.length} of ${data.rawData.productionRecords.length} Filtered`}
                          </Badge>
                        </div>

                        {/* Search & Filter Controls */}
                        <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 p-3 bg-muted/20 border border-border/30 rounded-lg">
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-bold text-muted-foreground">Search Records</label>
                            <input
                              type="text"
                              placeholder="Search by Loom, Sort, or Beam..."
                              value={prodSearch}
                              onChange={e => setProdSearch(e.target.value)}
                              className="flex h-9 w-full rounded-md border border-border/60 bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary placeholder:text-muted-foreground/60"
                            />
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-bold text-muted-foreground">Shift Filter</label>
                            <select
                              value={prodShiftFilter}
                              onChange={e => setProdShiftFilter(e.target.value)}
                              className="h-9 w-full rounded-md border border-border/60 bg-background px-3 py-1 text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-primary cursor-pointer"
                            >
                              <option value="All">All Shifts</option>
                              <option value="A">Shift A</option>
                              <option value="B">Shift B</option>
                              <option value="C">Shift C</option>
                            </select>
                          </div>
                          <div className="space-y-1">
                            <label className="text-[10px] uppercase font-bold text-muted-foreground">Loom No Filter</label>
                            <input
                              type="text"
                              placeholder="Filter by Loom No..."
                              value={prodLoomFilter}
                              onChange={e => setProdLoomFilter(e.target.value)}
                              className="flex h-9 w-full rounded-md border border-border/60 bg-background px-3 py-1 text-sm shadow-sm transition-colors focus-visible:outline-none focus-visible:ring-1 focus-visible:ring-primary placeholder:text-muted-foreground/60"
                            />
                          </div>
                        </div>

                        {/* Scrolling Container */}
                        <div className="max-h-[400px] overflow-y-auto overflow-x-auto rounded-md border border-border/40">
                          <div className="min-w-[1400px]">
                            <Table>
                              <TableHeader className="bg-muted/50 sticky top-0 z-10">
                                <TableRow>
                                  <TableHead className="text-xs font-bold uppercase">Date</TableHead>
                                  <TableHead className="text-xs font-bold uppercase">Loom No</TableHead>
                                  <TableHead className="text-xs font-bold uppercase">Shift</TableHead>
                                  <TableHead className="text-xs font-bold uppercase">Sort No</TableHead>
                                  <TableHead className="text-xs font-bold uppercase">Beam No</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">RPM</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Meters</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">EPI</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">PPI</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Warp Cmpx</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Weft Cmpx</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Total Cmpx</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Pick</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Run Min</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Stop Min</TableHead>
                                  <TableHead className="text-xs font-bold uppercase text-right">Eff %</TableHead>
                                </TableRow>
                              </TableHeader>
                              <TableBody>
                                {filteredProdRecords.length === 0 ? (
                                  <TableRow>
                                    <TableCell colSpan={16} className="h-24 text-center text-muted-foreground font-semibold">
                                      No raw records found matching the search/filter criteria.
                                    </TableCell>
                                  </TableRow>
                                ) : (
                                  filteredProdRecords.map((r, i) => (
                                    <TableRow key={i} className="hover:bg-muted/20 transition-colors">
                                      <TableCell className="font-mono text-muted-foreground whitespace-nowrap">{r.productionDate}</TableCell>
                                      <TableCell className="font-mono font-bold text-blue-600">{r.loomNo}</TableCell>
                                      <TableCell className="font-mono uppercase">{r.shiftName}</TableCell>
                                      <TableCell className="font-mono text-xs whitespace-nowrap">{r.sortNo ?? '-'}</TableCell>
                                      <TableCell className="font-mono text-xs whitespace-nowrap">{r.beamNo ?? '-'}</TableCell>
                                      <TableCell className="text-right font-mono">{r.rpm ?? '-'}</TableCell>
                                      <TableCell className="text-right font-mono text-emerald-600 font-medium">{(r.productionMeters ?? 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.epi ?? 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.ppi ?? 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.warpCmpx ?? 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.weftCmpx ?? 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.totalCmpx ?? 0).toFixed(2)}</TableCell>
                                      <TableCell className="text-right font-mono">{r.productionPick ?? '-'}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.runMinutes ?? 0).toFixed(0)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.stopMinutes ?? 0).toFixed(0)}</TableCell>
                                      <TableCell className="text-right font-mono">{(r.efficiency ?? 0).toFixed(2)}%</TableCell>
                                    </TableRow>
                                  ))
                                )}
                              </TableBody>
                            </Table>
                          </div>
                        </div>
                      </div>
                    </TabsContent>

                    <TabsContent value="status" className="animate-in fade-in duration-300">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase text-muted-foreground">Source: [LoomStatus] Table</h4>
                          <Badge variant="secondary" className="text-[10px] uppercase font-bold">{data.rawData.loomStatusRecords.length} Records</Badge>
                        </div>
                        <ScrollArea className="h-[400px] rounded-md border border-border/40">
                          <Table>
                            <TableHeader className="bg-muted/50 sticky top-0 z-10">
                              <TableRow>
                                <TableHead className="text-xs font-bold uppercase">Loom No</TableHead>
                                <TableHead className="text-xs font-bold uppercase">Shift</TableHead>
                                <TableHead className="text-xs font-bold uppercase">Sort No</TableHead>
                                <TableHead className="text-xs font-bold uppercase text-right">EPI</TableHead>
                                <TableHead className="text-xs font-bold uppercase text-right">PPI</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {data.rawData.loomStatusRecords.map((r, i) => (
                                <TableRow key={i} className="hover:bg-muted/20 transition-colors">
                                  <TableCell className="font-mono">{r.loomNo}</TableCell>
                                  <TableCell className="font-mono uppercase">{r.shift}</TableCell>
                                  <TableCell className="font-mono text-blue-600">{r.sortNo}</TableCell>
                                  <TableCell className="text-right font-mono font-bold text-primary">{r.epi}</TableCell>
                                  <TableCell className="text-right font-mono font-bold text-amber-600">{r.ppi}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </ScrollArea>
                      </div>
                    </TabsContent>

                    <TabsContent value="groups" className="animate-in fade-in duration-300">
                      <div className="space-y-4">
                        <div className="flex items-center justify-between">
                          <h4 className="text-xs font-bold uppercase text-muted-foreground">Source: [LoomGroups] Table</h4>
                          <Badge variant="secondary" className="text-[10px] uppercase font-bold">{data.rawData.loomGroups.length} Groups</Badge>
                        </div>
                        <ScrollArea className="h-[400px] rounded-md border border-border/40">
                          <Table>
                            <TableHeader className="bg-muted/50 sticky top-0 z-10">
                              <TableRow>
                                <TableHead className="text-xs font-bold uppercase">Group Name</TableHead>
                                <TableHead className="text-xs font-bold uppercase">Loom Ranges</TableHead>
                              </TableRow>
                            </TableHeader>
                            <TableBody>
                              {data.rawData.loomGroups.map((r, i) => (
                                <TableRow key={i} className="hover:bg-muted/20 transition-colors">
                                  <TableCell className="font-bold">{r.groupName}</TableCell>
                                  <TableCell className="font-mono">{r.loomRanges}</TableCell>
                                </TableRow>
                              ))}
                            </TableBody>
                          </Table>
                        </ScrollArea>
                      </div>
                    </TabsContent>
                  </Tabs>
                </CardContent>
              </CollapsibleContent>
            </Card>
          </Collapsible>
        )}
      </div>
    </ReportContainer>

  );
}

function AuditWalkthrough({ steps }: { steps: CalculationStep[] }) {
  return (
    <div className="grid grid-cols-1 gap-4">
      {steps.map((step) => (
        <Card key={step.number} className="bg-background/80 shadow-none border-border/30">
          <CardHeader className="py-3 px-4 flex flex-row items-center justify-between space-y-0">
            <CardTitle className="text-sm font-bold text-primary">
              {step.title}
            </CardTitle>
            <Badge className="bg-primary/10 text-primary border-none text-[10px]">Step {step.number}</Badge>
          </CardHeader>
          <CardContent className="py-3 px-4 space-y-3">
            <div className="p-3 bg-muted/40 rounded-lg font-mono text-xs overflow-x-auto space-y-2">
              <div className="text-muted-foreground italic border-b border-border/40 pb-1 mb-1 text-[10px]">Formula:</div>
              <div className="text-foreground font-bold">{step.formula}</div>
              <div className="text-muted-foreground italic border-b border-border/40 pb-1 mb-1 mt-2 text-[10px]">Substitution:</div>
              <div className="text-blue-600 dark:text-blue-400">{step.substitution}</div>
              <div className="text-muted-foreground italic border-b border-border/40 pb-1 mb-1 mt-2 text-[10px]">Result:</div>
              <div className="text-emerald-600 dark:text-emerald-400 font-bold text-sm">{step.result}</div>
            </div>
            <p className="text-[11px] text-muted-foreground italic">
              {step.description}
            </p>
          </CardContent>
        </Card>
      ))}
    </div>
  );
}
