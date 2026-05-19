import { useState, useEffect, Fragment } from 'react';
import * as XLSX from 'xlsx';
import { useSearchParams } from 'react-router-dom';
import { ReportProps } from '@/types/reports';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { GlassCard } from '@/components/ui/glass-card';
import { DateRange } from 'react-day-picker';
import { Loader2, ArrowLeft, ArrowRight, Plus, RefreshCw, ChevronsUpDown } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Checkbox } from '@/components/ui/checkbox';
import { Popover, PopoverContent, PopoverTrigger } from '@/components/ui/popover';
import { ScrollArea } from '@/components/ui/scroll-area';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { MajorDetentionForm } from '@/components/reports/forms/MajorDetentionForm';
import {
  BarChart,
  Bar,
  XAxis,
  YAxis,
  CartesianGrid,
  Tooltip,
  Legend,
  ResponsiveContainer,
  LabelList
} from 'recharts';

// --- Types ---
interface MetricPair {
  today: number;
  upToDate: number;
}

interface ShiftMetrics {
  production: number;
  efficiency: number;
  lossEfficiency: number;
  totalEfficiency: number;
  rpm?: number;
}

interface DetentionMetric {
  reason: string;
  today: string;
  upToDate: string;
  excludeFromTotal?: boolean;
}

interface SortProductionItem {
  sortName: string;
  avgSpeed: number;
  todayMeters: number;
  upToDateMeters: number;
  avgEfficiency: number;
}

interface SortLoomMetric {
  sortName: string;
  loomNo: string;
  loomType: string;
  rpm: number;
  meter: number;
  efficiency: number;
}

interface LoomDetailItem {
  loomNo: string;
  varietyPickA: string;
  meterA: number;
  effA: number;
  varietyPickB: string;
  meterB: number;
  effB: number;
  varietyPickC: string;
  meterC: number;
  effC: number;
  avgMeter: number;
  avgEff: number;
}

interface GroupProductionDto {
  groupId: number;
  groupName: string;
  loomRanges: string;
  shiftA: ShiftMetrics;
  shiftB: ShiftMetrics;
  shiftC: ShiftMetrics;
  totalMeters: MetricPair;
  averageEfficiency: MetricPair;
  avgEPI: MetricPair;
  avgPick: MetricPair;
  avgRPM: MetricPair;
  detentions: DetentionMetric[];
  sortProduction: SortProductionItem[];
  loomDetails: LoomDetailItem[];
}

interface ShiftSummary {
  shift: string;
  production: MetricPair;
  efficiency: MetricPair;
}

interface PlantAvg {
  avgPick: MetricPair;
  avgEPI: MetricPair;
  avgRPM: MetricPair;
  totalPick: MetricPair;
}

interface GroupWiseReportData {
  groups: GroupProductionDto[];
  shiftSummary: ShiftSummary[];
  plantAvg: PlantAvg;
  majorDetentions: DetentionMetric[];
  sortLoomDetails: SortLoomMetric[];
  remarks?: string;
  plantUnitToday?: number;
  plantUnitUpToDate?: number;
}

interface EShedJacquardFilterOptions {
  frames: string[];
}

const MIN_CHART_WIDTH = 800;

export default function EShedJacquardReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<GroupWiseReportData | null>(null);
  const [loading, setLoading] = useState(true);
  const [date, setDate] = useState<Date>(propDate || subDays(new Date(), 1));
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });
  // Filters
  const [shift, setShift] = useState<string>(propShift || 'All');

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);
  const [searchParams, setSearchParams] = useSearchParams();
  const selectedGroupName = searchParams.get('group');
  const setSelectedGroupName = (name: string | null) => {
    const newParams = new URLSearchParams(searchParams);
    if (name) newParams.set('group', name);
    else newParams.delete('group');
    setSearchParams(newParams);
  };

  const initialFrameSelection = (searchParams.get('frames') || searchParams.get('frame') || '')
    .split(',')
    .map(frame => frame.trim())
    .filter(Boolean);
  const initialLoomNoSelection = (searchParams.get('loomNos') || searchParams.get('loomNo') || '')
    .split(',')
    .map(loomNo => loomNo.trim())
    .filter(Boolean);
  const [selectedFrames, setSelectedFrames] = useState<string[]>(initialFrameSelection);
  const [frameSearch, setFrameSearch] = useState('');
  const [selectedLoomNos, setSelectedLoomNos] = useState<string[]>(initialLoomNoSelection);
  const [loomNoSearch, setLoomNoSearch] = useState('');
  const [sortFilter, setSortFilter] = useState(searchParams.get('sort') || '');
  const [availableFrames, setAvailableFrames] = useState<string[]>([]);
  const [availableLoomNos, setAvailableLoomNos] = useState<string[]>([]);
  const [availableSorts, setAvailableSorts] = useState<string[]>([]);
  const [loadingFilterOptions, setLoadingFilterOptions] = useState(true);
  const [filterOptionsInitialized, setFilterOptionsInitialized] = useState(false);

  useEffect(() => {
    const newParams = new URLSearchParams(searchParams);
    const shouldApplyFrameFilter =
      selectedFrames.length > 0 &&
      availableFrames.length > 0 &&
      selectedFrames.length < availableFrames.length;

    if (shouldApplyFrameFilter) newParams.set('frames', selectedFrames.join(','));
    else newParams.delete('frames');

    newParams.delete('frame');
    const shouldApplyLoomNoFilter =
      selectedLoomNos.length > 0 &&
      availableLoomNos.length > 0 &&
      selectedLoomNos.length < availableLoomNos.length;

    if (shouldApplyLoomNoFilter) newParams.set('loomNos', selectedLoomNos.join(','));
    else newParams.delete('loomNos');

    newParams.delete('loomNo');
    if (sortFilter) newParams.set('sort', sortFilter); else newParams.delete('sort');
    setSearchParams(newParams, { replace: true });
  }, [selectedFrames, availableFrames, selectedLoomNos, availableLoomNos, sortFilter]);

  const [isAddOpen, setIsAddOpen] = useState(false);
  const [isDetentionOpen, setIsDetentionOpen] = useState(false);
  const [remarksEditing, setRemarksEditing] = useState(false);
  const [remarksDraft, setRemarksDraft] = useState('');
  const [plantEditing, setPlantEditing] = useState(false);
  const [plantTodayDraft, setPlantTodayDraft] = useState<number>(0);
  const [plantUpToDateDraft, setPlantUpToDateDraft] = useState<number>(0);

  const [comparisonSorts, setComparisonSorts] = useState<string[]>([]);
  const [comparisonGroups, setComparisonGroups] = useState<string[]>([]);
  const [comparisonSearch, setComparisonSearch] = useState('');
  const [comparisonPage, setComparisonPage] = useState(1);
  const [comparisonPageSize, setComparisonPageSize] = useState(20);

  const [availableGroups, setAvailableGroups] = useState<{ groupId: number; groupName: string }[]>([]);
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);

  useEffect(() => {
    const fetchGroups = async () => {
      try {
        const res = await api.get('/api/LoomGroups');
        if (res.ok) {
          const json = await res.json();
          setAvailableGroups(json);
        }
      } catch (err) {
        console.error('Failed to fetch groups', err);
      }
    };
    fetchGroups();
  }, []);

  useEffect(() => {
    const fetchFilterOptions = async () => {
      setLoadingFilterOptions(true);
      try {
        const res = await api.get('/api/Reports/e-shed-jacquard/filter-options');
        if (!res.ok) throw new Error('Failed to fetch filter options');

        const json: EShedJacquardFilterOptions = await res.json();
        const frames = json.frames || [];
        const loomRes = await api.get('/api/LoomMaster');
        const loomJson = loomRes.ok ? await loomRes.json() : [];
        const loomNos = Array.isArray(loomJson)
          ? loomJson
              .map((l: any) => String(l.loomNo))
              .filter(Boolean)
              .sort((a: string, b: string) => parseInt(a, 10) - parseInt(b, 10))
          : [];
        const sortRes = await api.get('/api/SortMaster');
        const sortJson = sortRes.ok ? await sortRes.json() : [];
        const sorts = Array.isArray(sortJson)
          ? Array.from(
              new Set(
                sortJson
                  .map((item: { sortNo?: string }) => item.sortNo?.trim())
                  .filter((sortNo: string | undefined): sortNo is string => !!sortNo)
              )
            ).sort((a, b) => a.localeCompare(b))
          : [];

        setAvailableFrames(frames);
        setAvailableLoomNos(loomNos);
        setAvailableSorts(sorts);

        if (!filterOptionsInitialized) {
          setSelectedFrames(initialFrameSelection.length > 0 ? initialFrameSelection.filter(frame => frames.includes(frame)) : frames);
          setSelectedLoomNos(initialLoomNoSelection.length > 0 ? initialLoomNoSelection.filter(loomNo => loomNos.includes(loomNo)) : loomNos);
          setFilterOptionsInitialized(true);
        } else {
          setSelectedFrames(current => current.filter(frame => frames.includes(frame)));
          setSelectedLoomNos(current => {
            const validSelection = current.filter(loomNo => loomNos.includes(loomNo));
            return validSelection.length > 0 ? validSelection : loomNos;
          });
        }
        if (sortFilter && !sorts.includes(sortFilter)) {
          setSortFilter('');
        }
      } catch (error) {
        console.error('Failed to fetch E-Shed filter options', error);
        toast.error('Failed to load filter options');
      } finally {
        setLoadingFilterOptions(false);
      }
    };

    fetchFilterOptions();
  }, []);

  const toggleFrame = (frame: string) => {
    setSelectedFrames(current =>
      current.includes(frame)
        ? current.filter(item => item !== frame)
        : [...current, frame]
    );
  };

  const getFrameFilterLabel = () => {
    if (loadingFilterOptions) return 'Loading Frames...';
    if (availableFrames.length === 0) return 'All Frames';
    if (selectedFrames.length === availableFrames.length) return 'All Frames';
    return `${selectedFrames.length} Frames Selected`;
  };

  const toggleLoomNo = (loomNo: string) => {
    setSelectedLoomNos(current =>
      current.includes(loomNo)
        ? current.filter(l => l !== loomNo)
        : [...current, loomNo]
    );
  };

  const getLoomNoFilterLabel = () => {
    if (availableLoomNos.length === 0) return 'All Loom Nos';
    if (selectedLoomNos.length === availableLoomNos.length) return 'All Loom Nos';
    return `${selectedLoomNos.length} Looms Selected`;
  };
  
  const fetchData = async () => {
    setLoading(true);
    try {
      const params = new URLSearchParams();

      if (filterMode === 'current') {
        params.set('date', format(date, 'yyyy-MM-dd'));
      } else if (filterMode === 'month') {
        params.set('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.set('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterMode === 'custom' && dateRange?.from) {
        params.set('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        params.set('endDate', format(dateRange.to, 'yyyy-MM-dd'));
      }

      if (shift && shift !== 'All') {
        params.set('shift', shift);
      }
      if (availableFrames.length > 0 && selectedFrames.length > 0 && selectedFrames.length < availableFrames.length) {
        params.set('frames', selectedFrames.join(','));
      }
      if (availableLoomNos.length > 0 &&
          selectedLoomNos.length > 0 &&
          selectedLoomNos.length < availableLoomNos.length) {
        params.set('loomNos', selectedLoomNos.join(','));
      }
      if (sortFilter) params.set('sort', sortFilter);
      if (selectedGroupIds.length > 0) {
        params.set('groupIds', selectedGroupIds.join(','));
      }

      const url = `/api/Reports/e-shed-jacquard?${params.toString()}`;
      const res = await api.get(url);
      if (res.ok) {
        const json = await res.json();
        setData(json);
        setRemarksDraft(json.remarks || '');
        setPlantTodayDraft(json.plantUnitToday || 0);
        setPlantUpToDateDraft(json.plantUnitUpToDate || 0);
      }
    } catch (error) {
      console.error("Failed to fetch report data", error);
      toast.error("Failed to load report data");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [date, filterMode, dateRange, shift, selectedFrames, selectedLoomNos, sortFilter, availableFrames, availableLoomNos, selectedGroupIds]);

  const saveRemarks = async () => {
    try {
      const res = await api.post('/api/Reports/additional-info', {
        date: format(date, 'yyyy-MM-dd'),
        remarks: remarksDraft,
        plantUnitToday: data?.plantUnitToday ?? 0,
        plantUnitUpToDate: data?.plantUnitUpToDate ?? 0,
      });
      if (res.ok) {
        toast.success('Remarks saved');
        setRemarksEditing(false);
        if (data) {
          setData({ ...data, remarks: remarksDraft });
        }
      }
      else toast.error('Failed to save remarks');
    } catch { toast.error('Error saving remarks'); }
  };

  const savePlantUnits = async () => {
    try {
      const res = await api.post('/api/Reports/additional-info', {
        date: format(date, 'yyyy-MM-dd'),
        remarks: data?.remarks ?? '',
        plantUnitToday: plantTodayDraft,
        plantUnitUpToDate: plantUpToDateDraft,
      });
      if (res.ok) {
        toast.success('Plant units saved');
        setPlantEditing(false);
        if (data) {
          setData({
            ...data,
            plantUnitToday: plantTodayDraft,
            plantUnitUpToDate: plantUpToDateDraft
          });
        }
      }
      else toast.error('Failed to save plant units');
    } catch { toast.error('Error saving plant units'); }
  };

  const handleExport = () => {
    if (!data) return;

    const wb = XLSX.utils.book_new();
    const rows: any[][] = [];

    // --- Title ---
    rows.push(['E-SHED & JACQUARD PRODUCTION REPORT']);
    rows.push(['Date:', format(date, 'MMM d, yyyy')]);
    rows.push(['Shift:', shift]);
    rows.push([]); // Spacer

    // --- Plant-wide Summary Overview ---
    rows.push(['PLANT-WIDE SUMMARY OVERVIEW']);
    rows.push(['Shift', 'Today\'s Prod', 'Upto Date Prod', 'Today\'s Effi', 'Upto Dt Effi']);
    data.shiftSummary.forEach(s => {
      rows.push([
        s.shift,
        s.production.today,
        s.production.upToDate,
        s.efficiency.today,
        s.efficiency.upToDate
      ]);
    });
    const totalTodayProd = data.shiftSummary.reduce((acc, s) => acc + s.production.today, 0);
    const totalMtdProd = data.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0);
    const avgTodayEff = data.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data.shiftSummary.length || 1);
    const avgMtdEff = data.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data.shiftSummary.length || 1);
    rows.push(['Total', totalTodayProd, totalMtdProd, avgTodayEff.toFixed(2), avgMtdEff.toFixed(2)]);
    rows.push([]); // Spacer

    // --- Plant Averages ---
    rows.push(['PLANT AVERAGES']);
    rows.push(['Parameter', 'Today\'s', 'Upto Date']);
    rows.push(['Avg Pick', data.plantAvg.avgPick.today, data.plantAvg.avgPick.upToDate]);
    rows.push(['Avg EPI', data.plantAvg.avgEPI.today, data.plantAvg.avgEPI.upToDate]);
    rows.push(['Avg RPM', data.plantAvg.avgRPM.today, data.plantAvg.avgRPM.upToDate]);
    rows.push(['Total Pick', data.plantAvg.totalPick.today, data.plantAvg.totalPick.upToDate]);
    rows.push([]); // Spacer

    // --- Major Detentions (Global) ---
    const globalDetentions = getGlobalDetentions();
    if (globalDetentions.length > 0) {
      rows.push(['GLOBAL MAJOR DETENTIONS']);
      rows.push(['Reason', 'Today (Time)', 'Upto Date (Time)']);
      globalDetentions.filter(m => !m.excludeFromTotal).forEach(m => {
        rows.push([m.reason, formatMinsToTime(m.today), formatMinsToTime(m.upToDate)]);
      });
      const totalDetToday = globalDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (curr.today || 0), 0);
      const totalDetMtd = globalDetentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (curr.upToDate || 0), 0);
      rows.push(['Total', formatMinsToTime(totalDetToday), formatMinsToTime(totalDetMtd)]);
      
      globalDetentions.filter(m => m.excludeFromTotal).forEach(m => {
        rows.push([m.reason + ' (Excluded)', m.today, m.upToDate]);
      });
      rows.push([]); // Spacer
    }

    // --- Group Detailed Reports ---
    const groupsToExport = selectedGroupName === 'all' || !selectedGroupName 
      ? filteredGroups 
      : filteredGroups.filter(g => g.groupName === selectedGroupName);

    groupsToExport.forEach(group => {
      rows.push([`── ${group.groupName.toUpperCase()} (${group.loomRanges}) ──`]);
      
      // Shift Breakdown
      rows.push(['Shift Breakdown']);
      rows.push(['', 'Shift A', 'Shift B', 'Shift C']);
      rows.push(['Production', group.shiftA.production, group.shiftB.production, group.shiftC.production]);
      rows.push(['Efficiency', group.shiftA.efficiency, group.shiftB.efficiency, group.shiftC.efficiency]);
      rows.push(['Loss Eff', group.shiftA.lossEfficiency, group.shiftB.lossEfficiency, group.shiftC.lossEfficiency]);
      rows.push(['Total Eff', group.shiftA.totalEfficiency, group.shiftB.totalEfficiency, group.shiftC.totalEfficiency]);
      rows.push([]);

      // Group Metrics
      rows.push(['Group Metrics']);
      rows.push(['Metric', 'Today', 'Upto Date']);
      rows.push(['Total Meter', group.totalMeters.today, group.totalMeters.upToDate]);
      rows.push(['Avg Effi', group.averageEfficiency.today, group.averageEfficiency.upToDate]);
      rows.push(['Avg EPI', group.avgEPI.today, group.avgEPI.upToDate]);
      rows.push(['Avg Pick', group.avgPick.today, group.avgPick.upToDate]);
      rows.push(['Avg RPM', group.avgRPM.today, group.avgRPM.upToDate]);
      rows.push([]);

      // Sort Wise Production
      if (group.sortProduction && group.sortProduction.length > 0) {
        rows.push(['Sort Wise Production']);
        rows.push(['Sort Name', 'Avg Speed', 'Today\'s Meter', 'Upto Date']);
        group.sortProduction.forEach(s => {
          rows.push([s.sortName, s.avgSpeed, s.todayMeters, s.upToDateMeters]);
        });
        const totalSortToday = group.sortProduction.reduce((acc, s) => acc + s.todayMeters, 0);
        const totalSortMtd = group.sortProduction.reduce((acc, s) => acc + s.upToDateMeters, 0);
        rows.push(['Total', '', totalSortToday, totalSortMtd]);
        rows.push([]);
      }

      // Group Detentions
      if (group.detentions && group.detentions.length > 0) {
        rows.push(['Group Major Detentions']);
        rows.push(['Reason', 'Today', 'Upto Date']);
        group.detentions.filter(d => !d.excludeFromTotal).forEach(d => {
          rows.push([d.reason, formatMinsToTime(d.today), formatMinsToTime(d.upToDate)]);
        });
        const totalGrpDetToday = group.detentions.filter(d => !d.excludeFromTotal).reduce((acc, curr) => acc + parseInt(curr.today || "0", 10), 0);
        const totalGrpDetMtd = group.detentions.filter(d => !d.excludeFromTotal).reduce((acc, curr) => acc + parseInt(curr.upToDate || "0", 10), 0);
        rows.push(['Total', formatMinsToTime(totalGrpDetToday), formatMinsToTime(totalGrpDetMtd)]);
        rows.push([]);
      }

      // Machine Wise Details
      if (group.loomDetails && group.loomDetails.length > 0) {
        rows.push([`Machine Wise Details (RPM: A-${group.shiftA.rpm} | B-${group.shiftB.rpm} | C-${group.shiftC.rpm})`]);
        rows.push([
          'Loom', 
          'Shift A Var/Pick', 'Shift A Mtr', 'Shift A Eff',
          'Shift B Var/Pick', 'Shift B Mtr', 'Shift B Eff',
          'Shift C Var/Pick', 'Shift C Mtr', 'Shift C Eff',
          'Avg Mtr', 'Avg Eff'
        ]);
        [...(group.loomDetails || [])].sort((a, b) => (parseInt(a.loomNo) || 0) - (parseInt(b.loomNo) || 0)).forEach(l => {
          rows.push([
            l.loomNo,
            l.varietyPickA, l.meterA, l.effA,
            l.varietyPickB, l.meterB, l.effB,
            l.varietyPickC, l.meterC, l.effC,
            l.avgMeter, l.avgEff
          ]);
        });
        rows.push([]);
      }
      
      rows.push([]); // Extra spacer between groups
    });

    const ws = XLSX.utils.aoa_to_sheet(rows);
    
    // Auto-size columns (rough estimate)
    const colWidths = [
      { wch: 30 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, 
      { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }, 
      { wch: 15 }, { wch: 15 }, { wch: 15 }, { wch: 15 }
    ];
    ws['!cols'] = colWidths;

    XLSX.utils.book_append_sheet(wb, ws, 'Report');
    XLSX.writeFile(wb, `eshed-jacquard-report-${format(date, 'yyyy-MM-dd')}.xlsx`);
  };

  const handlePrint = () => handlePrintReport({
    title: selectedGroupName && selectedGroupName !== 'all' ? `${selectedGroupName} Production Report` : 'E-Shed & Jacquard Production',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: shift !== 'All' ? { Shift: shift } : undefined
  });

  const formatMinsToTime = (mins: string | number) => {
    const totalMins = typeof mins === 'string' ? parseInt(mins, 10) : mins;
    if (isNaN(totalMins)) return mins;
    const h = Math.floor(totalMins / 60);
    const m = totalMins % 60;
    return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
  };

  const getGlobalDetentions = () => {
    if (!data?.groups) return [];
    const aggregated: Record<string, { today: number; upToDate: number; excludeFromTotal: boolean }> = {};
    
    data.groups.forEach(group => {
      group.detentions?.forEach(d => {
        if (!aggregated[d.reason]) {
          aggregated[d.reason] = { today: 0, upToDate: 0, excludeFromTotal: !!d.excludeFromTotal };
        }
        aggregated[d.reason].today += parseInt(d.today || "0", 10);
        aggregated[d.reason].upToDate += parseInt(d.upToDate || "0", 10);
      });
    });
    
    return Object.entries(aggregated).map(([reason, vals]) => ({
      reason,
      today: vals.today,
      upToDate: vals.upToDate,
      excludeFromTotal: vals.excludeFromTotal
    }));
  };

  const filteredGroups = data?.groups || [];

  return (
    <ReportContainer
      title="E-Shed & Jacquard Report"
      description={`Production summary by Loom Type • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : 'Custom Selection'}`}
      onExport={handleExport}
      onPrint={handlePrint}
    >
      <div className="mb-6">
        <ReportFilterBar
          filterMode={filterMode}
          onFilterModeChange={isPrintHub ? undefined : setFilterMode}
          date={date}
          onDateChange={setDate}
          dateRange={dateRange}
          onDateRangeChange={setDateRange}
          shift={shift}
          onShiftChange={setShift}
          onRefresh={fetchData}
          loading={loading}
          showShift={!isPrintHub}
          showSearch={false}
          showMultiGroup={!isPrintHub}
          groupIds={selectedGroupIds}
          onGroupIdsChange={setSelectedGroupIds}
          availableGroups={availableGroups}
          extraFilters={!isPrintHub ? (
            <div className="flex gap-2">
              {(loadingFilterOptions || availableFrames.length > 0) && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 min-w-[160px] justify-between"
                      disabled={loadingFilterOptions}
                    >
                      <span>{getFrameFilterLabel()}</span>
                      {loadingFilterOptions ? <Loader2 className="ml-2 h-4 w-4 animate-spin" /> : <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[240px] p-2" align="start">
                    <input
                      placeholder="Search frame..."
                      className="w-full mb-2 px-2 py-1 text-sm border rounded"
                      value={frameSearch}
                      onChange={e => setFrameSearch(e.target.value)}
                    />
                    <div className="mb-2 flex items-center justify-between gap-2 px-1">
                      <span className="text-xs font-medium text-muted-foreground">Frame No.</span>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => setSelectedFrames(availableFrames)}
                        >
                          Select All
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => setSelectedFrames([])}
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                    <ScrollArea className="h-[220px]">
                      <div className="space-y-1">
                        {availableFrames
                          .filter(f => f.toLowerCase().includes(frameSearch.toLowerCase()))
                          .map(frame => (
                          <label
                            key={frame}
                            className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                          >
                            <Checkbox
                              checked={selectedFrames.includes(frame)}
                              onCheckedChange={() => toggleFrame(frame)}
                            />
                            <span>{frame}</span>
                          </label>
                        ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>
              )}
              {(loadingFilterOptions || availableLoomNos.length > 0) && (
                <Popover>
                  <PopoverTrigger asChild>
                    <Button
                      variant="outline"
                      size="sm"
                      className="h-9 min-w-[160px] justify-between"
                      disabled={loadingFilterOptions}
                    >
                      <span>{getLoomNoFilterLabel()}</span>
                      {loadingFilterOptions ? <Loader2 className="ml-2 h-4 w-4 animate-spin" /> : <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />}
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[220px] p-2" align="start">
                    <input
                      placeholder="Search loom no..."
                      className="w-full mb-2 px-2 py-1 text-sm border rounded-md bg-background"
                      value={loomNoSearch}
                      onChange={e => setLoomNoSearch(e.target.value)}
                    />
                    <div className="mb-2 flex items-center justify-between px-1">
                      <span className="text-xs font-medium text-muted-foreground">
                        Loom No.
                      </span>
                      <div className="flex gap-1">
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => setSelectedLoomNos(availableLoomNos)}
                        >
                          All
                        </Button>
                        <Button
                          variant="ghost"
                          size="sm"
                          className="h-6 px-2 text-xs"
                          onClick={() => setSelectedLoomNos([])}
                        >
                          Clear
                        </Button>
                      </div>
                    </div>
                    <ScrollArea className="h-[200px]">
                      <div className="space-y-1">
                        {availableLoomNos
                          .filter(l => l.includes(loomNoSearch))
                          .map(loomNo => (
                            <label
                              key={loomNo}
                              className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent"
                            >
                              <Checkbox
                                checked={selectedLoomNos.includes(loomNo)}
                                onCheckedChange={() => toggleLoomNo(loomNo)}
                              />
                              <span>{loomNo}</span>
                            </label>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>
              )}
              {(loadingFilterOptions || availableSorts.length > 0) && (
                <Select
                  value={sortFilter || 'All'}
                  onValueChange={(value) => setSortFilter(value === 'All' ? '' : value)}
                  disabled={loadingFilterOptions}
                >
                  <SelectTrigger className="h-9 w-[160px]">
                    <SelectValue placeholder={loadingFilterOptions ? 'Loading Sort Nos...' : 'All Sort Nos'} />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="All">All Sort Nos</SelectItem>
                    {availableSorts.map(sortNo => (
                      <SelectItem key={sortNo} value={sortNo}>
                        {sortNo}
                      </SelectItem>
                    ))}
                  </SelectContent>
                </Select>
              )}
            </div>
          ) : null}
        />
      </div>

      <div className="space-y-8 no-print">
        {data?.shiftSummary && data.shiftSummary.length > 0 && (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 mb-6">
            <div className="lg:col-span-12 xl:col-span-5 border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col">
              <div className="bg-gradient-to-r from-muted/50 to-muted/10 border-b border-border/50 px-3 py-2 flex justify-between items-center">
                <span className="font-bold text-xs tracking-tight text-foreground uppercase">Shift Summary</span>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="bg-muted/10 border-b border-border/40">
                      <th className="px-2 py-1.5 text-left w-10 font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Shift</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today's<br />Prod</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date<br />Prod</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today's<br />Effi</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date<br />Effi</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20">
                    {data.shiftSummary.map(s => (
                      <tr key={s.shift} className="hover:bg-muted/5 transition-colors">
                        <td className="px-2 py-2 font-bold text-foreground bg-muted/5 text-center">{s.shift}</td>
                        <td className="px-2 py-2 text-right font-mono text-emerald-600 dark:text-emerald-500 font-medium">{s.production.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="px-2 py-2 text-right font-mono text-muted-foreground">{s.production.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                        <td className="px-2 py-2 text-right font-mono text-blue-600 dark:text-blue-400 font-bold">{s.efficiency.today.toFixed(2)}</td>
                        <td className="px-2 py-2 text-right font-mono text-muted-foreground">{s.efficiency.upToDate.toFixed(2)}</td>
                      </tr>
                    ))}
                    <tr className="bg-muted/10 font-bold border-t-2 border-border/30">
                      <td className="px-2 py-2 text-foreground text-center">Total</td>
                      <td className="px-2 py-2 text-right font-mono text-emerald-600 dark:text-emerald-500">{(data.shiftSummary.reduce((acc, s) => acc + s.production.today, 0)).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      <td className="px-2 py-2 text-right font-mono text-foreground">{(data.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0)).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      <td className="px-2 py-2 text-right font-mono text-blue-600 dark:text-blue-400">{(data.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data.shiftSummary.length || 1)).toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-foreground">{(data.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data.shiftSummary.length || 1)).toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 xl:col-span-4 border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300 flex flex-col">
              <div className="bg-gradient-to-r from-muted/50 to-muted/10 border-b border-border/50 px-3 py-2 flex justify-between items-center">
                <span className="font-bold text-xs tracking-tight text-foreground uppercase">Plant Averages</span>
              </div>
              <div className="overflow-x-auto flex-1">
                <table className="w-full text-[11px] sm:text-xs">
                  <thead>
                    <tr className="bg-muted/10 border-b border-border/40">
                      <th className="px-2 py-1.5 text-left font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Parameter</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Today</th>
                      <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">Upto Date</th>
                    </tr>
                  </thead>
                  <tbody className="divide-y divide-border/20">
                    <tr className="hover:bg-muted/5 transition-colors">
                      <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg Pick</td>
                      <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg?.avgPick.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg?.avgPick.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr className="hover:bg-muted/5 transition-colors">
                      <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg EPI</td>
                      <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg?.avgEPI.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg?.avgEPI.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr className="hover:bg-muted/5 transition-colors">
                      <td className="px-3 py-2 font-bold text-foreground bg-muted/5 border-r border-border/20">Avg RPM</td>
                      <td className="px-2 py-2 text-right font-mono font-medium">{data?.plantAvg?.avgRPM.today.toFixed(2)}</td>
                      <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantAvg?.avgRPM.upToDate.toFixed(2)}</td>
                    </tr>
                    <tr className="bg-muted/10 border-t-2 border-border/30">
                      <td className="px-3 py-2 font-bold text-foreground border-r border-border/30">Total Pick</td>
                      <td className="px-2 py-2 text-right font-mono font-bold text-primary">{data?.plantAvg?.totalPick.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                      <td className="px-2 py-2 text-right font-mono font-medium text-muted-foreground">{data?.plantAvg?.totalPick.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>

            <div className="lg:col-span-6 xl:col-span-3 flex flex-col gap-4">
              <div className="border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
                <div className="overflow-x-auto">
                  <table className="w-full text-[11px] sm:text-xs">
                    <thead>
                      <tr className="bg-muted/10 border-b border-border/40">
                        <th className="px-2 py-1.5 text-left font-bold text-muted-foreground uppercase tracking-wider text-[10px]">UNITS</th>
                        <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">TDSY</th>
                        <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase tracking-wider text-[10px]">UPDT</th>
                        <th className="px-2 py-1.5 text-right w-10">
                          {!plantEditing && (
                            <button onClick={() => { setPlantTodayDraft(data?.plantUnitToday ?? 0); setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); setPlantEditing(true); }}
                              className="text-primary hover:underline text-[10px] font-medium">Edit</button>
                          )}
                        </th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                      {plantEditing ? (
                        <>
                          <tr className="bg-muted/5">
                            <td className="px-2 py-2 font-bold text-foreground">WVG PLANT</td>
                            <td className="px-1 py-1">
                              <input type="number" value={plantTodayDraft}
                                onChange={e => setPlantTodayDraft(parseFloat(e.target.value) || 0)}
                                className="w-full text-right border border-border/60 rounded px-1 min-w-[60px] py-1 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-primary/50" />
                            </td>
                            <td className="px-1 py-1">
                              <input type="number" value={plantUpToDateDraft}
                                onChange={e => setPlantUpToDateDraft(parseFloat(e.target.value) || 0)}
                                className="w-full text-right border border-border/60 rounded px-1 min-w-[60px] py-1 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-primary/50" />
                            </td>
                            <td></td>
                          </tr>
                          <tr>
                            <td colSpan={4} className="px-2 py-2 border-t border-border/40">
                              <div className="flex gap-2 justify-end">
                                <Button variant="outline" size="sm" onClick={() => setPlantEditing(false)} className="h-6 text-[10px] px-2">Cancel</Button>
                                <Button size="sm" onClick={savePlantUnits} className="h-6 text-[10px] px-2">Save</Button>
                              </div>
                            </td>
                          </tr>
                        </>
                      ) : (
                        <tr className="hover:bg-muted/5 transition-colors cursor-pointer"
                          onClick={() => { setPlantTodayDraft(data?.plantUnitToday ?? 0); setPlantUpToDateDraft(data?.plantUnitUpToDate ?? 0); setPlantEditing(true); }}>
                          <td className="px-2 py-2 font-bold text-foreground">WVG PLANT</td>
                          <td className="px-2 py-2 text-right font-mono font-bold text-blue-600 dark:text-blue-400">{data?.plantUnitToday?.toLocaleString() || '0'}</td>
                          <td className="px-2 py-2 text-right font-mono text-muted-foreground">{data?.plantUnitUpToDate?.toLocaleString() || '0'}</td>
                          <td></td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>
              
              {/* Remarks Section */}
              <div className="border border-border/50 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-all duration-300">
                <div className="bg-muted/10 border-b border-border/40 px-3 py-1.5 flex justify-between items-center">
                  <span className="text-[10px] font-bold text-muted-foreground uppercase tracking-wider">Remarks</span>
                  {!remarksEditing && (
                    <button onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}
                      className="text-primary hover:underline text-[10px] font-medium">Edit</button>
                  )}
                </div>
                <div className="p-3">
                  {remarksEditing ? (
                    <div className="flex flex-col gap-2">
                      <textarea
                        autoFocus
                        rows={2}
                        value={remarksDraft}
                        onChange={e => setRemarksDraft(e.target.value)}
                        className="w-full border border-border/60 rounded-md p-2 text-xs bg-background focus:outline-none focus:ring-2 focus:ring-primary/50"
                        placeholder="Enter remarks..."
                      />
                      <div className="flex gap-2 justify-end">
                        <Button variant="outline" size="sm" onClick={() => setRemarksEditing(false)} className="h-6 text-[10px] px-2">Cancel</Button>
                        <Button size="sm" onClick={saveRemarks} className="h-6 text-[10px] px-2">Save</Button>
                      </div>
                    </div>
                  ) : (
                    <p className="text-xs text-muted-foreground cursor-pointer hover:text-foreground transition-colors min-h-[2.5rem]" onClick={() => { setRemarksDraft(data?.remarks || ''); setRemarksEditing(true); }}>
                      {data?.remarks || 'Click to add remarks for this shift...'}
                    </p>
                  )}
                </div>
              </div>

              <div className="border border-rose-200/60 dark:border-rose-900/40 rounded-xl overflow-hidden bg-card shadow-sm hover:shadow-md transition-shadow duration-300">
                <div
                  className="bg-rose-500/10 dark:bg-rose-500/5 px-3 py-2 border-b border-rose-200/60 dark:border-rose-900/40 flex items-center justify-between"
                >
                  <div className="flex items-center gap-2">
                    <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Major Detentions</span>
                    <span className="text-[9px] text-rose-400 font-medium">(Min.)</span>
                  </div>
                  <Plus className="h-3.5 w-3.5 text-rose-500 cursor-pointer hover:scale-110 transition-transform" onClick={() => setIsDetentionOpen(true)} />
                </div>
                <div className="max-h-[180px] overflow-y-auto custom-scrollbar">
                  <table className="w-full text-[10px] border-collapse">
                    <thead>
                      <tr className="bg-muted/5 border-b border-border/10">
                        <th className="px-2 py-1.5 text-left font-bold text-muted-foreground uppercase text-[9px]">Reason</th>
                        <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase text-[9px]">Today</th>
                        <th className="px-2 py-1.5 text-right font-bold text-muted-foreground uppercase text-[9px]">Upto Date</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-border/20">
                      {getGlobalDetentions().length > 0 ? (
                        <>
                          {getGlobalDetentions().filter(d => !d.excludeFromTotal).map((m, i) => (
                            <tr key={i} className="hover:bg-rose-50/30 dark:hover:bg-rose-900/10 transition-colors">
                              <td className="px-2 py-1.5 font-medium text-foreground truncate max-w-[120px] uppercase text-[9px]">{m.reason}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-rose-600 dark:text-rose-400 font-bold">{formatMinsToTime(m.today)}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-muted-foreground">{formatMinsToTime(m.upToDate)}</td>
                            </tr>
                          ))}
                          <tr className="bg-rose-50/50 dark:bg-rose-950/20 font-bold border-t border-rose-200/50">
                            <td className="px-2 py-1.5 text-[9px] uppercase text-rose-700 dark:text-rose-300">Total</td>
                            <td className="px-2 py-1.5 text-right font-mono text-rose-600 dark:text-rose-400">
                              {formatMinsToTime(getGlobalDetentions().filter(d => !d.excludeFromTotal).reduce((acc, curr) => acc + curr.today, 0))}
                            </td>
                            <td className="px-2 py-1.5 text-right font-mono text-muted-foreground">
                              {formatMinsToTime(getGlobalDetentions().filter(d => !d.excludeFromTotal).reduce((acc, curr) => acc + curr.upToDate, 0))}
                            </td>
                          </tr>
                          {getGlobalDetentions().filter(d => d.excludeFromTotal).map((m, i) => (
                            <tr key={`exc-${i}`} className="italic bg-muted/5">
                              <td className="px-2 py-1.5 text-[9px] text-muted-foreground">{m.reason}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-rose-600/70">{m.today}</td>
                              <td className="px-2 py-1.5 text-right font-mono text-muted-foreground/70">{m.upToDate}</td>
                            </tr>
                          ))}
                        </>
                      ) : (
                        <tr>
                          <td colSpan={3} className="p-4 text-center text-muted-foreground italic text-[10px]">No detentions recorded</td>
                        </tr>
                      )}
                    </tbody>
                  </table>
                </div>
              </div>

              <div
                className="group relative border border-primary/20 bg-gradient-to-br from-primary/5 to-primary/10 rounded-xl px-3 py-2 cursor-pointer hover:border-primary/40 hover:shadow-lg transition-all"
                onClick={() => window.location.href = '/reports/loom-program'}
              >
                <div className="flex justify-between items-center">
                  <h3 className="font-bold text-[11px] text-primary group-hover:underline uppercase tracking-tight">Loom Wise Report</h3>
                  <ArrowRight className="h-3 w-3 text-primary transform group-hover:translate-x-1 transition-transform" />
                </div>
              </div>
            </div>
          </div>
        )}
        {!selectedGroupName && (
          <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-6">
            <GlassCard
              className="p-5 overflow-hidden border-2 border-dashed border-blue-200 dark:border-blue-900/50 bg-blue-50/10 dark:bg-blue-900/5 shadow-sm transition-all hover:shadow-lg hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer group flex flex-col justify-between relative"
              onClick={() => setSelectedGroupName('all')}
            >
              <div className="absolute top-2 right-2 px-2 py-0.5 bg-blue-500 text-white text-[10px] font-bold rounded-full uppercase tracking-wider animate-pulse">
                Combined
              </div>
              <div>
                <div className="flex justify-between items-start mb-4">
                  <h3 className="font-bold text-xl text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">All Loom Types</h3>
                  <div className="p-2 bg-blue-100 dark:bg-blue-900/50 rounded-lg">
                    <RefreshCw className="w-5 h-5 text-blue-600 dark:text-blue-400 group-hover:rotate-180 transition-transform duration-500" />
                  </div>
                </div>

                <p className="text-sm text-slate-500 dark:text-slate-400 mb-6">
                  View a comprehensive side-by-side comparison of E-Shed, Jacquard and all other loom categories in a single dashboard.
                </p>

                <div className="grid grid-cols-2 gap-4 mb-4">
                  <div className="p-3 rounded-lg bg-blue-500/10 border border-blue-500/20">
                    <div className="text-[10px] uppercase font-bold text-blue-600 dark:text-blue-400 mb-1">Total Looms</div>
                    <div className="font-bold text-xl text-slate-800 dark:text-slate-100">
                      {filteredGroups.length} <span className="text-xs font-normal text-slate-400">Types</span>
                    </div>
                  </div>
                  <div className="p-3 rounded-lg bg-indigo-500/10 border border-indigo-500/20">
                    <div className="text-[10px] uppercase font-bold text-indigo-600 dark:text-indigo-400 mb-1">Total Meters</div>
                    <div className="font-bold text-xl text-slate-800 dark:text-slate-100">
                      {(filteredGroups.reduce((acc, g) => acc + g.totalMeters.today, 0) / 1000).toFixed(1)}k
                    </div>
                  </div>
                </div>
              </div>

              <div className="flex justify-end items-center text-sm font-bold text-blue-600 dark:text-blue-400 group-hover:underline decoration-2 underline-offset-4">
                Open Full Report <ArrowRight className="w-4 h-4 ml-1 transform group-hover:translate-x-2 transition-transform" />
              </div>
            </GlassCard>

            {filteredGroups.map((group, idx) => (
              <GlassCard
                key={idx}
                className="p-5 overflow-hidden border border-slate-300 dark:border-slate-700 shadow-sm transition-all hover:shadow-md hover:border-blue-400 dark:hover:border-blue-500 cursor-pointer group flex flex-col justify-between"
                onClick={() => setSelectedGroupName(group.groupName)}
              >
                <div>
                  <div className="flex justify-between items-start mb-4">
                    <h3 className="font-bold text-xl text-slate-800 dark:text-slate-100 group-hover:text-blue-600 dark:group-hover:text-blue-400 transition-colors">{group.groupName}</h3>
                    <span className="text-xs font-semibold px-2 py-1 bg-slate-100 dark:bg-slate-800 rounded-md text-slate-600 dark:text-slate-300 border border-slate-200 dark:border-slate-700">
                      {group.loomRanges}
                    </span>
                  </div>

                  <div className="grid grid-cols-2 gap-4 mb-4">
                    <div className="p-3 rounded-lg bg-blue-50/50 dark:bg-blue-900/20 border border-blue-100/50 dark:border-blue-800/30">
                      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Efficiency</div>
                      <div className="font-bold text-lg text-blue-700 dark:text-blue-400">
                        {group.averageEfficiency.today.toFixed(1)}% <span className="text-xs font-normal text-slate-400">/ {group.averageEfficiency.upToDate.toFixed(1)}%</span>
                      </div>
                    </div>
                    <div className="p-3 rounded-lg bg-emerald-50/50 dark:bg-emerald-900/20 border border-emerald-100/50 dark:border-emerald-800/30">
                      <div className="text-xs text-slate-500 dark:text-slate-400 mb-1">Production (m)</div>
                      <div className="font-bold text-lg text-emerald-700 dark:text-emerald-400">
                        {(group.totalMeters.today / 1000).toFixed(1)}k <span className="text-xs font-normal text-slate-400">/ {(group.totalMeters.upToDate / 1000).toFixed(1)}k</span>
                      </div>
                    </div>
                  </div>
                </div>

                <div className="flex justify-end items-center text-sm font-medium text-blue-600 dark:text-blue-400 opacity-80 group-hover:opacity-100 transition-opacity">
                  View Detailed Report <ArrowRight className="w-4 h-4 ml-1 transform group-hover:translate-x-1 transition-transform" />
                </div>
              </GlassCard>
            ))}
          </div>
        )}

        {!selectedGroupName && data && (
          <GlassCard className="p-6 border-slate-300 dark:border-slate-700 shadow-lg overflow-hidden">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center mb-6 gap-4">
              <div>
                <h3 className="text-xl font-bold text-slate-800 dark:text-slate-100 flex items-center gap-2">
                  Comparison Between Loom Types
                </h3>
                <p className="text-sm text-muted-foreground mt-1">Analyze performance of the same sorts across different loom categories</p>
              </div>
              <div className="flex flex-wrap gap-2">
                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 min-w-[140px] justify-between">
                      <span>{comparisonSorts.length === 0 ? "All Sorts" : `${comparisonSorts.length} Sorts`}</span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[200px] p-2" align="end">
                    <input
                      placeholder="Search sorts..."
                      className="w-full mb-2 px-2 py-1 text-sm border rounded"
                      value={comparisonSearch}
                      onChange={e => setComparisonSearch(e.target.value)}
                    />
                    <div className="mb-2 flex items-center justify-between px-1">
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setComparisonSorts([])}>Clear All</Button>
                    </div>
                    <ScrollArea className="h-[200px]">
                      <div className="space-y-1">
                        {Array.from(new Set(data.groups.flatMap(g => g.sortProduction.map(s => s.sortName))))
                          .filter(s => s.toLowerCase().includes(comparisonSearch.toLowerCase()))
                          .sort()
                          .map(sortName => (
                            <label key={sortName} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                              <Checkbox
                                checked={comparisonSorts.includes(sortName)}
                                onCheckedChange={(checked) => {
                                  setComparisonSorts(current => checked ? [...current, sortName] : current.filter(s => s !== sortName));
                                }}
                              />
                              <span>{sortName}</span>
                            </label>
                          ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>

                <Popover>
                  <PopoverTrigger asChild>
                    <Button variant="outline" size="sm" className="h-9 min-w-[140px] justify-between">
                      <span>{comparisonGroups.length === 0 ? "All Types" : `${comparisonGroups.length} Types`}</span>
                      <ChevronsUpDown className="ml-2 h-4 w-4 opacity-50" />
                    </Button>
                  </PopoverTrigger>
                  <PopoverContent className="w-[200px] p-2" align="end">
                    <div className="mb-2 flex items-center justify-between px-1">
                      <Button variant="ghost" size="sm" className="h-6 px-2 text-xs" onClick={() => setComparisonGroups([])}>Clear All</Button>
                    </div>
                    <ScrollArea className="h-[150px]">
                      <div className="space-y-1">
                        {data.groups.map(g => (
                          <label key={g.groupName} className="flex cursor-pointer items-center gap-2 rounded-sm px-2 py-1.5 text-sm hover:bg-accent">
                            <Checkbox
                              checked={comparisonGroups.includes(g.groupName)}
                              onCheckedChange={(checked) => {
                                setComparisonGroups(current => checked ? [...current, g.groupName] : current.filter(s => s !== g.groupName));
                              }}
                            />
                            <span>{g.groupName}</span>
                          </label>
                        ))}
                      </div>
                    </ScrollArea>
                  </PopoverContent>
                </Popover>
              </div>
            </div>

            <div className="overflow-x-auto rounded-lg border border-slate-200 dark:border-slate-800">
              <table className="w-full text-xs border-collapse">
                <thead>
                  <tr className="bg-slate-100 dark:bg-slate-900 border-b border-slate-300 dark:border-slate-800">
                    <th rowSpan={2} className="p-3 text-left font-bold uppercase tracking-wider border-r border-slate-300 dark:border-slate-800 sticky left-0 bg-slate-100 dark:bg-slate-900 z-20 w-[120px] min-w-[120px] max-w-[120px]">Sort Name</th>
                    <th rowSpan={2} className="p-3 text-left font-bold uppercase tracking-wider border-r border-slate-300 dark:border-slate-800 sticky left-[120px] bg-slate-100 dark:bg-slate-900 z-20 w-[80px] min-w-[80px] max-w-[80px]">Loom No</th>
                    {data.groups.filter(g => comparisonGroups.length === 0 || comparisonGroups.includes(g.groupName)).map(g => (
                      <th key={g.groupName} colSpan={3} className="p-2 text-center border-r border-slate-300 dark:border-slate-800 uppercase font-bold tracking-tight bg-blue-500/5 text-blue-700 dark:text-blue-400">
                        {g.groupName}
                      </th>
                    ))}
                  </tr>
                  <tr className="bg-slate-50 dark:bg-slate-900 border-b border-slate-200 dark:border-slate-800">
                    {data.groups.filter(g => comparisonGroups.length === 0 || comparisonGroups.includes(g.groupName)).map(g => (
                      <Fragment key={`${g.groupName}-sub`}>
                        <th className="p-1.5 text-center text-[10px] font-bold text-muted-foreground uppercase border-r border-slate-100 dark:border-slate-800 w-16">RPM</th>
                        <th className="p-1.5 text-center text-[10px] font-bold text-muted-foreground uppercase border-r border-slate-100 dark:border-slate-800 w-16">Meter</th>
                        <th className="p-1.5 text-center text-[10px] font-bold text-muted-foreground uppercase border-r border-slate-300 dark:border-slate-800 w-16">Eff.</th>
                      </Fragment>
                    ))}
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                  {(() => {
                    const fullDetails = data.sortLoomDetails
                      .filter(d => comparisonSorts.length === 0 || comparisonSorts.includes(d.sortName))
                      .filter(d => comparisonGroups.length === 0 || comparisonGroups.includes(d.loomType))
                      .sort((a, b) => a.sortName.localeCompare(b.sortName) || a.loomNo.localeCompare(b.loomNo, undefined, { numeric: true }));

                    const activeGroups = data.groups.filter(g => comparisonGroups.length === 0 || comparisonGroups.includes(g.groupName));
                    const totalItems = fullDetails.length;
                    const totalPages = Math.ceil(totalItems / comparisonPageSize);
                    
                    // Reset page if out of bounds
                    if (comparisonPage > totalPages && totalPages > 0) {
                      setComparisonPage(1);
                    }

                    const startIndex = (comparisonPage - 1) * comparisonPageSize;
                    const paginatedDetails = fullDetails.slice(startIndex, startIndex + comparisonPageSize);

                    if (fullDetails.length === 0) {
                      return (
                        <tr>
                          <td colSpan={2 + (activeGroups.length * 3)} className="p-8 text-center text-muted-foreground italic">
                            No loom data found for the selected sorts and types.
                          </td>
                        </tr>
                      );
                    }

                    const uniqueLoomCount = new Set(fullDetails.map(d => d.loomNo)).size;

                    return (
                      <>
                        {paginatedDetails.map((detail, idx) => (
                          <tr key={`${detail.sortName}-${detail.loomNo}-${idx}`} className="hover:bg-slate-50/50 dark:hover:bg-slate-900/50 transition-colors group">
                            <td className="p-2 border-r border-slate-200 dark:border-slate-800 font-bold text-blue-600 dark:text-blue-400 sticky left-0 bg-white dark:bg-slate-950 z-10 group-hover:bg-slate-50/50 w-[120px] min-w-[120px] max-w-[120px]">{detail.sortName}</td>
                            <td className="p-2 border-r border-slate-200 dark:border-slate-800 font-bold sticky left-[120px] bg-white dark:bg-slate-950 z-10 group-hover:bg-slate-50/50 w-[80px] min-w-[80px] max-w-[80px]">{detail.loomNo}</td>
                            {activeGroups.map(group => {
                              const isMatch = detail.loomType === group.groupName;
                              return (
                                <Fragment key={group.groupName}>
                                  <td className={`p-2 text-center font-mono border-r border-slate-100 dark:border-slate-800 ${!isMatch ? 'bg-slate-50/30 text-transparent' : ''}`}>
                                    {isMatch ? detail.rpm : '-'}
                                  </td>
                                  <td className={`p-2 text-right font-mono font-bold border-r border-slate-100 dark:border-slate-800 ${!isMatch ? 'bg-slate-50/30 text-transparent' : 'text-emerald-600'}`}>
                                    {isMatch ? detail.meter.toFixed(1) : '-'}
                                  </td>
                                  <td className={`p-2 text-right font-mono font-bold border-r border-slate-300 dark:border-slate-800 ${!isMatch ? 'bg-slate-50/30 text-transparent' : 'text-blue-600'}`}>
                                    {isMatch ? detail.efficiency.toFixed(1) + '%' : '-'}
                                  </td>
                                </Fragment>
                              );
                            })}
                          </tr>
                        ))}
                        {/* Footer / Summary Row */}
                        <tr className="bg-slate-100 dark:bg-slate-900 border-t-2 border-slate-300 dark:border-slate-800 font-bold sticky bottom-0 z-10">
                          <td className="p-2 border-r border-slate-200 dark:border-slate-800 font-bold sticky left-0 bg-slate-100 dark:bg-slate-900 z-10 text-slate-800 dark:text-slate-200 w-[120px] min-w-[120px] max-w-[120px]">Total Looms</td>
                          <td className="p-2 border-r border-slate-200 dark:border-slate-800 font-bold sticky left-[120px] bg-slate-100 dark:bg-slate-900 z-10 text-slate-800 dark:text-slate-200 w-[80px] min-w-[80px] max-w-[80px]">{uniqueLoomCount}</td>
                          {activeGroups.map(group => {
                            const groupItems = fullDetails.filter(d => d.loomType === group.groupName);
                            const runningRpm = groupItems.filter(d => d.rpm > 0);
                            const avgRpm = runningRpm.length > 0 ? runningRpm.reduce((acc, d) => acc + d.rpm, 0) / runningRpm.length : 0;
                            const totalMeter = groupItems.reduce((acc, d) => acc + d.meter, 0);
                            const runningEff = groupItems.filter(d => d.efficiency > 0);
                            const avgEff = runningEff.length > 0 ? runningEff.reduce((acc, d) => acc + d.efficiency, 0) / runningEff.length : 0;

                            return (
                              <Fragment key={`${group.groupName}-footer`}>
                                <td className="p-2 text-center font-mono border-r border-slate-100 dark:border-slate-800 text-slate-700 dark:text-slate-300">
                                  {avgRpm > 0 ? Math.round(avgRpm) : '-'}
                                </td>
                                <td className="p-2 text-right font-mono font-bold border-r border-slate-100 dark:border-slate-800 text-emerald-600 dark:text-emerald-500">
                                  {totalMeter > 0 ? totalMeter.toFixed(1) : '-'}
                                </td>
                                <td className="p-2 text-right font-mono font-bold border-r border-slate-300 dark:border-slate-800 text-blue-600 dark:text-blue-400">
                                  {avgEff > 0 ? avgEff.toFixed(1) + '%' : '-'}
                                </td>
                              </Fragment>
                            );
                          })}
                        </tr>
                      </>
                    );
                  })()}
                </tbody>
              </table>
            </div>
            <div className="mt-4 flex flex-col sm:flex-row items-center justify-between gap-4">
               <div className="flex items-center gap-4 text-[10px] text-muted-foreground uppercase font-bold tracking-widest">
                  <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-emerald-500"></div> Production</div>
                  <div className="flex items-center gap-1.5"><div className="w-2 h-2 rounded-full bg-blue-500"></div> Efficiency</div>
               </div>

               {(() => {
                 const fullDetails = data.sortLoomDetails
                   .filter(d => comparisonSorts.length === 0 || comparisonSorts.includes(d.sortName))
                   .filter(d => comparisonGroups.length === 0 || comparisonGroups.includes(d.loomType));
                 
                 const totalItems = fullDetails.length;
                 const totalPages = Math.ceil(totalItems / comparisonPageSize);
                 
                 if (totalItems === 0) return null;

                 return (
                   <div className="flex items-center gap-2">
                     <div className="flex items-center gap-2 mr-4">
                       <span className="text-[10px] font-bold text-muted-foreground uppercase">Rows:</span>
                       <select 
                         value={comparisonPageSize} 
                         onChange={(e) => {
                           setComparisonPageSize(Number(e.target.value));
                           setComparisonPage(1);
                         }}
                         className="bg-white dark:bg-slate-800 border border-slate-200 dark:border-slate-700 text-xs rounded px-1.5 py-0.5 outline-none focus:ring-1 focus:ring-blue-500"
                       >
                         {[10, 20, 50, 100].map(size => (
                           <option key={size} value={size}>{size}</option>
                         ))}
                       </select>
                     </div>
                     <Button 
                       variant="outline" 
                       size="sm" 
                       className="h-8 w-8 p-0" 
                       onClick={() => setComparisonPage(p => Math.max(1, p - 1))}
                       disabled={comparisonPage === 1}
                     >
                       <ArrowLeft className="h-4 w-4" />
                     </Button>
                     <div className="text-[10px] font-bold bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded border border-slate-200 dark:border-slate-700">
                       PAGE {comparisonPage} OF {totalPages || 1}
                     </div>
                     <Button 
                       variant="outline" 
                       size="sm" 
                       className="h-8 w-8 p-0" 
                       onClick={() => setComparisonPage(p => Math.min(totalPages, p + 1))}
                       disabled={comparisonPage >= totalPages}
                     >
                       <ArrowRight className="h-4 w-4" />
                     </Button>
                   </div>
                 );
               })()}
            </div>
          </GlassCard>
        )}

        {selectedGroupName && (
          <div className="space-y-6 animate-in slide-in-from-bottom-4 duration-300">
            <div className="flex justify-between items-center">
              <button
                onClick={() => setSelectedGroupName(null)}
                className="flex items-center text-sm font-medium text-slate-600 dark:text-slate-300 hover:text-blue-600 dark:hover:text-blue-400 transition-colors bg-white dark:bg-slate-800 px-4 py-2 rounded-md shadow-sm border border-slate-200 dark:border-slate-700"
              >
                <ArrowLeft className="w-4 h-4 mr-2" />
                Back to Dashboard
              </button>

              {selectedGroupName === 'all' && (
                <div className="text-sm font-bold text-slate-500 uppercase tracking-widest bg-slate-100 dark:bg-slate-800 px-3 py-1.5 rounded-full border border-slate-200 dark:border-slate-700 shadow-inner">
                  Showing Combined Overview
                </div>
              )}
            </div>
            <div className={`grid gap-6 ${selectedGroupName === 'all' ? 'grid-cols-1 xl:grid-cols-2' : 'grid-cols-1'}`}>
              {(selectedGroupName === 'all' ? filteredGroups : filteredGroups.filter(g => g.groupName === selectedGroupName)).map((group, idx) => (
                <div key={idx} className="border border-slate-300 dark:border-slate-800 rounded-sm overflow-hidden bg-white dark:bg-slate-950 shadow-sm print:break-inside-avoid h-full flex flex-col mb-8 last:mb-0">
                  <div className="bg-[#fdf3d0] dark:bg-amber-950/30 border-b border-slate-300 dark:border-slate-800 px-4 py-1.5 flex justify-center items-center">
                    <h3 className="text-sm font-bold text-slate-800 dark:text-amber-200 uppercase tracking-wide">
                      {group.groupName} Looms
                    </h3>
                  </div>

                  <div className="p-0 space-y-0 flex-grow">
                    <div className="grid grid-cols-1 lg:grid-cols-12 border-b border-slate-200 dark:border-slate-800">
                      <div className="lg:col-span-7 border-r border-slate-200 dark:border-slate-800">
                        <table className="w-full text-[11px] border-collapse">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800">
                              <th className="p-1 border-r border-slate-200 dark:border-slate-800 w-24"></th>
                              <th className="p-1 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">A</th>
                              <th className="p-1 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">B</th>
                              <th className="p-1 bg-slate-50 dark:bg-slate-900/50">C</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Total Mtrs</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftA.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftB.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              <td className="p-1.5 text-right font-mono">{group.shiftC.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                            </tr>
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Efficiency</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftA.efficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftB.efficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{group.shiftC.efficiency.toFixed(2)}</td>
                            </tr>
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Loss Eff</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftA.lossEfficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftB.lossEfficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{group.shiftC.lossEfficiency.toFixed(2)}</td>
                            </tr>
                            <tr className="font-bold bg-slate-50/50 dark:bg-slate-900/20">
                              <td className="p-1.5 border-r border-slate-200 dark:border-slate-800">Total</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftA.totalEfficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.shiftB.totalEfficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{group.shiftC.totalEfficiency.toFixed(2)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                      <div className="lg:col-span-5">
                        <table className="w-full text-[11px] border-collapse h-full">
                          <thead>
                            <tr className="border-b border-slate-200 dark:border-slate-800">
                              <th className="p-1 border-r border-slate-200 dark:border-slate-800"></th>
                              <th className="p-1 border-r border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50">Today's</th>
                              <th className="p-1 bg-slate-50 dark:bg-slate-900/50">UpTo Date</th>
                            </tr>
                          </thead>
                          <tbody className="divide-y divide-slate-200 dark:divide-slate-800">
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Total Mtr</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.totalMeters.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              <td className="p-1.5 text-right font-mono">{group.totalMeters.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                            </tr>
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Avg Effi</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono font-bold text-blue-600">{group.averageEfficiency.today.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                            </tr>
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Avg EPI</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.avgEPI.today.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{group.avgEPI.upToDate.toFixed(2)}</td>
                            </tr>
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Avg Pick</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.avgPick.today.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{group.avgPick.upToDate.toFixed(2)}</td>
                            </tr>
                            <tr>
                              <td className="p-1.5 font-bold border-r border-slate-200 dark:border-slate-800">Avg RPM</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.avgRPM.today.toFixed(0)}</td>
                              <td className="p-1.5 text-right font-mono">{group.avgRPM.upToDate.toFixed(0)}</td>
                            </tr>
                          </tbody>
                        </table>
                      </div>
                    </div>
                    <div className="border-b border-slate-200 dark:border-slate-800">
                      <div className="bg-[#fdf3d0] dark:bg-amber-950/20 px-4 py-0.5 border-b border-slate-200 dark:border-slate-800 font-bold text-[10px] text-center uppercase">
                        Shift Summary
                      </div>
                      <table className="w-full text-[11px] border-collapse">
                        <thead>
                          <tr className="bg-slate-50 dark:bg-slate-900/50 border-b border-slate-200 dark:border-slate-800">
                            <th className="p-1.5 text-left border-r border-slate-200 dark:border-slate-800 w-16">Shift</th>
                            <th className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800">Today's Production</th>
                            <th className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800">Upto Dt Production</th>
                            <th className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800">Today's Effi.</th>
                            <th className="p-1.5 text-right">Upto Dt Effi.</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[
                            { name: 'A', data: group.shiftA },
                            { name: 'B', data: group.shiftB },
                            { name: 'C', data: group.shiftC }
                          ].map((s) => (
                            <tr key={s.name} className="border-b border-slate-100 dark:border-slate-900">
                              <td className="p-1.5 font-bold text-center border-r border-slate-200 dark:border-slate-800">{s.name}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{s.data.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{s.data.production.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{s.data.efficiency.toFixed(2)}</td>
                              <td className="p-1.5 text-right font-mono">{s.data.efficiency.toFixed(2)}</td>
                            </tr>
                          ))}
                          <tr className="bg-slate-50/50 dark:bg-slate-900/20 font-bold">
                            <td className="p-1.5 text-center border-r border-slate-200 dark:border-slate-800">Total</td>
                            <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.totalMeters.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                            <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.totalMeters.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                            <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono">{group.averageEfficiency.today.toFixed(2)}</td>
                            <td className="p-1.5 text-right font-mono">{group.averageEfficiency.upToDate.toFixed(2)}</td>
                          </tr>
                        </tbody>
                      </table>
                    </div>
                    <div className="border-b border-slate-200 dark:border-slate-800">
                      <div 
                        className="bg-rose-500/10 dark:bg-rose-500/5 px-4 py-1 border-b border-slate-200 dark:border-slate-800 flex items-center justify-between cursor-pointer group"
                        onClick={() => setIsDetentionOpen(true)}
                      >
                        <div className="flex items-center gap-2">
                          <span className="text-[11px] font-bold text-rose-600 dark:text-rose-400 uppercase tracking-wider">Major Detentions</span>
                          <span className="text-[9px] text-rose-400 font-medium">(Min.)</span>
                        </div>
                        <Plus className="h-3.5 w-3.5 text-rose-500 opacity-0 group-hover:opacity-100 transition-opacity" />
                      </div>
                      <table className="w-full text-[10px] border-collapse">
                        <thead>
                          <tr className="bg-muted/5 border-b border-slate-200 dark:border-slate-800">
                            <th className="p-1.5 text-left font-bold text-muted-foreground uppercase text-[9px] border-r border-slate-200 dark:border-slate-800">Reason</th>
                            <th className="p-1.5 text-right font-bold text-muted-foreground uppercase text-[9px] border-r border-slate-200 dark:border-slate-800 w-24">Today</th>
                            <th className="p-1.5 text-right font-bold text-muted-foreground uppercase text-[9px] w-24">Upto Date</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-900">
                          {group.detentions?.filter(d => !d.excludeFromTotal).map((d, i) => (
                            <tr key={i} className="hover:bg-rose-50/30 transition-colors">
                              <td className="p-1.5 border-r border-slate-200 dark:border-slate-800 uppercase text-[9px] font-medium">{d.reason}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-rose-600 dark:text-rose-400 font-bold">{formatMinsToTime(d.today)}</td>
                              <td className="p-1.5 text-right font-mono text-muted-foreground">{formatMinsToTime(d.upToDate)}</td>
                            </tr>
                          ))}
                          <tr className="bg-rose-50/50 dark:bg-rose-950/20 font-bold border-t border-rose-200/50">
                            <td className="p-1.5 border-r border-slate-200 dark:border-slate-800 uppercase text-[9px] text-rose-700 dark:text-rose-300">Total</td>
                            <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-rose-600 dark:text-rose-400">
                              {formatMinsToTime(group.detentions?.filter(d => !d.excludeFromTotal).reduce((acc, curr) => acc + parseInt(curr.today || "0", 10), 0))}
                            </td>
                            <td className="p-1.5 text-right font-mono text-muted-foreground">
                              {formatMinsToTime(group.detentions?.filter(d => !d.excludeFromTotal).reduce((acc, curr) => acc + parseInt(curr.upToDate || "0", 10), 0))}
                            </td>
                          </tr>
                          {group.detentions?.filter(d => d.excludeFromTotal).map((d, i) => (
                            <tr key={`exc-${i}`} className="italic bg-muted/5 border-t border-slate-200 dark:border-slate-800">
                              <td className="p-1.5 border-r border-slate-200 dark:border-slate-800 text-[9px] text-muted-foreground">{d.reason}</td>
                              <td className="p-1.5 text-right border-r border-slate-200 dark:border-slate-800 font-mono text-rose-600/70">{d.today}</td>
                              <td className="p-1.5 text-right font-mono text-muted-foreground/70">{d.upToDate}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                    <div className="border-b border-slate-200 dark:border-slate-800">
                      <div className="bg-[#fdf3d0] dark:bg-amber-950/20 px-4 py-0.5 border-b border-slate-200 dark:border-slate-800 font-bold text-[10px] text-center uppercase">
                        Sort Wise Production ({group.groupName})
                      </div>
                      <div className="max-h-[250px] overflow-y-auto custom-scrollbar">
                        <table className="w-full text-[10px] border-collapse">
                          <thead>
                            <tr className="bg-slate-50 border-b border-slate-200 sticky top-0 z-10">
                              <th className="p-1 text-left border-r border-slate-200">Sort Name</th>
                              <th className="p-1 text-right border-r border-slate-200">Avg. Speed</th>
                              <th className="p-1 text-right border-r border-slate-200">Today's Meter</th>
                              <th className="p-1 text-right">UpTo Date</th>
                            </tr>
                          </thead>
                          <tbody>
                            {group.sortProduction?.map((s, i) => (
                              <tr key={i} className="border-b border-slate-100 hover:bg-slate-50/50">
                                <td className="p-1 border-r border-slate-200 font-medium">{s.sortName}</td>
                                <td className="p-1 text-right border-r border-slate-200">{s.avgSpeed}</td>
                                <td className="p-1 text-right border-r border-slate-200 font-mono">{s.todayMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                <td className="p-1 text-right font-mono">{s.upToDateMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                              </tr>
                            ))}
                          </tbody>
                        </table>
                      </div>
                    </div>
                  </div>

                  <div className="mt-auto border-t-2 border-slate-300">
                    <div className="bg-[#fdf3d0] dark:bg-amber-950/30 px-4 py-1 border-b border-slate-300 font-bold text-[10px] flex justify-between uppercase">
                       <span>Machine Wise Details (RPM: A-{group.shiftA.rpm} | B-{group.shiftB.rpm} | C-{group.shiftC.rpm})</span>
                    </div>
                    <div className="max-h-[400px] overflow-y-auto custom-scrollbar">
                      <table className="w-full text-[8.5px] border-collapse border border-slate-300 leading-tight">
                        <thead className="sticky top-0 bg-amber-50 dark:bg-slate-900 z-10">
                          <tr className="border-b border-slate-300">
                            <th className="p-1 border-r border-slate-300" rowSpan={2}>Loom</th>
                            <th className="p-1 border-r border-slate-300" colSpan={3}>Shift A</th>
                            <th className="p-1 border-r border-slate-300" colSpan={3}>Shift B</th>
                            <th className="p-1 border-r border-slate-300" colSpan={3}>Shift C</th>
                            <th className="p-1" colSpan={2}>Average</th>
                          </tr>
                          <tr className="border-b border-slate-300">
                            <th className="p-1 border-r border-slate-300">Var/Pick</th><th className="p-1 border-r border-slate-300">Mtr</th><th className="p-1 border-r border-slate-300">Eff</th>
                            <th className="p-1 border-r border-slate-300">Var/Pick</th><th className="p-1 border-r border-slate-300">Mtr</th><th className="p-1 border-r border-slate-300">Eff</th>
                            <th className="p-1 border-r border-slate-300">Var/Pick</th><th className="p-1 border-r border-slate-300">Mtr</th><th className="p-1 border-r border-slate-300">Eff</th>
                            <th className="p-1 border-r border-slate-300">Mtr</th><th className="p-1">Eff</th>
                          </tr>
                        </thead>
                        <tbody>
                          {[...(group.loomDetails || [])].sort((a, b) => (parseInt(a.loomNo) || 0) - (parseInt(b.loomNo) || 0)).map((l) => (
                            <tr key={l.loomNo} className="border-b border-slate-200 hover:bg-slate-50">
                              <td className="p-1 border-r border-slate-300 font-bold text-center bg-slate-50/50">{l.loomNo}</td>
                              <td className="p-1 border-r border-slate-300 text-center">{l.varietyPickA}</td><td className="p-1 border-r border-slate-300 text-right font-mono">{l.meterA.toFixed(1)}</td><td className="p-1 border-r border-slate-300 text-right font-mono font-bold">{l.effA.toFixed(1)}</td>
                              <td className="p-1 border-r border-slate-300 text-center">{l.varietyPickB}</td><td className="p-1 border-r border-slate-300 text-right font-mono">{l.meterB.toFixed(1)}</td><td className="p-1 border-r border-slate-300 text-right font-mono font-bold">{l.effB.toFixed(1)}</td>
                              <td className="p-1 border-r border-slate-300 text-center">{l.varietyPickC}</td><td className="p-1 border-r border-slate-300 text-right font-mono">{l.meterC.toFixed(1)}</td><td className="p-1 border-r border-slate-300 text-right font-mono font-bold">{l.effC.toFixed(1)}</td>
                              <td className="p-1 border-r border-slate-300 text-right font-mono font-bold">{l.avgMeter.toFixed(1)}</td><td className="p-1 text-right font-mono font-bold text-blue-600">{l.avgEff.toFixed(1)}</td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </div>
                </div>
              ))}
            </div>
          </div>
        )}

        {!loading && (!data?.groups || data.groups.length === 0) && (
          <div className="text-center p-8 border border-dashed rounded-lg bg-muted/20">
            <p className="text-muted-foreground font-medium">No data found for the selected filters.</p>
            <p className="text-xs text-muted-foreground mt-1">Try adjusting the filters or selecting a different date.</p>
          </div>
        )}
      </div>

      <div className="hidden print:block print:overflow-visible">
        <style dangerouslySetInnerHTML={{
          __html: `
          @media print {
            * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
            body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
            .print\\:block { display: block !important; }
            .break-inside-avoid { break-inside: avoid !important; }
            @page { size: landscape !important; margin: 0.1cm !important; }
            .print-text { font-size: 5.5pt !important; }
            .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
            .print-table th, .print-table td { border: 0.5pt solid black; padding: 1px 2px; line-height: 1.1; }
            .space-y-6 > * + * { margin-top: 0 !important; }
            [class*="ReportContainer"] div.print\\:block { margin-top: 0.1cm !important; }
          }
        `}} />

        <div className="bg-gray-100 text-center py-1 mb-1 font-bold print-text uppercase border border-black">
          Plant-wide Summary Overview
        </div>

        <div className="grid grid-cols-3 gap-1 mb-2">
          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left w-6">Shift</th>
                <th className="text-right">Today's Prod</th>
                <th className="text-right">Upto Date Prod</th>
                <th className="text-right">Today's Effi</th>
                <th className="text-right">Upto Dt Effi</th>
              </tr>
            </thead>
            <tbody>
              {data?.shiftSummary.map(s => (
                <tr key={s.shift}>
                  <td className="font-bold text-center bg-gray-50">{s.shift}</td>
                  <td className="text-right">{s.production.today.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right">{s.production.upToDate.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right font-bold">{s.efficiency.today.toFixed(2)}</td>
                  <td className="text-right">{s.efficiency.upToDate.toFixed(2)}</td>
                </tr>
              ))}
              {data?.shiftSummary && data.shiftSummary.length > 0 && (
                <tr className="bg-gray-100 font-bold">
                  <td className="text-center">Total</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.today, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.production.upToDate, 0) || 0).toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.today, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                  <td className="text-right">{(data?.shiftSummary.reduce((acc, s) => acc + s.efficiency.upToDate, 0) / (data?.shiftSummary.length || 1) || 0).toFixed(2)}</td>
                </tr>
              )}
            </tbody>
          </table>

          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left">Plant Averages</th>
                <th className="text-right">Today's</th>
                <th className="text-right">Upto Date</th>
              </tr>
            </thead>
            <tbody>
              <tr>
                <td className="font-medium bg-gray-50">Avg Pick</td>
                <td className="text-right font-bold">{data?.plantAvg.avgPick.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgPick.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg EPI</td>
                <td className="text-right font-bold">{data?.plantAvg.avgEPI.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgEPI.upToDate.toFixed(2)}</td>
              </tr>
              <tr>
                <td className="font-medium bg-gray-50">Avg RPM</td>
                <td className="text-right font-bold">{data?.plantAvg.avgRPM.today.toFixed(2)}</td>
                <td className="text-right">{data?.plantAvg.avgRPM.upToDate.toFixed(2)}</td>
              </tr>
              <tr className="bg-gray-100 font-bold">
                <td>Total Pick</td>
                <td className="text-right">{data?.plantAvg.totalPick.today.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                <td className="text-right">{data?.plantAvg.totalPick.upToDate.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
              </tr>
            </tbody>
          </table>

          <table className="print-table print-text">
            <thead>
              <tr className="bg-gray-200">
                <th className="text-left">Major Detentions</th>
                <th className="text-right">Today</th>
                <th className="text-right">Upto Date</th>
              </tr>
            </thead>
            <tbody>
              {getGlobalDetentions().filter(m => !m.excludeFromTotal).map((m, i) => (
                <tr key={i}>
                  <td className="uppercase">{m.reason}</td>
                  <td className="text-right">{formatMinsToTime(m.today)}</td>
                  <td className="text-right">{formatMinsToTime(m.upToDate)}</td>
                </tr>
              ))}
              <tr className="bg-gray-100 font-bold">
                <td className="">Total</td>
                <td className="text-right">
                  {formatMinsToTime(getGlobalDetentions().filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (curr.today || 0), 0))}
                </td>
                <td className="text-right">
                  {formatMinsToTime(getGlobalDetentions().filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (curr.upToDate || 0), 0))}
                </td>
              </tr>
              {getGlobalDetentions().filter(m => m.excludeFromTotal).map((m, i) => (
                <tr key={`exc-${i}`} className="italic text-gray-700">
                  <td>{m.reason}</td>
                  <td className="text-right">{m.today}</td>
                  <td className="text-right">{m.upToDate}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>

        {/* Global Remarks Row - Full Width at TOP */}
        {data?.remarks && (
          <div className="border border-black px-2 py-1 mb-2 print-text leading-tight w-full bg-gray-50/50 flex gap-2">
            <span className="font-bold uppercase text-[6.5pt]">Remarks:</span> 
            <span className="text-[6.5pt] italic">{data.remarks}</span>
          </div>
        )}

        <div className="space-y-6">
          {(selectedGroupName === 'all' || !selectedGroupName ? filteredGroups : filteredGroups.filter(g => g.groupName === selectedGroupName)).map((group, idx) => (
            <div key={idx} className="border border-black/20 p-2 relative break-inside-avoid">
              <div className="absolute top-[-10px] left-2 bg-white px-2 print-text font-bold z-10 border border-black text-sm">
                {group.groupName} ({group.loomRanges})
              </div>

              <div className="flex flex-row flex-wrap items-start gap-4 mt-2 w-full">
                <table className="print-table print-text self-start min-w-[150px] max-w-fit">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="w-12"></th>
                      <th className="text-center">A</th>
                      <th className="text-center">B</th>
                      <th className="text-center">C</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-medium bg-gray-50">Prod.</td>
                      <td className="text-right">{group.shiftA.production.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                      <td className="text-right">{group.shiftB.production.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                      <td className="text-right">{group.shiftC.production.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                    </tr>
                    <tr>
                      <td className="font-medium bg-gray-50">Effi.</td>
                      <td className="text-right">{group.shiftA.efficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftB.efficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftC.efficiency.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium bg-gray-50">Loss Eff</td>
                      <td className="text-right">{group.shiftA.lossEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftB.lossEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftC.lossEfficiency.toFixed(1)}</td>
                    </tr>
                    <tr className="bg-gray-100 font-bold">
                      <td>Total</td>
                      <td className="text-right">{group.shiftA.totalEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftB.totalEfficiency.toFixed(1)}</td>
                      <td className="text-right">{group.shiftC.totalEfficiency.toFixed(1)}</td>
                    </tr>
                  </tbody>
                </table>

                <table className="print-table print-text self-start min-w-[150px] max-w-fit">
                  <thead>
                    <tr className="bg-gray-50">
                      <th className="text-left w-14">Metric</th>
                      <th className="text-right">Today</th>
                      <th className="text-right">Upto Date</th>
                    </tr>
                  </thead>
                  <tbody>
                    <tr>
                      <td className="font-medium">Total Mtr</td>
                      <td className="text-right font-bold">{group.totalMeters.today.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                      <td className="text-right">{group.totalMeters.upToDate.toLocaleString(undefined, { minimumFractionDigits: 1, maximumFractionDigits: 1 })}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg Effi</td>
                      <td className="text-right font-bold">{group.averageEfficiency.today.toFixed(1)}</td>
                      <td className="text-right">{group.averageEfficiency.upToDate.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg EPI</td>
                      <td className="text-right font-bold">{group.avgEPI.today.toFixed(1)}</td>
                      <td className="text-right">{group.avgEPI.upToDate.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg Pick</td>
                      <td className="text-right font-bold">{group.avgPick.today.toFixed(1)}</td>
                      <td className="text-right">{group.avgPick.upToDate.toFixed(1)}</td>
                    </tr>
                    <tr>
                      <td className="font-medium">Avg RPM</td>
                      <td className="text-right font-bold">{group.avgRPM.today.toFixed(0)}</td>
                      <td className="text-right">{group.avgRPM.upToDate.toFixed(0)}</td>
                    </tr>
                  </tbody>
                </table>

                {group.sortProduction && group.sortProduction.length > 0 && (() => {
                  const ROWS_PER_COL = 10;
                  const chunks: any[][] = [];
                  for (let i = 0; i < group.sortProduction.length; i += ROWS_PER_COL) {
                    chunks.push(group.sortProduction.slice(i, i + ROWS_PER_COL));
                  }
                  
                  return (
                    <div className="w-full">
                      <table className="print-table print-text self-start mt-2">
                        <thead>
                          <tr className="bg-gray-50">
                            {chunks.map((_, chunkIdx) => [
                              <th key={`th1-${chunkIdx}`} className="text-left w-24 overflow-hidden text-ellipsis whitespace-nowrap">Sort</th>,
                              <th key={`th2-${chunkIdx}`} className="text-right">Spd</th>,
                              <th key={`th3-${chunkIdx}`} className="text-right">Tdy</th>,
                              <th key={`th4-${chunkIdx}`} className="text-right">UPDT</th>
                            ])}
                          </tr>
                        </thead>
                        <tbody>
                          {Array.from({ length: Math.min(ROWS_PER_COL, Math.max(...chunks.map(c => c.length))) }).map((_, rowIdx) => (
                            <tr key={`tr-${rowIdx}`}>
                              {chunks.map((chunk, chunkIdx) => {
                                const s = chunk[rowIdx];
                                if (s) {
                                  return [
                                    <td key={`td1-${chunkIdx}-${rowIdx}`} className="w-24 max-w-[96px] overflow-hidden text-ellipsis whitespace-nowrap" title={s.sortName}>{s.sortName}</td>,
                                    <td key={`td2-${chunkIdx}-${rowIdx}`} className="text-right">{s.avgSpeed}</td>,
                                    <td key={`td3-${chunkIdx}-${rowIdx}`} className="text-right font-bold">{s.todayMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>,
                                    <td key={`td4-${chunkIdx}-${rowIdx}`} className="text-right">{s.upToDateMeters.toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                  ];
                                } else {
                                  return [
                                    <td key={`tde1-${chunkIdx}-${rowIdx}`}></td>,
                                    <td key={`tde2-${chunkIdx}-${rowIdx}`}></td>,
                                    <td key={`tde3-${chunkIdx}-${rowIdx}`}></td>,
                                    <td key={`tde4-${chunkIdx}-${rowIdx}`}></td>
                                  ];
                                }
                              })}
                            </tr>
                          ))}
                          <tr className="bg-gray-100 font-bold">
                            {chunks.map((_, chunkIdx) => {
                              if (chunkIdx === chunks.length - 1) {
                                return [
                                  <td key={`total1-${chunkIdx}`} colSpan={2}>Total</td>,
                                  <td key={`total2-${chunkIdx}`} className="text-right">{group.sortProduction.reduce((acc, s) => acc + s.todayMeters, 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>,
                                  <td key={`total3-${chunkIdx}`} className="text-right">{group.sortProduction.reduce((acc, s) => acc + s.upToDateMeters, 0).toLocaleString(undefined, { maximumFractionDigits: 1 })}</td>
                                ];
                              } else {
                                return [
                                  <td key={`totale1-${chunkIdx}`} colSpan={4}></td>
                                ];
                              }
                            })}
                          </tr>
                        </tbody>
                      </table>
                    </div>
                  );
                })()}

                {/* Table 4: Major Detentions */}
                {group.detentions && group.detentions.length > 0 && (
                  <table className="print-table print-text self-start min-w-[150px] max-w-fit">
                    <thead>
                      <tr className="bg-gray-50">
                        <th className="text-left">Reason</th>
                        <th className="text-right">Tdy</th>
                        <th className="text-right">UPDT</th>
                      </tr>
                    </thead>
                    <tbody>
                      {group.detentions.filter(m => !m.excludeFromTotal).map((d, i) => (
                        <tr key={i}>
                          <td className="uppercase">{d.reason}</td>
                          <td className="text-right">{formatMinsToTime(d.today)}</td>
                          <td className="text-right">{formatMinsToTime(d.upToDate)}</td>
                        </tr>
                      ))}
                      {group.detentions.some(m => !m.excludeFromTotal) && (
                        <tr className="bg-gray-100 font-bold">
                          <td>Total</td>
                          <td className="text-right">{(() => {
                            const total = group.detentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.today || "0", 10)), 0);
                            return formatMinsToTime(total);
                          })()}</td>
                          <td className="text-right">{(() => {
                            const total = group.detentions.filter(m => !m.excludeFromTotal).reduce((acc, curr) => acc + (parseInt(curr.upToDate || "0", 10)), 0);
                            return formatMinsToTime(total);
                          })()}</td>
                        </tr>
                      )}
                      {group.detentions.filter(m => m.excludeFromTotal).map((m, i) => (
                        <tr key={`exc-${i}`} className="italic text-gray-700">
                          <td>{m.reason}</td>
                          <td className="text-right">{m.today}</td>
                          <td className="text-right">{m.upToDate}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                )}
                {/* Table 5: Machine Wise Matrix (Compact) */}
                {group.loomDetails && group.loomDetails.length > 0 && (
                  <div className="w-full mt-2">
                    <div className="bg-gray-100 font-bold px-2 py-0.5 print-text border border-black mb-1 text-center">
                      Machine Wise Details (RPM: A-{group.shiftA.rpm} | B-{group.shiftB.rpm} | C-{group.shiftC.rpm})
                    </div>
                    <table className="print-table print-text w-full">
                      <thead>
                        <tr className="bg-gray-50">
                          <th rowSpan={2}>Loom</th>
                          <th colSpan={3}>Shift A</th>
                          <th colSpan={3}>Shift B</th>
                          <th colSpan={3}>Shift C</th>
                          <th colSpan={2}>Average</th>
                        </tr>
                        <tr className="bg-gray-50 text-[5pt]">
                          <th>V/P</th><th>Mtr</th><th>Eff</th>
                          <th>V/P</th><th>Mtr</th><th>Eff</th>
                          <th>V/P</th><th>Mtr</th><th>Eff</th>
                          <th>Mtr</th><th>Eff</th>
                        </tr>
                      </thead>
                      <tbody>
                        {[...(group.loomDetails || [])].sort((a, b) => (parseInt(a.loomNo) || 0) - (parseInt(b.loomNo) || 0)).map((l) => (
                          <tr key={l.loomNo}>
                            <td className="font-bold text-center bg-gray-50">{l.loomNo}</td>
                            <td className="text-center">{l.varietyPickA}</td><td className="text-right">{l.meterA.toFixed(1)}</td><td className="text-right font-bold">{l.effA.toFixed(1)}</td>
                            <td className="text-center">{l.varietyPickB}</td><td className="text-right">{l.meterB.toFixed(1)}</td><td className="text-right font-bold">{l.effB.toFixed(1)}</td>
                            <td className="text-center">{l.varietyPickC}</td><td className="text-right">{l.meterC.toFixed(1)}</td><td className="text-right font-bold">{l.effC.toFixed(1)}</td>
                            <td className="text-right font-bold">{l.avgMeter.toFixed(1)}</td><td className="text-right font-bold text-blue-800">{l.avgEff.toFixed(1)}</td>
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            </div>
          ))}
        </div>
      </div>

      <MajorDetentionForm
        isOpen={isDetentionOpen}
        onClose={() => setIsDetentionOpen(false)}
        defaultDate={date}
        mode="loomType"
        loomTypes={data?.groups?.map(g => g.groupName) || []}
        onSuccess={fetchData}
      />

    </ReportContainer>
  );
}
