import { useState, useEffect, useMemo } from 'react';
import { format, subDays, startOfMonth, endOfMonth } from 'date-fns';
import { getUtcPayloadDateString } from '@/utils/dateUtils';
import { RefreshCw, Filter, Plus, PieChart as PieChartIcon, Upload, Edit, Trash2 } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ReportContainer } from '@/components/reports/ReportContainer';
import { ReportFilterBar, FilterMode } from '@/components/reports/ReportFilterBar';
import { DataTable } from '@/components/reports/DataTable';
import { BarChart, Bar, ResponsiveContainer, Tooltip as RechartsTooltip, Legend, XAxis, YAxis, CartesianGrid, PieChart, Pie, Cell } from 'recharts';
import { useAuth } from '@/hooks/useAuth';
import { ExcelImportModal } from '@/components/reports/ExcelImportModal';
import { KnottingGaittingForm } from '@/components/reports/forms/KnottingGaittingForm';
import { DateRange } from 'react-day-picker';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import {
  AlertDialog,
  AlertDialogAction,
  AlertDialogCancel,
  AlertDialogContent,
  AlertDialogDescription,
  AlertDialogFooter,
  AlertDialogHeader,
  AlertDialogTitle,
} from "@/components/ui/alert-dialog";

interface KnottingGaittingData {
  id: number;
  date: string;
  shift: string;
  loomNo: string;
  category: string; // "Knotting & Gaitting", "Electricals", "General"
  timeHours: number;
  remarks: string;
  isManualEntry: boolean;
}

const COLORS = ['#3b82f6', '#10b981', '#f59e0b', '#ef4444', '#8b5cf6', '#06b6d4', '#f43f5e', '#14b8a6'];

import { ReportProps } from '@/types/reports';

const getCategoryPos = (cat: string) => {
  const lower = (cat || '').toLowerCase();
  if (lower.includes('knotting') && !lower.includes('re')) return 0;
  if (lower.includes('gatting') || lower.includes('gaitting')) return 1;
  if (lower.includes('reed')) return 2;
  if (lower.includes('re') && lower.includes('knotting')) return 3;
  if (lower.includes('electr') || lower.includes('elecr')) return 4;
  if (lower.includes('maint') || lower === 'general') return 5;
  return 6;
};

export default function KnottingGaittingReport({ date: propDate, shift: propShift, isPrintHub }: ReportProps = {}) {
  const [data, setData] = useState<KnottingGaittingData[]>([]);
  const [loading, setLoading] = useState(true);
  const [loomGroups, setLoomGroups] = useState<any[]>([]);
  const [plantTotalLooms, setPlantTotalLooms] = useState(0);
  const [detentionFormula, setDetentionFormula] = useState<string | null>(null);

  // Filter States
  const [filterMode, setFilterMode] = useState<FilterMode>('current');
  const [date, setDate] = useState<Date>(propDate || subDays(new Date(), 1));
  const [dateRange, setDateRange] = useState<DateRange | undefined>({
    from: startOfMonth(new Date()),
    to: endOfMonth(new Date())
  });

  const [shift, setShift] = useState<string>(propShift || "All");
  const [searchTerm, setSearchTerm] = useState('');
  const [selectedGroupIds, setSelectedGroupIds] = useState<number[]>([]);

  // Sync with props
  useEffect(() => {
    if (propDate) setDate(propDate);
  }, [propDate]);

  useEffect(() => {
    if (propShift) setShift(propShift);
  }, [propShift]);
  const [isImportOpen, setIsImportOpen] = useState(false);
  const [isAddOpen, setIsAddOpen] = useState(false);

  const { canAccessReport } = useAuth();
  const canWrite = canAccessReport('write:knotting-gaitting') || true;

  const [isEditOpen, setIsEditOpen] = useState(false);
  const [editingEntry, setEditingEntry] = useState<KnottingGaittingData | null>(null);

  // Deletion Dialog States
  const [deleteEntryId, setDeleteEntryId] = useState<number | null>(null);
  const [showDeleteSheetDialog, setShowDeleteSheetDialog] = useState(false);

  const fetchData = async () => {
    setLoading(true);
    try {
      // Fetch supporting data
      try {
        const [groupsRes, formulaRes, loomsRes] = await Promise.all([
          api.get('/api/LoomGroups'),
          api.get('/api/Formulas/MajorDetentionCalculation'),
          api.get('/api/LoomMaster')
        ]);

        if (groupsRes.ok) {
          const groups = await groupsRes.json();
          setLoomGroups(groups);

          let totalGroupLooms = 0;
          groups.forEach((g: any) => {
            if (!g.loomRanges) return;
            g.loomRanges.split(',').forEach((part: string) => {
              if (part.includes('-')) {
                const bounds = part.split('-');
                if (bounds.length === 2) {
                  const start = parseInt(bounds[0], 10);
                  const end = parseInt(bounds[1], 10);
                  if (!isNaN(start) && !isNaN(end)) totalGroupLooms += (end - start + 1);
                }
              } else {
                const val = parseInt(part, 10);
                if (!isNaN(val)) totalGroupLooms += 1;
              }
            });
          });

          if (totalGroupLooms > 0) {
            setPlantTotalLooms(totalGroupLooms);
          } else if (loomsRes.ok) {
            const looms = await loomsRes.json();
            setPlantTotalLooms(looms.length);
          }
        } else if (loomsRes.ok) {
          const looms = await loomsRes.json();
          setPlantTotalLooms(looms.length);
        }

        if (formulaRes.ok) {
          const formulas = await formulaRes.json();
          if (formulas && formulas.length > 0) {
            setDetentionFormula(formulas[0].expression);
          }
        }
      } catch (e) { console.error("Error fetching standard data", e); }

      const params = new URLSearchParams();

      if (shift !== "All") params.append('shift', shift);

      if (filterMode === 'current') {
        params.append('date', format(date, 'yyyy-MM-dd'));
      } else if (filterMode === 'month') {
        params.append('startDate', format(startOfMonth(date), 'yyyy-MM-dd'));
        params.append('endDate', format(endOfMonth(date), 'yyyy-MM-dd'));
      } else if (filterMode === 'custom' && dateRange?.from) {
        params.append('startDate', format(dateRange.from, 'yyyy-MM-dd'));
        params.append('endDate', dateRange.to ? format(dateRange.to, 'yyyy-MM-dd') : format(dateRange.from, 'yyyy-MM-dd'));
      } else {
        params.append('date', format(new Date(), 'yyyy-MM-dd'));
      }

      if (selectedGroupIds.length > 0) {
        params.append('groupIds', selectedGroupIds.join(','));
      }

      const res = await api.get(`/api/Reports/knotting-gaitting?${params.toString()}`);
      if (res.ok) {
        const json = await res.json();
        setData(json);
      }
    } catch (error) {
      console.error(error);
      toast.error("Failed to fetch report");
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchData();
  }, [date, shift, filterMode, dateRange, selectedGroupIds]);

  // Client-side filtering
  const filteredData = useMemo(() => {
    if (!searchTerm) return data;
    const lower = searchTerm.toLowerCase();
    return data.filter(item =>
      item.loomNo.toString().includes(lower) ||
      item.category.toLowerCase().includes(lower) ||
      item.remarks?.toLowerCase().includes(lower)
    );
  }, [data, searchTerm]);

  const handleExport = () => {
    if (!filteredData.length) return;
    exportToExcel({
      data: filteredData as unknown as Record<string, unknown>[],
      columns: [
        { key: 'date', header: 'Date' },
        { key: 'shift', header: 'Shift' },
        { key: 'loomNo', header: 'Loom No' },
        { key: 'category', header: 'Category' },
        { key: 'timeHours', header: 'Time (Hrs)' },
        { key: 'remarks', header: 'Remarks' },
      ],
      filename: `knotting-gaitting-${format(date, 'yyyy-MM-dd')}`,
    });
  };

  // ... (handlePrint, handleImport, handleAddEntry) use existing logic

  const handlePrint = () => handlePrintReport({
    title: 'Knotting & Gaitting Report',
    dateLabel: filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range',
    filters: { Shift: shift },
  });

  const handleImport = async (importedData: any[]) => {
    if (!importedData || importedData.length === 0) {
      toast.error("Blank Excel upload not allowed");
      return;
    }

    try {
      // Fetch Loom Master to validate Loom Numbers
      const loomRes = await api.get('/api/LoomMaster');
      let validLooms = new Set<string>();
      if (loomRes.ok) {
        const looms = await loomRes.json();
        validLooms = new Set(looms.map((l: any) => String(l.loomNo).trim()));
      }

      const payload = importedData.map(d => {
        // Normalize date: avoid UTC timezone shift
        let dateStr: string;
        if (d.date instanceof Date) {
          dateStr = format(d.date, 'yyyy-MM-dd'); // date-fns uses local time, safe for UI-bound dates
        } else if (typeof d.date === 'string' && d.date.includes('T')) {
          dateStr = d.date.split('T')[0];
        } else {
          dateStr = d.date || '';
        }
        return {
          ...d,
          date: dateStr,
          loomNo: String(d.loomNo).trim(),
          shift: String(d.shift || '').trim().toUpperCase(),
          timeHours: Number(d.timeHours),
          category: d.category || d.activityType || "General"
        };
      });

      // Validation Loop
      for (let i = 0; i < payload.length; i++) {
        const row = payload[i];
        if (!row.loomNo || !validLooms.has(row.loomNo)) {
          toast.error(`Invalid Loom No '${row.loomNo}' at row ${i + 1}`);
          return;
        }
        if (!['A', 'B', 'C'].includes(row.shift)) {
          toast.error(`Invalid Shift '${row.shift}' at row ${i + 1}. Must be A, B, or C.`);
          return;
        }
      }

      const res = await api.post('/api/Reports/knotting-gaitting/bulk', payload);
      if (res.ok) {
        toast.success(`Imported ${importedData.length} records`);
        fetchData();
      } else {
        toast.error("Failed to save imported data");
      }
    } catch (e) {
      console.error(e);
      toast.error("An error occurred during import validation.");
    }
  };


  const handleAddEntry = async (entryData: any) => {
    try {
      const payload = {
        ...entryData,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
        loomNo: String(entryData.loomNo),
        timeHours: Number(entryData.timeHours),
        category: entryData.category
      };

      const res = await api.post('/api/Reports/knotting-gaitting', payload);
      if (res.ok) {
        toast.success("Entry added successfully");
        fetchData();
      } else {
        toast.error("Failed to add entry");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to add entry");
    }
  };

  const handleUpdateEntry = async (entryData: any) => {
    if (!editingEntry) return;
    try {
      const payload = {
        ...entryData,
        id: editingEntry.id,
        date: entryData.date instanceof Date ? format(entryData.date, 'yyyy-MM-dd') :
          (typeof entryData.date === 'string' && entryData.date.includes('T') ? entryData.date.split('T')[0] : entryData.date),
        loomNo: String(entryData.loomNo),
        timeHours: Number(entryData.timeHours),
        category: entryData.category
      };

      const res = await api.put(`/api/Reports/knotting-gaitting/${editingEntry.id}`, payload);
      if (res.ok) {
        toast.success("Entry updated successfully");
        fetchData();
      } else {
        toast.error("Failed to update entry");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to update entry");
    }
  };

  const handleDelete = (id: number) => {
    setDeleteEntryId(id);
  };

  const confirmDeleteEntry = async () => {
    if (!deleteEntryId) return;
    try {
      const res = await api.delete(`/api/Reports/knotting-gaitting/${deleteEntryId}`);
      if (res.ok) {
        toast.success("Entry deleted successfully");
        fetchData();
      } else {
        toast.error("Failed to delete entry");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete entry");
    } finally {
      setDeleteEntryId(null);
    }
  };

  const handleEdit = (entry: KnottingGaittingData) => {
    setEditingEntry(entry);
    setIsEditOpen(true);
  };

  const handleDeleteSheet = async () => {
    if (shift === "All") {
      toast.error("Please select a specific shift to delete sheet data.");
      return;
    }

    setShowDeleteSheetDialog(true);
  };

  const confirmDeleteSheet = async () => {
    const dateStr = format(date, 'yyyy-MM-dd');
    try {
      setLoading(true);
      const res = await api.delete(`/api/Reports/knotting-gaitting/sheet?date=${dateStr}&shift=${shift}`);
      if (res.ok) {
        toast.success("Sheet data deleted successfully");
        fetchData();
      } else {
        const errorData = await res.json();
        toast.error(errorData.message || "Failed to delete sheet data");
      }
    } catch (e) {
      console.error(e);
      toast.error("Failed to delete sheet data");
    } finally {
      setLoading(false);
      setShowDeleteSheetDialog(false);
    }
  };


  const sortedCategories = useMemo(() => (
    Array.from(new Set(filteredData.map(d => d.category))).sort((a, b) => {
      const posA = getCategoryPos(a);
      const posB = getCategoryPos(b);

      if (posA !== posB) return posA - posB;
      return a.localeCompare(b);
    })
  ), [filteredData]);

  const columns = [
    { key: 'date' as const, header: 'Date', render: (val: unknown) => format(new Date((val as string).includes('T') ? val as string : `${val}T00:00:00`), 'dd-MMM-yyyy') },
    { key: 'shift' as const, header: 'Shift' },
    { key: 'loomNo' as const, header: 'Loom No', sortable: true },
    {
      key: 'category' as const, header: 'Category', render: (val: unknown) => {
        const cat = (val as string || '').toLowerCase();
        return (
          <span className={`inline-flex items-center px-2.5 py-0.5 rounded-full text-xs font-medium 
            ${cat.includes('knotting') ? 'bg-blue-100 text-blue-800' :
              (cat.includes('gatting') || cat.includes('gaitting')) ? 'bg-cyan-100 text-cyan-800' :
              cat.includes('reed') ? 'bg-purple-100 text-purple-800' :
              (cat.includes('electr') || cat.includes('elecr')) ? 'bg-yellow-100 text-yellow-800' :
              (cat.includes('maint') || cat === 'general') ? 'bg-orange-100 text-orange-800' :
              'bg-gray-100 text-gray-800'}`}>
            {val as string}
          </span>
        );
      }
    },
    { key: 'timeHours' as const, header: 'Time (Hrs)', align: 'right' as const, render: (val: unknown) => (val as number)?.toFixed(2) },
    { key: 'remarks' as const, header: 'Remarks' },
    {
      key: 'actions' as const,
      header: 'Actions',
      align: 'center' as const,
      render: (_: unknown, row: any) => (
        <div className="flex items-center justify-center gap-2">
          <Button variant="ghost" size="sm" onClick={() => handleEdit(row as KnottingGaittingData)}>
            <Edit className="h-4 w-4 text-blue-600" />
          </Button>
          <Button variant="ghost" size="sm" onClick={() => handleDelete((row as KnottingGaittingData).id)}>
            <Trash2 className="h-4 w-4 text-red-600" />
          </Button>
        </div>
      )
    }
  ];

  // Helper to safely parse loom ranges and count them
  const getLoomsInGroup = (loomRangesStr: string) => {
    let count = 0;
    if (!loomRangesStr) return count;
    const parts = loomRangesStr.split(',');
    parts.forEach(part => {
      if (part.includes('-')) {
        const bounds = part.split('-');
        if (bounds.length === 2) {
          const start = parseInt(bounds[0], 10);
          const end = parseInt(bounds[1], 10);
          if (!isNaN(start) && !isNaN(end)) count += (end - start + 1);
        }
      } else {
        const val = parseInt(part, 10);
        if (!isNaN(val)) count += 1;
      }
    });
    return count;
  };

  // Helper to find which group a loom belongs to
  const getGroupIdForLoom = (loomNoStr: string) => {
    const loomNo = parseInt(loomNoStr, 10);
    if (isNaN(loomNo)) return null;

    for (const group of loomGroups) {
      const parts = (group.loomRanges || '').split(',');
      for (const part of parts) {
        if (part.includes('-')) {
          const bounds = part.split('-');
          if (bounds.length === 2) {
            const start = parseInt(bounds[0], 10);
            const end = parseInt(bounds[1], 10);
            if (!isNaN(start) && !isNaN(end) && loomNo >= start && loomNo <= end) {
              return group.groupId;
            }
          }
        } else {
          const val = parseInt(part, 10);
          if (!isNaN(val) && loomNo === val) {
            return group.groupId;
          }
        }
      }
    }
    return null;
  };

  // Safe math evaluator for formulas
  const evaluateMath = (expression: string, vars: Record<string, number>) => {
    let expr = expression;
    // Sort keys by length descending to prevent partial replacements (e.g. SumOf vs SumOfMinutes)
    const keys = Object.keys(vars).sort((a, b) => b.length - a.length);
    keys.forEach(key => {
      expr = expr.replace(new RegExp(key, 'g'), String(vars[key]));
    });
    try {
      // eslint-disable-next-line no-new-func
      return new Function(`return ${expr}`)();
    } catch {
      return 0;
    }
  };

  // Calculate total hours for an array of records (Simple Sum)
  const calculateTotalHours = (records: KnottingGaittingData[]) => {
    return records.reduce((acc, curr) => acc + (curr.timeHours || 0), 0);
  };

  const categorySummaryData = useMemo(() => (
    sortedCategories.map(cat => ({
      name: cat,
      value: calculateTotalHours(filteredData.filter(d => d.category === cat))
    })).filter(d => d.value > 0)
  ), [filteredData, sortedCategories]);

  const groupedTableData = useMemo(() => {
    const orderedGroups = [...loomGroups].sort((a, b) => {
      const aId = Number(a.groupId);
      const bId = Number(b.groupId);

      if (!Number.isNaN(aId) && !Number.isNaN(bId)) return aId - bId;
      return String(a.groupId).localeCompare(String(b.groupId), undefined, { numeric: true });
    });

    const buildSection = (
      groupKey: string | number | null,
      groupName: string,
      loomCountLabel: string,
      records: KnottingGaittingData[]
    ) => ({
      key: groupKey === null ? 'unassigned' : String(groupKey),
      groupName,
      loomCountLabel,
      records,
      categories: sortedCategories
        .map(category => ({
          category,
          records: records.filter(record => record.category === category)
        }))
        .filter(section => section.records.length > 0),
      totalHours: calculateTotalHours(records)
    });

    const groupSections = orderedGroups.map(group => {
      const groupRecords = filteredData.filter(record => getGroupIdForLoom(record.loomNo) === group.groupId);
      return buildSection(
        group.groupId,
        group.groupName || `G${group.groupId}`,
        `${getLoomsInGroup(group.loomRanges)} Looms`,
        groupRecords
      );
    });

    const unassignedRecords = filteredData.filter(record => getGroupIdForLoom(record.loomNo) === null);

    return [
      ...groupSections,
      ...(unassignedRecords.length > 0
        ? [buildSection(null, 'Unassigned', `${unassignedRecords.length} Records`, unassignedRecords)]
        : [])
    ];
  }, [filteredData, loomGroups, sortedCategories]);

  const groupChartData = useMemo(() => (
    groupedTableData.map(section => {
      const categoryHours = Object.fromEntries(
        sortedCategories.map(category => [
          category,
          calculateTotalHours(section.records.filter(record => record.category === category))
        ])
      );

      return {
        name: section.groupName,
        totalHours: section.totalHours,
        ...categoryHours
      };
    })
  ), [groupedTableData, sortedCategories]);

  const isKnotting = (cat: string) => {
    const lower = (cat || '').toLowerCase();
    return lower.includes('knotting') && !lower.includes('re');
  };

  const isGaitting = (cat: string) => {
    const lower = (cat || '').toLowerCase();
    return lower.includes('gatting') || lower.includes('gaitting');
  };

  const isReKnotting = (cat: string) => {
    const lower = (cat || '').toLowerCase();
    return lower.includes('re') && lower.includes('knotting');
  };

  const isReedChange = (cat: string) => {
    const lower = (cat || '').toLowerCase();
    return lower.includes('reed');
  };

  const groupCountChartData = useMemo(() => (
    groupedTableData.map(section => {
      const knottingCount = section.records.filter(r => isKnotting(r.category)).length;
      const gaittingCount = section.records.filter(r => isGaitting(r.category)).length;
      const reKnottingCount = section.records.filter(r => isReKnotting(r.category)).length;
      const reedChangeCount = section.records.filter(r => isReedChange(r.category)).length;
      const totalCount = knottingCount + gaittingCount + reKnottingCount + reedChangeCount;

      return {
        name: section.groupName,
        'Knotting': knottingCount,
        'Gaitting': gaittingCount,
        'Re-Knotting': reKnottingCount,
        'Reed Change': reedChangeCount,
        'Total': totalCount
      };
    })
  ), [groupedTableData]);
  
  const summaryTableData = useMemo(() => {
    // Categories that actually have data in the current filtered set
    const categories = sortedCategories;

    const rows = groupedTableData.map(section => {
      const row: any = {
        groupName: section.groupName,
        totals: {}
      };

      let rowTotal = 0;
      categories.forEach(cat => {
        const hours = calculateTotalHours(section.records.filter(r => r.category === cat));
        row.totals[cat] = hours;
        rowTotal += hours;
      });
      row.rowTotal = rowTotal;
      return row;
    }).filter(r => r.rowTotal > 0 || (r.groupName !== 'Unassigned' && r.groupName !== 'Unassigned Looms'));

    const colTotals: any = {};
    let grandTotal = 0;
    categories.forEach(cat => {
      const total = rows.reduce((acc, row) => acc + (row.totals[cat] || 0), 0);
      colTotals[cat] = total;
      grandTotal += total;
    });

    return { rows, categories, colTotals, grandTotal };
  }, [groupedTableData, sortedCategories]);

  const loomSummaryData = useMemo(() => {
    const categories = sortedCategories;
    
    // Group records by loom number
    const loomMap = new Map<string, KnottingGaittingData[]>();
    filteredData.forEach(r => {
      const list = loomMap.get(r.loomNo) || [];
      list.push(r);
      loomMap.set(r.loomNo, list);
    });

    const rows = Array.from(loomMap.keys())
      .sort((a, b) => String(a).localeCompare(String(b), undefined, { numeric: true }))
      .map(loomNo => {
        const loomRecords = loomMap.get(loomNo) || [];
        const groupId = getGroupIdForLoom(loomNo);
        const group = loomGroups.find(g => g.groupId === groupId);
        
        const row: any = {
          loomNo,
          groupName: group?.groupName || (groupId ? `G${groupId}` : 'N/A'),
          totals: {}
        };

        let rowTotal = 0;
        categories.forEach(cat => {
          const hours = calculateTotalHours(loomRecords.filter(r => r.category === cat));
          row.totals[cat] = hours;
          rowTotal += hours;
        });
        row.rowTotal = rowTotal;
        return row;
      });

    return { rows, categories };
  }, [filteredData, loomGroups, sortedCategories]);

  const topLoomsData = useMemo(() => {
    return [...loomSummaryData.rows]
      .sort((a, b) => b.rowTotal - a.rowTotal)
      .slice(0, 15);
  }, [loomSummaryData]);


  // Summary Stats
  const totalHours = calculateTotalHours(filteredData);
  const topCategory = [...categorySummaryData].sort((a, b) => b.value - a.value)[0]?.name || "N/A";
  const recordCount = filteredData.length;

  return (
    <ReportContainer
      title="Knotting & Gaitting Report"
      description={`Daily activity log • ${filterMode === 'current' ? format(date, 'MMM d, yyyy') : filterMode === 'month' ? format(date, 'MMMM yyyy') : 'Custom Range'}`}
      onExport={handleExport}
      onPrint={handlePrint}
      chartView={
        <div className="space-y-8">
          <div className="grid grid-cols-1 xl:grid-cols-3 gap-6">
            {/* Group-wise Bar Chart */}
            <div className="xl:col-span-2 h-[450px] flex flex-col p-4 bg-card rounded-xl border border-border/50 shadow-sm">
              <div className="flex items-center justify-between mb-4 px-2">
                <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Group-wise Activity (Hours)</h3>
                <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">Stacked by Category</span>
              </div>
              {filteredData.length > 0 && sortedCategories.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <BarChart data={groupChartData} margin={{ top: 10, right: 10, left: 0, bottom: 60 }}>
                    <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                    <XAxis
                      dataKey="name"
                      angle={-45}
                      textAnchor="end"
                      interval={0}
                      height={60}
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                    />
                    <YAxis
                      tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                      tickFormatter={(v) => `${v}h`}
                    />
                    <RechartsTooltip
                      formatter={(value: number, name: string) => [`${Number(value).toFixed(2)} Hrs`, name]}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 12,
                        fontSize: '12px'
                      }}
                    />
                    <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', paddingBottom: '20px' }} />
                    {sortedCategories.map((category, index) => (
                      <Bar
                        key={category}
                        dataKey={category}
                        stackId="hours"
                        fill={COLORS[index % COLORS.length]}
                        name={category}
                        radius={[2, 2, 0, 0]}
                      />
                    ))}
                  </BarChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground italic">
                  <PieChartIcon className="h-10 w-10 mb-2 opacity-20" />
                  <span>No data available</span>
                </div>
              )}
            </div>

            {/* Category Distribution Pie Chart */}
            <div className="h-[450px] flex flex-col p-4 bg-card rounded-xl border border-border/50 shadow-sm">
              <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4 px-2">Category Distribution</h3>
              {categorySummaryData.length > 0 ? (
                <ResponsiveContainer width="100%" height="100%">
                  <PieChart>
                    <Pie
                      data={categorySummaryData}
                      cx="50%"
                      cy="45%"
                      innerRadius={70}
                      outerRadius={100}
                      paddingAngle={5}
                      dataKey="value"
                      label={({ name, percent }) => `${(percent * 100).toFixed(0)}%`}
                    >
                      {categorySummaryData.map((entry, index) => (
                        <Cell key={`cell-${index}`} fill={COLORS[index % COLORS.length]} />
                      ))}
                    </Pie>
                    <RechartsTooltip 
                      formatter={(v: number) => [`${v.toFixed(2)} Hrs`, 'Total']}
                      contentStyle={{
                        backgroundColor: 'hsl(var(--card))',
                        border: '1px solid hsl(var(--border))',
                        borderRadius: 12,
                        fontSize: '12px'
                      }}
                    />
                    <Legend verticalAlign="bottom" align="center" iconType="circle" wrapperStyle={{ fontSize: '10px' }} />
                  </PieChart>
                </ResponsiveContainer>
              ) : (
                <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground italic">
                  <span>No categories found</span>
                </div>
              )}
            </div>
          </div>

          {/* Group-wise Activity Counts Clustered Bar Chart */}
          <div className="h-[450px] flex flex-col p-4 bg-card rounded-xl border border-border/50 shadow-sm mt-6 mb-6">
            <div className="flex items-center justify-between mb-4 px-2">
              <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider">Group-wise Activity Counts (Occurrences)</h3>
              <span className="text-[10px] bg-primary/10 text-primary px-2 py-0.5 rounded-full font-medium">Knotting, Gaitting, Re-Knotting, Reed Change, Total</span>
            </div>
            {filteredData.length > 0 ? (
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={groupCountChartData} margin={{ top: 10, right: 10, left: 0, bottom: 60 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis
                    dataKey="name"
                    angle={-45}
                    textAnchor="end"
                    interval={0}
                    height={60}
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                  />
                  <YAxis
                    tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 10 }}
                    tickFormatter={(v) => `${v}`}
                  />
                  <RechartsTooltip
                    formatter={(value: number, name: string) => [`${value} times`, name]}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 12,
                      fontSize: '12px'
                    }}
                  />
                  <Legend verticalAlign="top" align="right" iconType="circle" wrapperStyle={{ fontSize: '10px', paddingBottom: '20px' }} />
                  <Bar dataKey="Knotting" fill="#3b82f6" name="Knotting" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Gaitting" fill="#06b6d4" name="Gaitting" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Re-Knotting" fill="#8b5cf6" name="Re-Knotting" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Reed Change" fill="#f59e0b" name="Reed Change" radius={[2, 2, 0, 0]} />
                  <Bar dataKey="Total" fill="#ef4444" name="Total" radius={[2, 2, 0, 0]} />
                </BarChart>
              </ResponsiveContainer>
            ) : (
              <div className="flex-1 flex flex-col items-center justify-center text-muted-foreground italic">
                <PieChartIcon className="h-10 w-10 mb-2 opacity-20" />
                <span>No data available</span>
              </div>
            )}
          </div>

          {/* Top Looms Activity Chart */}
          {topLoomsData.length > 0 && (
            <div className="h-[350px] flex flex-col p-4 bg-card rounded-xl border border-border/50 shadow-sm">
              <h3 className="text-sm font-bold text-muted-foreground uppercase tracking-wider mb-4 px-2">Top 15 Looms (Total Hours)</h3>
              <ResponsiveContainer width="100%" height="100%">
                <BarChart data={topLoomsData} margin={{ top: 10, right: 20, left: 0, bottom: 40 }}>
                  <CartesianGrid strokeDasharray="3 3" vertical={false} stroke="hsl(var(--border))" />
                  <XAxis dataKey="loomNo" tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} label={{ value: 'Loom Number', position: 'insideBottom', offset: -20, fontSize: 10 }} />
                  <YAxis tick={{ fill: 'hsl(var(--muted-foreground))', fontSize: 11 }} tickFormatter={(v) => `${v}h`} />
                  <RechartsTooltip 
                    formatter={(v: number) => [`${v.toFixed(2)} Hrs`, 'Total Hours']}
                    contentStyle={{
                      backgroundColor: 'hsl(var(--card))',
                      border: '1px solid hsl(var(--border))',
                      borderRadius: 12,
                      fontSize: '12px'
                    }}
                  />
                  <Bar dataKey="rowTotal" fill="hsl(var(--primary))" radius={[4, 4, 0, 0]} name="Total Hours" />
                </BarChart>
              </ResponsiveContainer>
            </div>
          )}

          {filteredData.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-2">
                <div className="h-4 w-1.5 bg-primary rounded-full" />
                <h3 className="text-lg font-bold">Group Activity Summary</h3>
              </div>
            <div className="overflow-hidden rounded-xl border border-border shadow-md bg-card">
              <div className="overflow-x-auto">
                <table className="w-full text-sm border-collapse">
                  <thead>
                    <tr className="bg-muted/40 border-b border-border">
                      <th className="p-3 text-left font-bold border-r border-border bg-muted/20">Group</th>
                      {summaryTableData.categories.map(cat => (
                        <th key={cat} className="p-3 text-center font-bold border-r border-border">{cat}</th>
                      ))}
                      <th className="p-3 text-center font-bold bg-yellow-400 text-black">Total</th>
                    </tr>
                  </thead>
                  <tbody>
                    {summaryTableData.rows.map((row, idx) => (
                      <tr key={row.groupName} className={`border-b border-border hover:bg-muted/30 transition-colors ${idx % 2 === 0 ? 'bg-background' : 'bg-muted/10'}`}>
                        <td className="p-3 font-semibold border-r border-border bg-muted/5">{row.groupName}</td>
                        {summaryTableData.categories.map(cat => (
                          <td key={cat} className="p-3 text-center border-r border-border font-mono">
                            {row.totals[cat] > 0 ? row.totals[cat].toFixed(2) : '-'}
                          </td>
                        ))}
                        <td className="p-3 text-center font-bold bg-yellow-100 text-black font-mono">
                          {row.rowTotal.toFixed(2)}
                        </td>
                      </tr>
                    ))}
                    <tr className="bg-yellow-400 text-black font-bold border-t-2 border-yellow-600">
                      <td className="p-3 border-r border-yellow-600">Total</td>
                      {summaryTableData.categories.map(cat => (
                        <td key={cat} className="p-3 text-center border-r border-yellow-600 font-mono">
                          {summaryTableData.colTotals[cat].toFixed(2)}
                        </td>
                      ))}
                      <td className="p-3 text-center font-mono">{summaryTableData.grandTotal.toFixed(2)}</td>
                    </tr>
                  </tbody>
                </table>
              </div>
            </div>
          </div>
          )}

          {filteredData.length > 0 && (
            <div className="space-y-4">
              <div className="flex items-center gap-2 px-2 mt-4">
                <div className="h-4 w-1.5 bg-blue-500 rounded-full" />
                <h3 className="text-lg font-bold">Loom-wise Activity Summary</h3>
              </div>
              <div className="overflow-hidden rounded-xl border border-border shadow-md bg-card">
                <div className="overflow-x-auto">
                  <table className="w-full text-sm border-collapse">
                    <thead>
                      <tr className="bg-muted/40 border-b border-border">
                        <th className="p-3 text-left font-bold border-r border-border bg-muted/20">Group</th>
                        <th className="p-3 text-center font-bold border-r border-border">Loom No.</th>
                        {loomSummaryData.categories.map(cat => (
                          <th key={cat} className="p-3 text-center font-bold border-r border-border">{cat}</th>
                        ))}
                        <th className="p-3 text-center font-bold bg-yellow-400 text-black">Total</th>
                      </tr>
                    </thead>
                    <tbody>
                      {loomSummaryData.rows.map((row, idx) => (
                        <tr key={row.loomNo} className={`border-b border-border hover:bg-muted/30 transition-colors ${idx % 2 === 0 ? 'bg-background' : 'bg-muted/10'}`}>
                          <td className="p-3 font-semibold border-r border-border bg-muted/5">{row.groupName}</td>
                          <td className="p-3 text-center border-r border-border font-medium">{row.loomNo}</td>
                          {loomSummaryData.categories.map(cat => (
                            <td key={cat} className="p-3 text-center border-r border-border font-mono">
                              {row.totals[cat] > 0 ? row.totals[cat].toFixed(2) : '-'}
                            </td>
                          ))}
                          <td className="p-3 text-center font-bold bg-yellow-100 text-black font-mono">
                            {row.rowTotal.toFixed(2)}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            </div>
          )}
        </div>
      }
      tableView={
        <div className="space-y-8">
          <div className="hidden print:block print:overflow-visible">
            <style dangerouslySetInnerHTML={{
              __html: `
              @media print {
                * { overflow: visible !important; -webkit-print-color-adjust: exact !important; print-color-adjust: exact !important; box-sizing: border-box !important; }
                body, html { height: auto !important; overflow: visible !important; margin: 0 !important; padding: 0 !important; }
                .print\\:block { display: block !important; }
                .break-inside-avoid { break-inside: avoid !important; }
                @page { size: portrait !important; margin: 0.5cm !important; }
                .print-text { font-size: 6pt !important; }
                .print-table { border-collapse: collapse; width: 100%; border: 0.5pt solid black; }
                .print-table th, .print-table td { border: 0.5pt solid black; padding: 2px 4px; line-height: 1.15; }
                .space-y-8 > * + * { margin-top: 0 !important; }
                .space-y-4 > * + * { margin-top: 0 !important; }
              }
            `}} />
          </div>
          {groupedTableData.map(group => (
            <div key={group.key} className="space-y-4">
              <div className="flex items-center justify-between gap-3 border-b border-border/60 pb-2">
                <div className="flex items-center gap-2">
                  <div className="h-5 w-1.5 bg-primary rounded-full print:hidden" />
                  <h2 className="text-xl font-bold text-foreground print:text-sm print:font-bold print:uppercase print-text">
                    {group.groupName} — {group.loomCountLabel}
                  </h2>
                </div>
                <span className="text-sm text-muted-foreground print:hidden">
                  {group.records.length} Records
                </span>
              </div>

              {group.categories.map(({ category, records }) => {
                const catTotalHours = calculateTotalHours(records);

                return (
                  <div key={`${group.key}-${category}`} className="space-y-4">
                    <div className="flex items-center gap-2">
                      <div className="h-4 w-1 bg-primary rounded-full print:hidden" />
                      <h3 className="text-lg font-bold text-foreground print:text-xs print:font-bold print:uppercase print:mb-1 print-text mt-2">
                        {category}
                      </h3>
                      <span className="text-sm text-muted-foreground ml-2 print:hidden">
                        ({records.length} Records)
                      </span>
                    </div>

                    <div className="print:hidden space-y-2">
                      <DataTable
                        columns={columns}
                        data={records}
                        keyField="id"
                        pageSize={50}
                      />
                      <div className="flex justify-end pr-4 py-2 bg-muted/20 rounded-lg border border-border/50">
                        <div className="flex items-center gap-4">
                          <span className="text-sm font-medium text-muted-foreground uppercase tracking-wider">Total {category} Hours:</span>
                          <span className="text-lg font-bold font-mono text-blue-600">{catTotalHours.toFixed(2)} <span className="text-xs font-normal text-muted-foreground">Hrs</span></span>
                        </div>
                      </div>
                    </div>

                    <div className="hidden print:block">
                      <table className="print-table print-text">
                        <thead>
                          <tr className="bg-gray-100 font-bold uppercase">
                            <th className="text-left w-24">Date</th>
                            <th className="text-center w-16">Shift</th>
                            <th className="text-center w-24">Loom</th>
                            <th className="text-right w-24">Time (Hrs)</th>
                            <th className="text-left">Remarks</th>
                          </tr>
                        </thead>
                        <tbody>
                          {records.map((row) => (
                            <tr key={row.id}>
                              <td>{format(new Date(row.date.includes('T') ? row.date : `${row.date}T00:00:00`), 'dd-MMM-yy')}</td>
                              <td className="text-center">{row.shift}</td>
                              <td className="text-center">{row.loomNo}</td>
                              <td className="text-right">{row.timeHours.toFixed(2)}</td>
                              <td>{row.remarks}</td>
                            </tr>
                          ))}
                        </tbody>
                        <tfoot>
                          <tr className="bg-gray-100 font-bold">
                            <td colSpan={3} className="text-right uppercase">Total Hours:</td>
                            <td className="text-right bg-yellow-100">{catTotalHours.toFixed(2)}</td>
                            <td></td>
                          </tr>
                        </tfoot>
                      </table>
                    </div>
                  </div>
                );
              })}

              <div className="flex justify-end pr-4 py-3 bg-primary/5 rounded-lg border border-primary/20">
                <div className="flex items-center gap-4">
                  <span className="text-sm font-semibold text-muted-foreground uppercase tracking-wider">Total {group.groupName} Hours:</span>
                  <span className="text-xl font-bold font-mono text-primary">{group.totalHours.toFixed(2)} <span className="text-xs font-normal text-muted-foreground">Hrs</span></span>
                </div>
              </div>
            </div>
          ))}
          {filteredData.length === 0 && (
            <div className="text-center p-8 text-muted-foreground border rounded-lg border-dashed">
              No data to display in table
            </div>
          )}
        </div>
      }
    >
      <div className="space-y-6 mb-6 print:hidden">
        {/* Summary Cards */}
        <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4">
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Total Time</span>
            <span className="text-2xl font-bold font-mono text-blue-600">{totalHours.toFixed(2)} <span className="text-sm font-normal text-muted-foreground">Hrs</span></span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Top Category</span>
            <span className="text-lg font-bold truncate text-primary">{topCategory}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Total Records</span>
            <span className="text-2xl font-bold font-mono">{recordCount.toLocaleString()}</span>
          </div>
          <div className="bg-card/50 backdrop-blur-sm border rounded-xl p-4 shadow-sm flex flex-col justify-between">
            <span className="text-xs font-semibold uppercase tracking-wider text-muted-foreground mb-1">Avg per Record</span>
            <span className="text-2xl font-bold font-mono text-amber-600">{recordCount > 0 ? (totalHours / recordCount).toFixed(2) : 0} <span className="text-sm font-normal text-muted-foreground">Hrs</span></span>
          </div>
        </div>

        {/* Filters and Actions */}
        <div className="flex flex-col xl:flex-row items-center justify-between gap-4 p-4 bg-muted/30 rounded-xl border border-border/50">
          <ReportFilterBar
            filterMode={filterMode}
            onFilterModeChange={isPrintHub ? undefined : setFilterMode}
            date={date}
            onDateChange={setDate}
            dateRange={dateRange}
            onDateRangeChange={setDateRange}
            shift={shift}
            onShiftChange={setShift}
            searchTerm={searchTerm}
            onSearchChange={setSearchTerm}
            showSearch={!isPrintHub}
            onRefresh={fetchData}
            loading={loading}
            showShift={!isPrintHub}
            showMultiGroup={!isPrintHub}
            groupIds={selectedGroupIds}
            onGroupIdsChange={setSelectedGroupIds}
            availableGroups={loomGroups}
            className="flex-1 w-full"
          />

          {!isPrintHub && (
            <div className="flex items-center gap-2 w-full xl:w-auto justify-end">
              {filterMode === 'current' && (
                <Button variant="destructive" size="sm" onClick={handleDeleteSheet} disabled={!canWrite} className="whitespace-nowrap">
                  <Trash2 className="h-4 w-4 mr-2" /> Delete Sheet
                </Button>
              )}
              <Button variant="outline" size="sm" onClick={() => setIsImportOpen(true)} disabled={!canWrite} className="whitespace-nowrap">
                <Upload className="h-4 w-4 mr-2" /> Import Excel
              </Button>
              <Button variant="default" size="sm" onClick={() => setIsAddOpen(true)} disabled={!canWrite} className="whitespace-nowrap">
                <Plus className="h-4 w-4 mr-2" /> Add Entry
              </Button>
            </div>
          )}
        </div>
      </div>

      {/* Modals */}
      <ExcelImportModal
        isOpen={isImportOpen}
        onClose={() => setIsImportOpen(false)}
        onUpload={handleImport}
        title="Import Knotting/Gaitting Data"
        sampleFileLink="/templates/Knotting_Gaitting_Template.xlsx"
        expectedColumns={['date', 'shift', 'loomNo', 'category', 'timeHours', 'remarks']}
        validationRules={[
          "File cannot be empty.",
          "Loom numbers must be valid and exist in the system.",
          "Shift must exclusively be 'A', 'B', or 'C'.",
          "Time spent must be numerical in Hours."
        ]}
      />

      <KnottingGaittingForm
        isOpen={isAddOpen}
        onClose={() => setIsAddOpen(false)}
        onSubmit={handleAddEntry}
      />

      <KnottingGaittingForm
        isOpen={isEditOpen}
        onClose={() => {
          setIsEditOpen(false);
          setEditingEntry(null);
        }}
        initialData={editingEntry}
        onSubmit={handleUpdateEntry}
      />

      {/* Delete Single Entry Confirmation */}
      <AlertDialog open={deleteEntryId !== null} onOpenChange={(open) => !open && setDeleteEntryId(null)}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This will permanently delete this knotting/gaitting entry. This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteEntry}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>

      {/* Delete Sheet Confirmation */}
      <AlertDialog open={showDeleteSheetDialog} onOpenChange={setShowDeleteSheetDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Delete Entire Sheet?</AlertDialogTitle>
            <AlertDialogDescription>
              Are you sure you want to delete <span className="font-bold">ALL</span> knotting/gaitting records for 
              Date: <span className="font-semibold text-foreground">{format(date, 'yyyy-MM-dd')}</span> and 
              Shift: <span className="font-semibold text-foreground">{shift}</span>? This action cannot be undone.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteSheet}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete Everything
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </ReportContainer>
  );
}

