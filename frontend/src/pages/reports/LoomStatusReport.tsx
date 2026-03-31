import { useState, useEffect, useMemo } from 'react';
import { Plus, Search, Edit, Trash2, Download, Upload, Printer, RefreshCw, Calendar } from 'lucide-react';
import { format } from 'date-fns';
import { getUtcNow } from '@/utils/dateUtils';
import { exportToExcel } from '@/utils/excelExport';
import { handlePrintReport } from '@/utils/printUtils';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GlassCard } from '@/components/ui/glass-card';
import { StatCard, StatsGrid } from '@/components/ui/stat-card';
import { TablePagination } from '@/components/ui/table-pagination';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { Tabs, TabsContent, TabsList, TabsTrigger } from "@/components/ui/tabs";
import { ScrollArea } from "@/components/ui/scroll-area";
import { MasterExcelUpload } from '@/components/masters/MasterExcelUpload';
import { LoomStatus } from '@/types/masters';
import { toast } from 'sonner';
import PermissionDeniedDialog from '@/components/common/PermissionDeniedDialog';
import { loomStatusService } from '@/services/loomStatusService';
import { getSortMasters } from '@/services/masterService';
import { useAuth } from '@/hooks/useAuth';

export default function LoomStatusReport() {
    const { canEditPage, canDeletePage, isAdmin } = useAuth();
    const canEdit = canEditPage('/masters/loomstatus');
    const canDelete = canDeletePage('/masters/loomstatus');

    const [isPermissionAlertOpen, setIsPermissionAlertOpen] = useState(false);

    const checkPermission = (type: 'edit' | 'delete', action: () => void) => {
        if (isAdmin) {
            action();
            return;
        }
        if (type === 'edit' && canEdit) {
            action();
            return;
        }
        if (type === 'delete' && canDelete) {
            action();
            return;
        }
        setIsPermissionAlertOpen(true);
    };

    const [loomStatuses, setLoomStatuses] = useState<LoomStatus[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [columnFilters, setColumnFilters] = useState({
        productionDate: '',
        shift: '',
        loomNo: '',
        sortNo: '',
        epi: '',
        ppi: '',
        description: ''
    });
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingStatus, setEditingStatus] = useState<LoomStatus | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [selectedDate, setSelectedDate] = useState<string>(format(getUtcNow(), 'yyyy-MM-dd'));
    const [selectedShift, setSelectedShift] = useState<string>('A'); // Default shift A
    const [isSyncing, setIsSyncing] = useState(false); // Sync in progress

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    // Form State
    const [formData, setFormData] = useState<Omit<LoomStatus, 'loomStatusId' | 'createdAt' | 'updatedAt'>>({
        productionDate: format(getUtcNow(), 'yyyy-MM-dd'),
        shift: 'A', // Default shift
        loomNo: 0,
        sortNo: '',
        epi: undefined,
        ppi: undefined,
        description: ''
    });

    // Calculate statistics
    const stats = useMemo(() => {
        if (!loomStatuses || loomStatuses.length === 0) {
            return {
                total: 0,
                uniqueLooms: 0,
                uniqueSorts: 0,
                avgEPI: '0',
                avgPPI: '0'
            };
        }

        const uniqueLooms = new Set(loomStatuses.map(ls => ls?.loomNo)).size;
        const uniqueSorts = new Set(loomStatuses.map(ls => ls?.sortNo)).size;
        const avgEPI = loomStatuses.length > 0 
            ? (loomStatuses.reduce((sum, ls) => sum + (ls?.epi || 0), 0) / loomStatuses.length).toFixed(2)
            : '0';
        const avgPPI = loomStatuses.length > 0
            ? (loomStatuses.reduce((sum, ls) => sum + (ls?.ppi || 0), 0) / loomStatuses.length).toFixed(2)
            : '0';

        return {
            total: loomStatuses.length,
            uniqueLooms,
            uniqueSorts,
            avgEPI,
            avgPPI
        };
    }, [loomStatuses]);

    const fetchLoomStatuses = async () => {
        setIsLoading(true);
        try {
            // Only pass shift if we want to filter by specific shift
            // For general viewing, don't filter by shift to show all data for the date
            const data = await loomStatusService.getLoomStatuses(selectedDate || undefined);
            setLoomStatuses(data);
            
            // Log for debugging
            console.log(`[LoomStatus] Fetched ${data?.length || 0} records for date: ${selectedDate}`);
            if (data && data.length > 0) {
                console.log('[LoomStatus] First record sample:', data[0]);
            }
        } catch (error: any) {
            // Better error logging
            console.error('[LoomStatus] Fetch error:', error);
            console.error('[LoomStatus] Error response:', error?.response);
            console.error('[LoomStatus] Error data:', error?.response?.data);
            
            // Extract meaningful error message
            let errorMessage = 'Failed to fetch loom status data';
            
            if (error?.response?.status === 401) {
                errorMessage = 'Unauthorized - Please login again';
            } else if (error?.response?.status === 403) {
                errorMessage = 'Access denied - You do not have permission to view this data';
            } else if (error?.response?.status === 500) {
                errorMessage = error?.response?.data?.message || 'Server error occurred';
            } else if (error?.code === 'ERR_NETWORK') {
                errorMessage = 'Network error - Cannot connect to server';
            } else if (error?.message) {
                errorMessage = error.message;
            }
            
            toast.error(errorMessage);
            setLoomStatuses([]);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchLoomStatuses();
    }, [selectedDate, selectedShift]);

    const handleEdit = (status: LoomStatus) => {
        setEditingStatus(status);
        setFormData({
            productionDate: status.productionDate,
            shift: status.shift || 'A',
            loomNo: status.loomNo,
            sortNo: status.sortNo,
            epi: status.epi,
            ppi: status.ppi,
            description: status.description || ''
        });
        setIsDialogOpen(true);
    };

    const handleAdd = () => {
        setEditingStatus(null);
        setFormData({
            productionDate: selectedDate,
            shift: selectedShift, // Use currently selected shift
            loomNo: 0,
            sortNo: '',
            epi: undefined,
            ppi: undefined,
            description: ''
        });
        setIsDialogOpen(true);
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure you want to delete this record?')) {
            try {
                await loomStatusService.deleteLoomStatus(id);
                toast.success('Record deleted successfully');
                fetchLoomStatuses();
            } catch (error) {
                toast.error('Failed to delete record');
            }
        }
    };

    const handleSave = async () => {
        try {
            if (editingStatus && editingStatus.loomStatusId) {
                await loomStatusService.updateLoomStatus(editingStatus.loomStatusId, formData);
                toast.success('Record updated successfully');
            } else {
                await loomStatusService.createLoomStatus(formData);
                toast.success('Record added successfully');
            }
            setIsDialogOpen(false);
            fetchLoomStatuses();
        } catch (error: any) {
            toast.error(error.response?.data?.message || 'Failed to save record');
            console.error(error);
        }
    };

    const handleSortSelect = async (sortNo: string) => {
        try {
            // Fetch sort master details to auto-fill EPI/PPI
            const allSorts = await getSortMasters();
            const selectedSort = allSorts.find(s => s.sortNo === sortNo);
            
            if (selectedSort) {
                setFormData(prev => ({
                    ...prev,
                    sortNo,
                    epi: selectedSort.endsInch1 || undefined,
                    ppi: selectedSort.picksInch1 || undefined
                }));
            } else {
                setFormData(prev => ({ ...prev, sortNo }));
            }
        } catch (error) {
            setFormData(prev => ({ ...prev, sortNo }));
        }
    };

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try {
            const result = await loomStatusService.syncFromSortMaster();
            toast.success(result?.message || "Loom Status synced from Sort Master");
            fetchLoomStatuses();
        } catch (error: any) {
            toast.error(error?.response?.data?.message || "Failed to sync from Sort Master");
            console.error(error);
        } finally {
            setIsRefreshing(false);
        }
    };

    const handleSyncFromExternal = async () => {
        if (!selectedDate || !selectedShift) {
            toast.error('Please select both date and shift');
            return;
        }

        setIsSyncing(true);
        try {
            console.log(`[Sync] Starting external sync for date=${selectedDate}, shift=${selectedShift}`);
            
            const result = await loomStatusService.syncFromExternalApi(selectedDate, selectedShift);
            
            console.log(`[Sync] Result:`, result);
            
            // Display appropriate message based on what happened
            if (result) {
                const { addedCount, updatedCount, skippedCount, message } = result;
                
                // Determine message type and show appropriate toast
                if (addedCount === 0 && updatedCount === 0 && skippedCount > 0) {
                    // All records already up-to-date
                    toast.info(message || `All records for shift ${selectedShift} are already up-to-date`);
                } else if (addedCount > 0 || updatedCount > 0) {
                    // Some records were added or updated
                    toast.success(message || `Synced ${addedCount} added, ${updatedCount} updated, ${skippedCount} unchanged`);
                } else if (skippedCount > 0) {
                    // Only skipped records
                    toast.info(message || `${skippedCount} records already up-to-date`);
                } else {
                    // No data from API
                    toast.warning('No data received from external API');
                }
                
                console.log(`[Sync] Success: ${message}`);
            }
            
            // Refresh the data to show newly synced records
            await fetchLoomStatuses();
        } catch (error: any) {
            console.error('[Sync] Error:', error);
            console.error('[Sync] Response:', error?.response);
            
            let errorMessage = 'Failed to sync from external API';
            
            if (error?.response?.status === 503) {
                errorMessage = 'External API is unavailable - Please ensure external backend is running on port 7089';
            } else if (error?.response?.status === 500) {
                errorMessage = error?.response?.data?.message || 'Server error during sync';
            } else if (error?.code === 'ERR_NETWORK') {
                errorMessage = 'Network error - Cannot connect to external API';
            } else if (error?.message) {
                errorMessage = error.message;
            }
            
            toast.error(errorMessage);
        } finally {
            setIsSyncing(false);
        }
    };

    const filteredLoomStatuses = useMemo(() => {
        if (!loomStatuses || !Array.isArray(loomStatuses) || loomStatuses.length === 0) {
            return [];
        }
        
        const q = searchQuery.toLowerCase().trim();
        
        return loomStatuses.filter(s => {
            if (!s) return false;
            
            // Global Search Filter
            const matchesGlobal = !q || (
                s.loomNo?.toString().includes(q) ||
                s.sortNo?.toLowerCase().includes(q) ||
                (s.description && s.description.toLowerCase().includes(q)) ||
                (s.shift && s.shift.toLowerCase().includes(q))
            );

            if (!matchesGlobal) return false;

            // Column Filters
            const matchesDate = !columnFilters.productionDate || 
                format(new Date(s.productionDate), 'MMM dd, yyyy').toLowerCase().includes(columnFilters.productionDate.toLowerCase());
            const matchesShift = !columnFilters.shift || 
                s.shift?.toLowerCase().includes(columnFilters.shift.toLowerCase());
            const matchesLoom = !columnFilters.loomNo || 
                s.loomNo?.toString().includes(columnFilters.loomNo);
            const matchesSort = !columnFilters.sortNo || 
                s.sortNo?.toLowerCase().includes(columnFilters.sortNo.toLowerCase());
            const matchesEpi = !columnFilters.epi || 
                s.epi?.toString().includes(columnFilters.epi);
            const matchesPpi = !columnFilters.ppi || 
                s.ppi?.toString().includes(columnFilters.ppi);
            const matchesDesc = !columnFilters.description || 
                (s.description && s.description.toLowerCase().includes(columnFilters.description.toLowerCase()));

            return matchesDate && matchesShift && matchesLoom && matchesSort && matchesEpi && matchesPpi && matchesDesc;
        });
    }, [loomStatuses, searchQuery, columnFilters]);

    // Paginated records
    const paginatedLoomStatuses = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        const result = filteredLoomStatuses.slice(startIndex, endIndex);
        
        // Debug logging
        console.log('[Pagination] Filtered:', filteredLoomStatuses.length, 
                   'Page:', currentPage, 
                   'Start:', startIndex, 
                   'End:', endIndex,
                   'Result:', result.length);
        
        return result;
    }, [filteredLoomStatuses, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(filteredLoomStatuses.length / itemsPerPage);

    // Reset to page 1 when search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery, columnFilters]);

    const handleItemsPerPageChange = (newItemsPerPage: number) => {
        setItemsPerPage(newItemsPerPage);
        setCurrentPage(1);
    };

    const handleExport = () => {
        if (!filteredLoomStatuses.length) return;
        exportToExcel({
            data: filteredLoomStatuses.map(s => ({
                'Date': s.productionDate,
                'Loom No': s.loomNo,
                'Sort No': s.sortNo,
                'EPI': s.epi || 0,
                'PPI': s.ppi || 0,
                'Description': s.description || '',
                'Shed': s.loomShed || '',
                'Type': s.loomType || ''
            })),
            columns: [
                { key: 'Date', header: 'Date' },
                { key: 'Loom No', header: 'Loom No' },
                { key: 'Sort No', header: 'Sort No' },
                { key: 'EPI', header: 'EPI' },
                { key: 'PPI', header: 'PPI' },
                { key: 'Description', header: 'Description' },
            ],
            filename: `loom-status-${selectedDate}`,
        });
    };

    const handleDownloadTemplate = () => {
        const templateData = [
            {
                'ProductionDate': format(getUtcNow(), 'yyyy-MM-dd'),
                'LoomNo': '101',
                'SortNo': 'JQVF1209',
                'EPI': '144.00',
                'PPI': '96.00',
                'Description': 'Sample Description'
            }
        ];

        exportToExcel({
            data: templateData,
            columns: Object.keys(templateData[0]).map(key => ({ key, header: key })),
            filename: 'loom-status-template',
            sheetName: 'Template'
        });
    };

    const handlePrint = () => handlePrintReport({
        title: 'Loom Status Report',
        dateLabel: format(getUtcNow(), 'MMM d, yyyy'),
    });

    const handleImport = async (file: File): Promise<{ success: boolean; filename: string; rowsImported: number; errors: { row: number; message: string }[]; preview: any[] }> => {
        // Placeholder for Excel parsing - in real scenario, implement parser
        toast.info("Excel parsing not yet implemented. Use CSV format.");
        return { success: false, filename: file.name, rowsImported: 0, errors: [], preview: [] };
    };

    const handleImportConfirm = async (data: any[]) => {
        try {
            const result = await loomStatusService.bulkImportLoomStatus(data);
            toast.success(result.message || `Imported ${data.length} records`);
            fetchLoomStatuses();
        } catch (error) {
            toast.error("Bulk import failed");
        }
    };

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        Loom Status Report
                    </h1>
                    <p className="text-muted-foreground">Track daily loom status with EPI and PPI details</p>
                </div>
                <div className="flex gap-2">
                    <Button 
                        variant="outline" 
                        onClick={() => checkPermission('edit', handleSyncFromExternal)}
                        disabled={isSyncing}
                        className="bg-gradient-to-r from-blue-500 to-blue-600 text-white hover:from-blue-600 hover:to-blue-700"
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${isSyncing ? 'animate-spin' : ''}`} />
                        {isSyncing ? 'Syncing...' : 'Sync Data'}
                    </Button>
                    <Button variant="outline" onClick={() => checkPermission('edit', () => setIsImportOpen(true))}>
                        <Upload className="mr-2 h-4 w-4" /> Import/Update
                    </Button>
                    <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button variant="outline" onClick={handleExport}><Download className="mr-2 h-4 w-4" /> Export</Button>
                    <Button onClick={() => checkPermission('edit', handleAdd)}><Plus className="mr-2 h-4 w-4" /> Add Record</Button>
                </div>
            </div>

            {/* Date and Shift Filter */}
            <GlassCard className="p-4">
                <div className="flex items-center gap-4 flex-wrap">
                    <Calendar className="h-5 w-5 text-muted-foreground" />
                    <Label htmlFor="date-filter">Select Date:</Label>
                    <Input
                        id="date-filter"
                        type="date"
                        value={selectedDate}
                        onChange={(e) => setSelectedDate(e.target.value)}
                        className="max-w-xs"
                    />
                    
                    <div className="flex items-center gap-2 ml-4">
                        <Label htmlFor="shift-filter">Shift:</Label>
                        <select
                            id="shift-filter"
                            value={selectedShift}
                            onChange={(e) => setSelectedShift(e.target.value)}
                            className="border rounded-md px-3 py-1.5 bg-background focus:outline-none focus:ring-2 focus:ring-primary"
                        >
                            <option value="A">Shift A</option>
                            <option value="B">Shift B</option>
                            <option value="C">Shift C</option>
                        </select>
                    </div>
                </div>
            </GlassCard>

            {/* Overall Summary Statistics */}
            <GlassCard className="p-4 mb-6">
                <h3 className="text-sm font-semibold mb-3 text-muted-foreground">Overall Summary</h3>
                <StatsGrid columns={4}>
                    <StatCard
                        title="Total Records"
                        value={stats.total}
                        icon={Calendar}
                    />
                    <StatCard
                        title="Unique Looms"
                        value={stats.uniqueLooms}
                    />
                    <StatCard
                        title="Unique Sorts"
                        value={stats.uniqueSorts}
                    />
                    <StatCard
                        title="Avg EPI"
                        value={stats.avgEPI}
                    />
                </StatsGrid>
                <div className="mt-4 grid grid-cols-1 md:grid-cols-5 gap-4">
                    <StatCard
                        title="Avg PPI"
                        value={stats.avgPPI}
                    />
                </div>
            </GlassCard>

            {/* Main Table */}
            <GlassCard className="p-4">
                <div className="flex items-center gap-2 mb-4 justify-between">
                    <div className="flex items-center gap-4 flex-1">
                        <div className="relative max-w-sm flex-1">
                            <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Global Search (Loom No, Sort No, etc...)"
                                value={searchQuery}
                                onChange={(e) => setSearchQuery(e.target.value)}
                                className="pl-9 h-10"
                            />
                        </div>
                        {(searchQuery || Object.values(columnFilters).some(v => v !== '')) && (
                            <Button 
                                variant="ghost" 
                                size="sm" 
                                onClick={() => {
                                    setSearchQuery('');
                                    setColumnFilters({
                                        productionDate: '',
                                        shift: '',
                                        loomNo: '',
                                        sortNo: '',
                                        epi: '',
                                        ppi: '',
                                        description: ''
                                    });
                                }}
                                className="text-muted-foreground hover:text-foreground h-10 px-4"
                            >
                                Clear All Filters
                            </Button>
                        )}
                    </div>
                </div>

                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow className="bg-muted/30">
                                <TableHead>Date</TableHead>
                                <TableHead>Shift</TableHead>
                                <TableHead>Loom No</TableHead>
                                <TableHead>Sort No</TableHead>
                                <TableHead>EPI</TableHead>
                                <TableHead>PPI</TableHead>
                                <TableHead>Description</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                            {/* Filter Row */}
                            <TableRow className="hover:bg-transparent border-b">
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.productionDate}
                                        onChange={(e) => setColumnFilters({...columnFilters, productionDate: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.shift}
                                        onChange={(e) => setColumnFilters({...columnFilters, shift: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.loomNo}
                                        onChange={(e) => setColumnFilters({...columnFilters, loomNo: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.sortNo}
                                        onChange={(e) => setColumnFilters({...columnFilters, sortNo: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.epi}
                                        onChange={(e) => setColumnFilters({...columnFilters, epi: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.ppi}
                                        onChange={(e) => setColumnFilters({...columnFilters, ppi: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2">
                                    <Input 
                                        placeholder="filter..." 
                                        value={columnFilters.description}
                                        onChange={(e) => setColumnFilters({...columnFilters, description: e.target.value})}
                                        className="h-8 text-[11px] font-mono bg-background/50"
                                    />
                                </TableHead>
                                <TableHead className="p-2 text-right">
                                    {/* Actions column has no filter */}
                                </TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center h-24 text-muted-foreground">
                                        Loading...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedLoomStatuses.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={8} className="text-center h-24 text-muted-foreground">
                                        No records found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedLoomStatuses.filter(Boolean).map((status) => (
                                    <TableRow key={status.loomStatusId}>
                                        <TableCell>{format(new Date(status.productionDate), 'MMM dd, yyyy')}</TableCell>
                                        <TableCell className="font-medium">{status.shift || '-'}</TableCell>
                                        <TableCell className="font-medium">{status.loomNo}</TableCell>
                                        <TableCell>{status.sortNo}</TableCell>
                                        <TableCell>{status.epi?.toFixed(2) || '-'}</TableCell>
                                        <TableCell>{status.ppi?.toFixed(2) || '-'}</TableCell>
                                        <TableCell>{status.description || '-'}</TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="icon" onClick={() => checkPermission('edit', () => handleEdit(status))}>
                                                    <Edit className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => checkPermission('delete', () => handleDelete(status.loomStatusId!))}>
                                                    <Trash2 className="h-4 w-4 text-destructive" />
                                                </Button>
                                            </div>
                                        </TableCell>
                                    </TableRow>
                                ))
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Pagination */}
                <TablePagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={filteredLoomStatuses.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={handleItemsPerPageChange}
                />
            </GlassCard>

            {/* Add/Edit Dialog */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>{editingStatus ? 'Edit Loom Status' : 'Add New Loom Status'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="productionDate" className="text-right">Date</Label>
                            <Input
                                id="productionDate"
                                type="date"
                                value={formData.productionDate}
                                onChange={(e) => setFormData({ ...formData, productionDate: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="loomNo" className="text-right">Loom No</Label>
                            <Input
                                id="loomNo"
                                type="number"
                                value={formData.loomNo}
                                onChange={(e) => setFormData({ ...formData, loomNo: parseInt(e.target.value) || 0 })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="sortNo" className="text-right">Sort No</Label>
                            <Input
                                id="sortNo"
                                value={formData.sortNo}
                                onChange={(e) => handleSortSelect(e.target.value)}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="epi" className="text-right">EPI</Label>
                            <Input
                                id="epi"
                                type="number"
                                step="0.01"
                                value={formData.epi || ''}
                                onChange={(e) => setFormData({ ...formData, epi: parseFloat(e.target.value) || undefined })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="ppi" className="text-right">PPI</Label>
                            <Input
                                id="ppi"
                                type="number"
                                step="0.01"
                                value={formData.ppi || ''}
                                onChange={(e) => setFormData({ ...formData, ppi: parseFloat(e.target.value) || undefined })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="description" className="text-right">Description</Label>
                            <Input
                                id="description"
                                value={formData.description}
                                onChange={(e) => setFormData({ ...formData, description: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSave}>
                            {editingStatus ? "Update" : "Save"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Import Dialog */}
            <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
                <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                        <DialogTitle>Import Loom Status</DialogTitle>
                        <p className="text-xs text-muted-foreground">
                            Upload CSV/Excel file. Existing records (same date + loom) will be updated.
                        </p>
                    </DialogHeader>
                    <div className="py-4">
                        <MasterExcelUpload
                            onImport={handleImport}
                            onConfirm={(data) => {
                                handleImportConfirm(data);
                                setIsImportOpen(false);
                            }}
                            onDownloadSample={handleDownloadTemplate}
                            title="Import Loom Status"
                        />
                    </div>
                </DialogContent>
            </Dialog>

            {/* Permission Alert Dialog */}
            <PermissionDeniedDialog
                open={isPermissionAlertOpen}
                onOpenChange={setIsPermissionAlertOpen}
            />
        </div>
    );
}
