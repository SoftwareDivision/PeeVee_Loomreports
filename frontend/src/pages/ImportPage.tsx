import { useState, useEffect } from 'react';
import * as XLSX from 'xlsx';
import { motion } from 'framer-motion';
import { ExcelUpload } from '@/components/import/ExcelUpload';
import { GlassCard } from '@/components/ui/glass-card';
import { FileSpreadsheet, Info, CheckCircle2, Edit2, Save, X, Search, Loader2, ArrowLeft, Trash2 } from 'lucide-react';
import type { ExcelImportResult, DailyProduction } from '@/types';
import { toast } from 'sonner';
import { getProductions, updateProduction, deleteShiftData } from '@/services/productionService';
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table";
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select";
import { format } from 'date-fns';
import { TablePagination } from '@/components/ui/table-pagination';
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

export default function ImportPage() {
  // Production Data State
  const [productions, setProductions] = useState<DailyProduction[]>([]);
  const [loading, setLoading] = useState(false);
  const [dateFilter, setDateFilter] = useState(format(new Date(), 'yyyy-MM-dd'));
  const [shiftFilter, setShiftFilter] = useState<string>('all');

  // Pagination State
  const [currentPage, setCurrentPage] = useState(1);
  const [itemsPerPage, setItemsPerPage] = useState(10);

  // Editing State
  const [editingId, setEditingId] = useState<number | null>(null);
  const [editForm, setEditForm] = useState<DailyProduction | null>(null);

  // Dialog State
  const [showDeleteDialog, setShowDeleteDialog] = useState(false);

  // Column Filters State
  const [columnFilters, setColumnFilters] = useState({
    loomNo: '',
    shiftName: '',
    sortNo: '',
    rpm: '',
    efficiency: '',
    productionMeters: '',
    productionPick: '',
    epi: '',
    ppi: '',
    warpCmpf: '',
    weftCmpf: '',
    totalCmpf: ''
  });

  const handleFilterChange = (field: string, value: string) => {
    setColumnFilters(prev => ({ ...prev, [field]: value }));
    setCurrentPage(1); // Reset to first page on filter change
  };

  const fetchProductions = async () => {
    try {
      setLoading(true);
      const shift = shiftFilter === 'all' ? undefined : shiftFilter;
      const data = await getProductions(dateFilter, shift);
      setProductions(data);
      setCurrentPage(1); // Reset to first page
    } catch (error) {
      toast.error('Failed to fetch production data');
      console.error(error);
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    fetchProductions();
  }, [dateFilter, shiftFilter]);

  const handleImportComplete = (results: ExcelImportResult[]) => {
    const successCount = results.filter(r => r.success).length;
    const failCount = results.length - successCount;

    if (successCount > 0) {
      toast.success(`Successfully imported data from ${successCount} file(s)`);
      fetchProductions();
    }
    if (failCount > 0) {
      toast.error(`Failed to import ${failCount} file(s)`);
    }
  };

  const handleEdit = (prod: DailyProduction) => {
    setEditingId(prod.productionId!);
    setEditForm({ ...prod });
  };

  const handleCancelEdit = () => {
    setEditingId(null);
    setEditForm(null);
  };

  const handleSaveEdit = async () => {
    if (!editForm || !editingId) return;

    try {
      await updateProduction(editingId, editForm);
      toast.success('Record updated successfully');
      setProductions(prev => prev.map(p => p.productionId === editingId ? editForm : p));
      setEditingId(null);
      setEditForm(null);
    } catch (error) {
      toast.error('Failed to update record');
    }
  };

  const handleDeleteShift = async () => {
    if (shiftFilter === 'all') {
      toast.error('Please select a specific shift to delete.');
      return;
    }

    setShowDeleteDialog(true);
  };

  const confirmDeleteShift = async () => {
    try {
      setLoading(true);
      await deleteShiftData(dateFilter, shiftFilter);
      toast.success('Shift data deleted successfully');
      await fetchProductions();
    } catch (error) {
      toast.error(error instanceof Error ? error.message : 'Failed to delete shift data');
    } finally {
      setLoading(false);
      setShowDeleteDialog(false);
    }
  };

  const handleInputChange = (field: keyof DailyProduction, value: string | number) => {
    if (!editForm) return;
    setEditForm({ ...editForm, [field]: value });
  };

  const handleExportExcel = () => {
    try {
      if (filteredProductions.length === 0) {
        toast.error('No data available to export');
        return;
      }

      // Format data for Excel with required headings for re-import
      const exportData = filteredProductions.map(prod => ({
        'Loom No': prod.loomNo,
        'Sort No': prod.sortNo || '',
        'Meter': prod.productionMeters ? Number(prod.productionMeters.toFixed(2)) : 0,
        'Efficiency': prod.efficiency ? Number(prod.efficiency.toFixed(2)) : 0,
        'Pick': prod.productionPick || 0,
        'Time': prod.runMinutes ? Number((prod.runMinutes / 60).toFixed(2)) : 0,
        'Warp CMPF': prod.warpCmpf !== undefined && prod.warpCmpf !== null ? Number(prod.warpCmpf.toFixed(2)) : '',
        'Weft CMPF': prod.weftCmpf !== undefined && prod.weftCmpf !== null ? Number(prod.weftCmpf.toFixed(2)) : '',
        'Total CMPF': prod.totalCmpf !== undefined && prod.totalCmpf !== null ? Number(prod.totalCmpf.toFixed(2)) : ''
      }));

      // Create Worksheet
      const ws = XLSX.utils.json_to_sheet(exportData);
      
      // Set column widths for better readability
      const wscols = [
        { wch: 12 }, // Loom No
        { wch: 15 }, // Sort No
        { wch: 12 }, // Meter
        { wch: 12 }, // Efficiency
        { wch: 12 }, // Pick
        { wch: 10 }, // Time
        { wch: 12 }, // Warp CMPF
        { wch: 12 }, // Weft CMPF
        { wch: 12 }  // Total CMPF
      ];
      ws['!cols'] = wscols;

      // Create Workbook
      const wb = XLSX.utils.book_new();
      XLSX.utils.book_append_sheet(wb, ws, 'Production Data');

      // Generate filename based on filters - format yyyy-MM-dd_Shift.xlsx
      const shiftStr = shiftFilter === 'all' ? 'All' : shiftFilter;
      const fileName = `${dateFilter}_${shiftStr}.xlsx`;

      // Trigger download
      XLSX.writeFile(wb, fileName);
      toast.success('Excel file exported successfully');
    } catch (error) {
      console.error('Export error:', error);
      toast.error('Failed to export Excel file');
    }
  };


  // Client-side Filtering Logic
  const filteredProductions = productions.filter(prod => {
    return Object.entries(columnFilters).every(([key, value]) => {
      if (!value) return true;
      const colValue = prod[key as keyof DailyProduction];
      if (colValue === null || colValue === undefined) return false;
      
      // Case-insensitive string match for non-numeric fields, or partial match for strings
      const strColValue = colValue.toString().toLowerCase();
      const strSearchValue = value.toLowerCase();
      
      return strColValue.includes(strSearchValue);
    });
  });

  // Pagination Logic
  const totalItems = filteredProductions.length;
  const totalPages = Math.ceil(totalItems / itemsPerPage);
  const currentData = filteredProductions.slice((currentPage - 1) * itemsPerPage, currentPage * itemsPerPage);

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-start sm:items-center gap-4"
      >
        <Button variant="ghost" size="icon" className="shrink-0 mt-1 sm:mt-0" onClick={() => window.history.back()}>
          <ArrowLeft className="h-6 w-6" />
        </Button>
        <div>
          <h1 className="text-2xl md:text-3xl font-bold">Import Production Data</h1>
          <p className="text-muted-foreground">Upload CSV or Excel files from TMS to import shift data</p>
        </div>
      </motion.div>

      <div className="space-y-6">
        {/* Upload Section */}
        <div className="max-w-4xl mx-auto w-full">
          <ExcelUpload
            onImportComplete={handleImportComplete}
            validationRules={[
              "Efficiency must be between 0-100%.",
              "Time cannot exceed 24 hours.",
              "Negative production values will be rejected.",
              "Loom numbers must exist in the Loom Master database.",
              "Duplicate files (same filename) will be rejected to prevent double-entry."
            ]}
          />
        </div>

        {/* Editable Data Table Section - Full Width */}
        <motion.div
          initial={{ opacity: 0, y: 20 }}
          animate={{ opacity: 1, y: 0 }}
          transition={{ delay: 0.2 }}
          className="w-full"
        >
            <GlassCard className="p-6">
              <div className="flex flex-col sm:flex-row justify-between items-start sm:items-center gap-4 mb-6">
                <div>
                  <h2 className="text-xl font-semibold">Daily Production Data</h2>
                  <p className="text-sm text-muted-foreground">View and edit uploaded production records</p>
                </div>

                {/* Filters */}
                <div className="flex items-center gap-2 w-full sm:w-auto">
                  <div className="min-w-[130px] sm:w-[150px]">
                    <Label htmlFor="date-filter" className="sr-only">Date</Label>
                    <Input
                      id="date-filter"
                      type="date"
                      value={dateFilter}
                      onChange={(e) => setDateFilter(e.target.value)}
                      className="h-9"
                    />
                  </div>
                  <div className="min-w-[100px] sm:w-[120px]">
                    <Select value={shiftFilter} onValueChange={setShiftFilter}>
                      <SelectTrigger className="h-9">
                        <SelectValue placeholder="Shift" />
                      </SelectTrigger>
                      <SelectContent>
                        <SelectItem value="all">All Shifts</SelectItem>
                        <SelectItem value="A">Shift A</SelectItem>
                        <SelectItem value="B">Shift B</SelectItem>
                        <SelectItem value="C">Shift C</SelectItem>
                      </SelectContent>
                    </Select>
                  </div>
                  <div className="flex items-center gap-2 shrink-0">
                    <Button variant="outline" size="sm" className="h-9 px-3" onClick={fetchProductions} disabled={loading}>
                      {loading ? <Loader2 className="h-4 w-4 animate-spin mr-2" /> : <Search className="h-4 w-4 mr-2" />}
                      Search
                    </Button>
                    
                    <Button 
                      variant="destructive" 
                      size="icon" 
                      className="h-9 w-9 shrink-0" 
                      onClick={handleDeleteShift} 
                      disabled={loading || shiftFilter === 'all' || productions.length === 0}
                      title="Delete all records for this date and shift"
                    >
                      <Trash2 className="h-4 w-4" />
                    </Button>

                    <Button 
                      variant="outline" 
                      size="sm" 
                      className="h-9 px-3 border-primary/30 hover:bg-primary/10 text-primary" 
                      onClick={handleExportExcel}
                      disabled={loading || filteredProductions.length === 0}
                      title="Export current filtered data to Excel"
                    >
                      <FileSpreadsheet className="h-4 w-4 mr-2" />
                      Export Excel
                    </Button>
                  </div>
                </div>
              </div>

              <div className="rounded-md border border-border/50 overflow-hidden mb-4 overflow-x-auto lg:overflow-x-visible">
                <Table>
                    <TableHeader>
                      <TableRow className="divide-x divide-border/30">
                        <TableHead className="py-2 px-2 text-xs font-semibold">Loom</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Shift</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold min-w-[120px]">Sort</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">RPM</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Eff (%)</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Prod (Mtr)</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Picks</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">EPI</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">PPI</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Warp CMPF</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Weft CMPF</TableHead>
                        <TableHead className="py-2 px-2 text-xs font-semibold">Total CMPF</TableHead>
                        <TableHead className="text-right py-2 px-2 text-xs font-semibold">Actions</TableHead>
                      </TableRow>
                      {/* Filter Row */}
                      <TableRow className="bg-muted/20 border-t-0 divide-x divide-border/20">
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Loom..." 
                            value={columnFilters.loomNo}
                            onChange={(e) => handleFilterChange('loomNo', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Shift..." 
                            value={columnFilters.shiftName}
                            onChange={(e) => handleFilterChange('shiftName', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Sort..." 
                            value={columnFilters.sortNo}
                            onChange={(e) => handleFilterChange('sortNo', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="RPM..." 
                            value={columnFilters.rpm}
                            onChange={(e) => handleFilterChange('rpm', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Eff..." 
                            value={columnFilters.efficiency}
                            onChange={(e) => handleFilterChange('efficiency', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Prod..." 
                            value={columnFilters.productionMeters}
                            onChange={(e) => handleFilterChange('productionMeters', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Picks..." 
                            value={columnFilters.productionPick}
                            onChange={(e) => handleFilterChange('productionPick', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="EPI..." 
                            value={columnFilters.epi}
                            onChange={(e) => handleFilterChange('epi', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="PPI..." 
                            value={columnFilters.ppi}
                            onChange={(e) => handleFilterChange('ppi', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Warp..." 
                            value={columnFilters.warpCmpf}
                            onChange={(e) => handleFilterChange('warpCmpf', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Weft..." 
                            value={columnFilters.weftCmpf}
                            onChange={(e) => handleFilterChange('weftCmpf', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5">
                          <Input 
                            placeholder="Total..." 
                            value={columnFilters.totalCmpf}
                            onChange={(e) => handleFilterChange('totalCmpf', e.target.value)}
                            className="h-7 text-[10px] bg-background/40 border-none shadow-none focus-visible:ring-1 px-2"
                          />
                        </TableCell>
                        <TableCell className="py-1 px-1.5 text-right">
                          <Button 
                            variant="ghost" 
                            size="sm" 
                            className="h-6 w-6 p-0 text-muted-foreground hover:text-foreground mx-auto flex items-center justify-center"
                            onClick={() => setColumnFilters({
                              loomNo: '', shiftName: '', sortNo: '', rpm: '', efficiency: '',
                              productionMeters: '', productionPick: '', epi: '', ppi: '',
                              warpCmpf: '', weftCmpf: '', totalCmpf: ''
                            })}
                            title="Clear all filters"
                          >
                            <X className="h-3 w-3" />
                          </Button>
                        </TableCell>
                      </TableRow>
                    </TableHeader>
                    <TableBody>
                      {loading ? (
                        <TableRow>
                          <TableCell colSpan={13} className="h-24 text-center">
                            <Loader2 className="h-6 w-6 animate-spin mx-auto text-primary" />
                            <span className="text-xs text-muted-foreground mt-2 block">Loading data...</span>
                          </TableCell>
                        </TableRow>
                      ) : filteredProductions.length === 0 ? (
                        <TableRow>
                          <TableCell colSpan={13} className="h-24 text-center text-muted-foreground">
                            No production data matches the current filters.
                          </TableCell>
                        </TableRow>
                      ) : (
                        currentData.map((row) => (
                          <TableRow key={row.productionId}>
                            {editingId === row.productionId ? (
                              <>
                                <TableCell>
                                  <Input
                                    value={editForm?.loomNo}
                                    onChange={(e) => handleInputChange('loomNo', e.target.value)}
                                    className="w-16 h-8"
                                  />
                                </TableCell>
                                <TableCell>{row.shiftName}</TableCell>
                                <TableCell>
                                  <Input
                                    value={editForm?.sortNo || ''}
                                    onChange={(e) => handleInputChange('sortNo', e.target.value)}
                                    className="w-20 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    value={editForm?.rpm || 0}
                                    onChange={(e) => handleInputChange('rpm', parseInt(e.target.value) || 0)}
                                    className="w-16 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    step="0.1"
                                    value={editForm?.efficiency || 0}
                                    onChange={(e) => handleInputChange('efficiency', parseFloat(e.target.value) || 0)}
                                    className="w-20 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    value={editForm?.productionMeters || 0}
                                    onChange={(e) => handleInputChange('productionMeters', parseFloat(e.target.value) || 0)}
                                    className="w-24 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    value={editForm?.productionPick || 0}
                                    onChange={(e) => handleInputChange('productionPick', parseFloat(e.target.value) || 0)}
                                    className="w-24 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    step="0.1"
                                    value={editForm?.epi || 0}
                                    onChange={(e) => handleInputChange('epi', parseFloat(e.target.value) || 0)}
                                    className="w-16 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    step="0.1"
                                    value={editForm?.ppi || 0}
                                    onChange={(e) => handleInputChange('ppi', parseFloat(e.target.value) || 0)}
                                    className="w-16 h-8"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={editForm?.warpCmpf !== undefined && editForm?.warpCmpf !== null ? editForm.warpCmpf : ''}
                                    onChange={(e) => handleInputChange('warpCmpf', e.target.value === '' ? null : parseFloat(e.target.value))}
                                    className="w-16 h-8"
                                    placeholder="Warp"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={editForm?.weftCmpf !== undefined && editForm?.weftCmpf !== null ? editForm.weftCmpf : ''}
                                    onChange={(e) => handleInputChange('weftCmpf', e.target.value === '' ? null : parseFloat(e.target.value))}
                                    className="w-16 h-8"
                                    placeholder="Weft"
                                  />
                                </TableCell>
                                <TableCell>
                                  <Input
                                    type="number"
                                    step="0.01"
                                    value={editForm?.totalCmpf !== undefined && editForm?.totalCmpf !== null ? editForm.totalCmpf : ''}
                                    onChange={(e) => handleInputChange('totalCmpf', e.target.value === '' ? null : parseFloat(e.target.value))}
                                    className="w-16 h-8"
                                    placeholder="Total"
                                  />
                                </TableCell>
                                <TableCell className="text-right">
                                  <div className="flex justify-end gap-2">
                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-success" onClick={handleSaveEdit}>
                                      <Save className="h-4 w-4" />
                                    </Button>
                                    <Button size="icon" variant="ghost" className="h-8 w-8 text-destructive" onClick={handleCancelEdit}>
                                      <X className="h-4 w-4" />
                                    </Button>
                                  </div>
                                </TableCell>
                              </>
                            ) : (
                              <>
                                <TableCell className="py-2 px-2 text-xs font-medium">{row.loomNo}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{row.shiftName}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{row.sortNo || '-'}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{row.rpm}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">
                                  <span className={
                                    (row.efficiency || 0) >= 90 ? "text-success" :
                                      (row.efficiency || 0) >= 80 ? "text-warning" : "text-destructive"
                                  }>
                                    {row.efficiency?.toFixed(2)}%
                                  </span>
                                </TableCell>
                                <TableCell className="py-2 px-2 text-xs">{row.productionMeters?.toFixed(2)}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{row.productionPick?.toLocaleString()}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{(row.epi !== null && row.epi !== undefined) ? row.epi : '-'}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{(row.ppi !== null && row.ppi !== undefined) ? row.ppi : '-'}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{(row.warpCmpf !== null && row.warpCmpf !== undefined) ? row.warpCmpf : '-'}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{(row.weftCmpf !== null && row.weftCmpf !== undefined) ? row.weftCmpf : '-'}</TableCell>
                                <TableCell className="py-2 px-2 text-xs">{(row.totalCmpf !== null && row.totalCmpf !== undefined) ? row.totalCmpf : '-'}</TableCell>
                                <TableCell className="text-right py-2 px-2">
                                  <Button size="icon" variant="ghost" className="h-7 w-7" onClick={() => handleEdit(row)}>
                                    <Edit2 className="h-4 w-4" />
                                  </Button>
                                </TableCell>
                              </>
                            )}
                          </TableRow>
                        ))
                      )}
                    </TableBody>
                  </Table>
                </div>

              {/* Pagination Controls */}
              {filteredProductions.length > 0 && (
                <TablePagination
                  currentPage={currentPage}
                  totalPages={totalPages}
                  totalItems={totalItems}
                  itemsPerPage={itemsPerPage}
                  onPageChange={setCurrentPage}
                  onItemsPerPageChange={setItemsPerPage}
                />
              )}
            </GlassCard>
          </motion.div>

          {/* Instructions Column (Moved below table in stacked/grid layout) */}
          <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.3 }}
            >
              <GlassCard className="p-6 h-full">
                <div className="flex items-center gap-2 mb-4">
                  <Info className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-foreground">File Format</h3>
                </div>
                <div className="space-y-3 text-sm text-muted-foreground">
                  <div>
                    <p className="mb-2">CSV filename pattern:</p>
                    <code className="block bg-accent px-3 py-2 rounded-lg text-foreground">
                      DD.MM.YY X.csv
                    </code>
                    <p className="text-xs mt-1">
                      Example: <code>01.12.25 A.csv</code>
                    </p>
                  </div>
                  <div>
                    <p className="mb-2">Excel filename pattern:</p>
                    <code className="block bg-accent px-3 py-2 rounded-lg text-foreground">
                      yyyy-MM-dd_Shift.xlsx
                    </code>
                    <p className="text-xs mt-1">
                      Example: <code>2024-01-15_A.xlsx</code>
                    </p>
                  </div>
                </div>
              </GlassCard>
            </motion.div>

            <motion.div
              initial={{ opacity: 0, y: 20 }}
              animate={{ opacity: 1, y: 0 }}
              transition={{ delay: 0.4 }}
            >
              <GlassCard className="p-6 h-full">
                <div className="flex items-center gap-2 mb-4">
                  <FileSpreadsheet className="h-5 w-5 text-primary" />
                  <h3 className="font-semibold text-foreground">Required Columns</h3>
                </div>
                <div className="space-y-4 text-sm">
                  <div className="grid grid-cols-2 gap-4">
                    <div>
                      <p className="font-medium text-foreground mb-2">CSV Columns:</p>
                      <ul className="space-y-1 text-xs">
                        {['loom', 'style', 'beam', 'RPM', 'effi', 'run', 'stop', 'prodpick', 'production'].map((col) => (
                          <li key={col} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3 w-3 text-success" />
                            <span className="text-muted-foreground">{col}</span>
                          </li>
                        ))}
                        {['warp_cmpf (optional)', 'weft_cmpf (optional)', 'total_cmpf (optional)'].map((col) => (
                          <li key={col} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3 w-3 text-primary/80" />
                            <span className="text-muted-foreground italic">{col}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                    <div>
                      <p className="font-medium text-foreground mb-2">Excel Columns:</p>
                      <ul className="space-y-1 text-xs">
                        {['Loom No', 'Sort No', 'Meter', 'Efficiency', 'Pick', 'Time'].map((col) => (
                          <li key={col} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3 w-3 text-success" />
                            <span className="text-muted-foreground">{col}</span>
                          </li>
                        ))}
                        {['Warp CMPF (optional)', 'Weft CMPF (optional)', 'Total CMPF (optional)'].map((col) => (
                          <li key={col} className="flex items-center gap-2">
                            <CheckCircle2 className="h-3 w-3 text-primary/80" />
                            <span className="text-muted-foreground italic">{col}</span>
                          </li>
                        ))}
                      </ul>
                    </div>
                  </div>
                </div>
              </GlassCard>
            </motion.div>
          </div>
        </div>

        <AlertDialog open={showDeleteDialog} onOpenChange={setShowDeleteDialog}>
        <AlertDialogContent>
          <AlertDialogHeader>
            <AlertDialogTitle>Are you absolutely sure?</AlertDialogTitle>
            <AlertDialogDescription>
              This action cannot be undone. This will permanently delete all production
              data for <span className="font-semibold text-foreground">{dateFilter}</span>, Shift <span className="font-semibold text-foreground">{shiftFilter}</span>.
            </AlertDialogDescription>
          </AlertDialogHeader>
          <AlertDialogFooter>
            <AlertDialogCancel>Cancel</AlertDialogCancel>
            <AlertDialogAction 
              onClick={confirmDeleteShift}
              className="bg-destructive text-destructive-foreground hover:bg-destructive/90"
            >
              Delete
            </AlertDialogAction>
          </AlertDialogFooter>
        </AlertDialogContent>
      </AlertDialog>
    </div>
  );
}
