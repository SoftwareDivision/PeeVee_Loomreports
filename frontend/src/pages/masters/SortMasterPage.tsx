import { useState, useEffect, useMemo } from 'react';
import { Plus, Search, Edit, Trash2, Download, Upload, Package, Layers, Printer, RefreshCw, Copy, Check } from 'lucide-react';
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
import { parseSortMaster } from '@/utils/masterParsers';
import { SortMaster } from '@/types/masters';
import { toast } from 'sonner';
import PermissionDeniedDialog from '@/components/common/PermissionDeniedDialog';
import {
    getSortMasters,
    createSortMaster,
    updateSortMaster,
    deleteSortMaster,
    bulkCreateSortMasters,
    refreshSortMasters
} from '@/services/masterService';

import { useAuth } from '@/hooks/useAuth';

export default function SortMasterPage() {
    const { canEditPage, canDeletePage, isAdmin } = useAuth();
    const canEdit = canEditPage('/masters/sort');
    const canDelete = canDeletePage('/masters/sort');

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

    const [sorts, setSorts] = useState<SortMaster[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingSort, setEditingSort] = useState<SortMaster | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isRefreshing, setIsRefreshing] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [syncResult, setSyncResult] = useState<{
        added: number;
        updated: number;
        total: number;
        duplicatesInSource: number;
        duplicateSortNos?: string[];
        totalInDB?: number;
    } | null>(null);
    const [isSyncDialogOpen, setIsSyncDialogOpen] = useState(false);
    const [copied, setCopied] = useState(false);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    const emptySort: SortMaster = {
        sortNo: '',
        warpCount1: '', warpYarnType1: '', warpMaterial1: '', warpBlendPer1: '',
        warpCount2: '', warpYarnType2: '', warpMaterial2: '', warpBlendPer2: '',
        weftCount1: '', weftYarnType1: '', weftMaterial1: '', weftBlendPer1: '',
        weftCount2: '', weftYarnType2: '', weftMaterial2: '', weftBlendPer2: '',
        weftCount3: '', weftYarnType3: '', weftMaterial3: '', weftBlendPer3: '',
        endsInch1: 0, endsInch2: 0, reedCount: '', noOfEndsDent: '',
        picksInch1: 0, picksInch2: 0, picksInch3: 0, reedSpace: '',
        weave: '', direction: '', unsizedGlm: 0, unsizedGsm: 0,
        hsnCode: '', remarks: ''
    };

    const [formData, setFormData] = useState<SortMaster>(emptySort);

    // Calculate statistics
    const stats = useMemo(() => {
        const weaveCounts = sorts.reduce((acc, sort) => {
            const weave = sort.weave || 'Unknown';
            acc[weave] = (acc[weave] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        return {
            total: sorts.length,
            uniqueWeaves: Object.keys(weaveCounts).length,
            weaveCounts,
        };
    }, [sorts]);

    const fetchSorts = async () => {
        setIsLoading(true);
        try {
            const data = await getSortMasters();
            setSorts(data);
        } catch (error) {
            toast.error("Failed to fetch sort data");
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchSorts();
    }, []);

    const handleEdit = (sort: SortMaster) => {
        setEditingSort(sort);
        setFormData(sort);
        setIsDialogOpen(true);
    };

    const handleAdd = () => {
        setEditingSort(null);
        setFormData(emptySort);
        setIsDialogOpen(true);
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure you want to delete this sort?')) {
            try {
                await deleteSortMaster(id);
                setSorts(prev => prev.filter(s => s.sortId !== id));
                toast.success('Sort deleted successfully');
                fetchSorts();
            } catch (error) {
                toast.error('Failed to delete sort');
            }
        }
    };

    const handleSave = async () => {
        try {
            if (editingSort && editingSort.sortId) {
                await updateSortMaster(editingSort.sortId, formData);
                toast.success('Sort updated successfully');
            } else {
                await createSortMaster(formData);
                toast.success('Sort added successfully');
            }
            setIsDialogOpen(false);
            fetchSorts();
        } catch (error) {
            toast.error('Failed to save sort');
            console.error(error);
        }
    };

    const handleImport = async (file: File) => {
        return await parseSortMaster(file);
    };

    const handleImportConfirm = async (data: SortMaster[]) => {
        try {
            const result = await bulkCreateSortMasters(data);
            toast.success(result.message || `Imported ${data.length} records`);
            fetchSorts();
        } catch (error) {
            toast.error("Bulk import failed");
        }
    };

    const handleRefresh = async () => {
        setIsRefreshing(true);
        try {
            const result = await refreshSortMasters();
            
            // Fetch updated total from database
            const allSorts = await getSortMasters();
            
            // Parse the response to extract detailed information
            const syncData = {
                added: result.added || 0,
                updated: result.updated || 0,
                total: result.total || 0,
                duplicatesInSource: result.duplicatesInSource || 0,
                duplicateSortNos: result.duplicateSortNos || [] as string[],
                totalInDB: allSorts.length
            };
            
            setSyncResult(syncData);
            setIsSyncDialogOpen(true);
            
            fetchSorts();
        } catch (error) {
            toast.error("Failed to refresh Sort Master");
            console.error(error);
        } finally {
            setIsRefreshing(false);
        }
    };

    const filteredSorts = useMemo(() => {
        const query = searchQuery.toLowerCase();
        return sorts.filter(s =>
            (s.sortNo && String(s.sortNo).toLowerCase().includes(query)) ||
            (s.weave && String(s.weave).toLowerCase().includes(query)) ||
            (s.remarks && String(s.remarks).toLowerCase().includes(query))
        );
    }, [sorts, searchQuery]);

    // Paginated sorts
    const paginatedSorts = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        return filteredSorts.slice(startIndex, endIndex);
    }, [filteredSorts, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(filteredSorts.length / itemsPerPage);

    // Reset to page 1 when search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);

    const handleExport = () => {
        if (!filteredSorts.length) return;
        exportToExcel({
            data: filteredSorts as unknown as Record<string, unknown>[],
            columns: [
                { key: 'sortNo', header: 'Sort No' },
                { key: 'weave', header: 'Weave' },
                { key: 'reedCount', header: 'Reed' },
                { key: 'picksInch1', header: 'Pick' },
                { key: 'reedSpace', header: 'Width' },
                { key: 'hsnCode', header: 'HSN' },
                { key: 'remarks', header: 'Remarks' },
            ],
            filename: `sort-master-${format(getUtcNow(), 'yyyy-MM-dd')}`,
        });
    };

    const handleDownloadTemplate = () => {
        const templateData = [
            {
                'SortId': '1',
                'SortNo': 'JQVF1209',
                'WarpCount1': '60',
                'WarpYarnType1': 'cw compact',
                'WarpMaterial1': 'COTTON',
                'WarpBlendPer1': '1',
                'WarpCount2': '',
                'WarpYarnType2': '',
                'WarpMaterial2': '',
                'WarpBlendPer2': '',
                'WeftCount1': '97',
                'WeftYarnType1': 'D Lycra',
                'WeftMaterial1': 'Polyester',
                'WeftBlendPer1': '1',
                'WeftCount2': '',
                'WeftYarnType2': '',
                'WeftMaterial2': '',
                'WeftBlendPer2': '',
                'WeftCount3': '',
                'WeftYarnType3': '',
                'WeftMaterial3': '',
                'WeftBlendPer3': '',
                'EndsInch1': '144.00',
                'EndsInch2': '',
                'ReedCount': 'AS',
                'NoOfEndsDent': 'SET PAPER',
                'PicksInch1': '96.00',
                'PicksInch2': '',
                'PicksInch3': '',
                'ReedSpace': '82',
                'Weave': 'JACQUARD',
                'Direction': '',
                'UnsizedGlm': '212.73',
                'UnsizedGsm': '106.29',
                'HsnCode': '52111290',
                'Remarks': 'WITHOUT MONOGRAM SELVEDGE'
            }
        ];

        exportToExcel({
            data: templateData,
            columns: Object.keys(templateData[0]).map(key => ({ key, header: key })),
            filename: 'sort-master-template',
            sheetName: 'Template'
        });
    };

    const handlePrint = () => handlePrintReport({
        title: 'Sort Master List',
        dateLabel: format(getUtcNow(), 'MMM d, yyyy'),
    });

    const handleItemsPerPageChange = (newItemsPerPage: number) => {
        setItemsPerPage(newItemsPerPage);
        setCurrentPage(1);
    };

    const handleCopySyncResult = async () => {
        if (!syncResult) return;
        
        const message = generateSyncMessage(syncResult);
        await navigator.clipboard.writeText(message);
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };

    const generateSyncMessage = (result: {
        added: number;
        updated: number;
        total: number;
        duplicatesInSource: number;
        duplicateSortNos?: string[];
        totalInDB?: number;
    }) => {
        let message = `Sort Master Sync Report\n`;
        message += `${'='.repeat(40)}\n\n`;
        message += `Total Sorts in Database: ${result.totalInDB}\n\n`;
        message += `Sync Summary:\n`;
        message += `  • Added: ${result.added}\n`;
        message += `  • Updated: ${result.updated}\n`;
        message += `  • Duplicates Skipped: ${result.duplicatesInSource}\n`;
        message += `  • Total Processed: ${result.total}\n`;
        
        if (result.duplicatesInSource > 0 && result.duplicateSortNos && result.duplicateSortNos.length > 0) {
            message += `\nDuplicate Sort Nos (${result.duplicateSortNos.length}):\n`;
            result.duplicateSortNos.forEach((sortNo) => {
                message += `  - ${sortNo}\n`;
            });
        }
        
        return message;
    };

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        Sort Master
                    </h1>
                    <p className="text-muted-foreground">Manage fabric sorts and technical specifications</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => checkPermission('edit', handleRefresh)}
                        disabled={isRefreshing}
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${isRefreshing ? 'animate-spin' : ''}`} />
                        {isRefreshing ? 'Refreshing...' : 'Refresh'}
                    </Button>
                    <Button variant="outline" onClick={() => checkPermission('edit', () => setIsImportOpen(true))}>
                        <Upload className="mr-2 h-4 w-4" /> Import/Update
                    </Button>
                    <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button variant="outline" onClick={handleExport}><Download className="mr-2 h-4 w-4" /> Export</Button>
                    <Button onClick={() => checkPermission('edit', handleAdd)}><Plus className="mr-2 h-4 w-4" /> Add Sort</Button>
                </div>
            </div>

            {/* Overall Summary Statistics */}
            <GlassCard className="p-4 mb-6">
                <h3 className="text-sm font-semibold mb-3 text-muted-foreground">Overall Summary</h3>
                <StatsGrid columns={3}>
                    <StatCard
                        title="Total Sorts"
                        value={stats.total}
                        icon={Package}
                    />
                    <StatCard
                        title="Unique Weaves"
                        value={stats.uniqueWeaves}
                        icon={Layers}
                    />
                    <StatCard
                        title="Active Records"
                        value={filteredSorts.length}
                        subtitle={searchQuery ? "Filtered results" : "All records"}
                    />
                </StatsGrid>
            </GlassCard>

            {/* Main Table */}
            <GlassCard className="p-4">
                <div className="flex items-center gap-2 mb-4">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by Sort No, Weave..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="max-w-sm"
                    />
                </div>

                <div className="rounded-md border overflow-x-auto">
                    <Table className="text-xs min-w-max">
                        <TableHeader>
                            <TableRow>
                                <TableHead className="whitespace-nowrap">Sort No</TableHead>
                                <TableHead className="whitespace-nowrap">Weave</TableHead>
                                <TableHead className="whitespace-nowrap">Reed Space</TableHead>
                                <TableHead className="whitespace-nowrap">Reed Count</TableHead>
                                <TableHead className="whitespace-nowrap">Ends/Dent</TableHead>
                                <TableHead className="whitespace-nowrap">EPI</TableHead>
                                <TableHead className="whitespace-nowrap">PPI</TableHead>
                                <TableHead className="whitespace-nowrap">Width</TableHead>
                                <TableHead className="whitespace-nowrap">Dir</TableHead>
                                <TableHead className="whitespace-nowrap">GLM</TableHead>
                                <TableHead className="whitespace-nowrap">GSM</TableHead>
                                <TableHead className="whitespace-nowrap">Warp 1</TableHead>
                                <TableHead className="whitespace-nowrap">Warp 2</TableHead>
                                <TableHead className="whitespace-nowrap">Weft 1</TableHead>
                                <TableHead className="whitespace-nowrap">Weft 2</TableHead>
                                <TableHead className="whitespace-nowrap">Weft 3</TableHead>
                                <TableHead className="whitespace-nowrap">HSN</TableHead>
                                <TableHead className="whitespace-nowrap">Remarks</TableHead>
                                <TableHead className="text-right whitespace-nowrap">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={19} className="text-center h-24 text-muted-foreground">
                                        Loading...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedSorts.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={19} className="text-center h-24 text-muted-foreground">
                                        No sorts found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedSorts.map((sort) => {
                                    const epi = [sort.endsInch1, sort.endsInch2].filter(v => v && Number(v) !== 0);
                                    const epiDisplay = epi.length ? epi.join(' / ') : '-';
                                    const ppiParts = [sort.picksInch1, sort.picksInch2, sort.picksInch3].filter(v => v != null && Number(v) !== 0);
                                    const ppiDisplay = ppiParts.length ? ppiParts.join(' / ') : '-';
                                    const fmtYarn = (count?: string | number | null, type?: string | null, material?: string | null, blend?: string | number | null) => {
                                        const parts = [count, type, material, blend ? `${blend}%` : null].filter(p => p !== null && p !== undefined && p !== '');
                                        return parts.length ? parts.join(' | ') : '-';
                                    };
                                    return (
                                        <TableRow key={sort.sortId}>
                                            <TableCell className="font-medium whitespace-nowrap">{sort.sortNo || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.weave || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.reedSpace || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.reedCount || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.noOfEndsDent || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{epiDisplay}</TableCell>
                                            <TableCell className="whitespace-nowrap">{ppiDisplay}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.reedSpace || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.direction || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.unsizedGlm != null ? Number(sort.unsizedGlm).toFixed(2) : '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.unsizedGsm != null ? Number(sort.unsizedGsm).toFixed(2) : '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap max-w-[160px] truncate" title={fmtYarn(sort.warpCount1, sort.warpYarnType1, sort.warpMaterial1, sort.warpBlendPer1)}>{fmtYarn(sort.warpCount1, sort.warpYarnType1, sort.warpMaterial1, sort.warpBlendPer1)}</TableCell>
                                            <TableCell className="whitespace-nowrap max-w-[160px] truncate" title={fmtYarn(sort.warpCount2, sort.warpYarnType2, sort.warpMaterial2, sort.warpBlendPer2)}>{fmtYarn(sort.warpCount2, sort.warpYarnType2, sort.warpMaterial2, sort.warpBlendPer2)}</TableCell>
                                            <TableCell className="whitespace-nowrap max-w-[160px] truncate" title={fmtYarn(sort.weftCount1, sort.weftYarnType1, sort.weftMaterial1, sort.weftBlendPer1)}>{fmtYarn(sort.weftCount1, sort.weftYarnType1, sort.weftMaterial1, sort.weftBlendPer1)}</TableCell>
                                            <TableCell className="whitespace-nowrap max-w-[160px] truncate" title={fmtYarn(sort.weftCount2, sort.weftYarnType2, sort.weftMaterial2, sort.weftBlendPer2)}>{fmtYarn(sort.weftCount2, sort.weftYarnType2, sort.weftMaterial2, sort.weftBlendPer2)}</TableCell>
                                            <TableCell className="whitespace-nowrap max-w-[160px] truncate" title={fmtYarn(sort.weftCount3, sort.weftYarnType3, sort.weftMaterial3, sort.weftBlendPer3)}>{fmtYarn(sort.weftCount3, sort.weftYarnType3, sort.weftMaterial3, sort.weftBlendPer3)}</TableCell>
                                            <TableCell className="whitespace-nowrap">{sort.hsnCode || '-'}</TableCell>
                                            <TableCell className="whitespace-nowrap max-w-[180px] truncate" title={sort.remarks || ''}>{sort.remarks || '-'}</TableCell>
                                            <TableCell className="text-right whitespace-nowrap">
                                                <div className="flex justify-end gap-1">
                                                    <Button variant="ghost" size="icon" onClick={() => checkPermission('edit', () => handleEdit(sort))}>
                                                        <Edit className="h-4 w-4" />
                                                    </Button>
                                                    <Button variant="ghost" size="icon" onClick={() => checkPermission('delete', () => handleDelete(sort.sortId!))}>
                                                        <Trash2 className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    );
                                })
                            )}
                        </TableBody>
                    </Table>
                </div>

                {/* Pagination */}
                <TablePagination
                    currentPage={currentPage}
                    totalPages={totalPages}
                    totalItems={filteredSorts.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={handleItemsPerPageChange}
                />
            </GlassCard>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="max-w-4xl h-[90vh]">
                    <DialogHeader>
                        <DialogTitle>{editingSort ? 'Edit Sort' : 'Add New Sort'}</DialogTitle>
                    </DialogHeader>
                    <ScrollArea className="h-full pr-4">
                        <Tabs defaultValue="general" className="w-full">
                            <TabsList className="grid w-full grid-cols-4">
                                <TabsTrigger value="general">General</TabsTrigger>
                                <TabsTrigger value="warp">Warp</TabsTrigger>
                                <TabsTrigger value="weft">Weft</TabsTrigger>
                                <TabsTrigger value="tech">Technical</TabsTrigger>
                            </TabsList>

                            <TabsContent value="general" className="space-y-4 py-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2">
                                        <Label>Sort No</Label>
                                        <Input value={formData.sortNo} onChange={e => setFormData({ ...formData, sortNo: e.target.value })} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>Weave</Label>
                                        <Input value={formData.weave} onChange={e => setFormData({ ...formData, weave: e.target.value })} />
                                    </div>
                                    <div className="space-y-2">
                                        <Label>HSN Code</Label>
                                        <Input value={formData.hsnCode} onChange={e => setFormData({ ...formData, hsnCode: e.target.value })} />
                                    </div>
                                    <div className="col-span-2 space-y-2">
                                        <Label>Remarks</Label>
                                        <Input value={formData.remarks} onChange={e => setFormData({ ...formData, remarks: e.target.value })} />
                                    </div>
                                </div>
                            </TabsContent>

                            <TabsContent value="warp" className="space-y-4 py-4">
                                <h4 className="font-semibold">Warp 1</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Count</Label><Input value={formData.warpCount1} onChange={e => setFormData({ ...formData, warpCount1: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Yarn Type</Label><Input value={formData.warpYarnType1} onChange={e => setFormData({ ...formData, warpYarnType1: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Material</Label><Input value={formData.warpMaterial1} onChange={e => setFormData({ ...formData, warpMaterial1: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Blend %</Label><Input value={formData.warpBlendPer1} onChange={e => setFormData({ ...formData, warpBlendPer1: e.target.value })} /></div>
                                </div>

                                <h4 className="font-semibold pt-4">Warp 2</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Count</Label><Input value={formData.warpCount2} onChange={e => setFormData({ ...formData, warpCount2: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Material</Label><Input value={formData.warpMaterial2} onChange={e => setFormData({ ...formData, warpMaterial2: e.target.value })} /></div>
                                </div>
                            </TabsContent>

                            <TabsContent value="weft" className="space-y-4 py-4">
                                <h4 className="font-semibold">Weft 1</h4>
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Count</Label><Input value={formData.weftCount1} onChange={e => setFormData({ ...formData, weftCount1: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Material</Label><Input value={formData.weftMaterial1} onChange={e => setFormData({ ...formData, weftMaterial1: e.target.value })} /></div>
                                </div>
                            </TabsContent>

                            <TabsContent value="tech" className="space-y-4 py-4">
                                <div className="grid grid-cols-2 gap-4">
                                    <div className="space-y-2"><Label>Reed Count</Label><Input value={formData.reedCount} onChange={e => setFormData({ ...formData, reedCount: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Reed Space</Label><Input value={formData.reedSpace} onChange={e => setFormData({ ...formData, reedSpace: e.target.value })} /></div>
                                    <div className="space-y-2"><Label>Picks/Inch</Label><Input type="number" value={formData.picksInch1} onChange={e => setFormData({ ...formData, picksInch1: parseFloat(e.target.value) || 0 })} /></div>
                                    <div className="space-y-2"><Label>Ends/Inch</Label><Input type="number" value={formData.endsInch1} onChange={e => setFormData({ ...formData, endsInch1: parseFloat(e.target.value) || 0 })} /></div>
                                    <div className="space-y-2"><Label>Unsized GLM</Label><Input type="number" value={formData.unsizedGlm} onChange={e => setFormData({ ...formData, unsizedGlm: parseFloat(e.target.value) || 0 })} /></div>
                                    <div className="space-y-2"><Label>Unsized GSM</Label><Input type="number" value={formData.unsizedGsm} onChange={e => setFormData({ ...formData, unsizedGsm: parseFloat(e.target.value) || 0 })} /></div>
                                </div>
                            </TabsContent>
                        </Tabs>
                    </ScrollArea>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSave}>Save Sort</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Import Dialog */}
            <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
                <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                        <DialogTitle>Import / Update Sort Master</DialogTitle>
                        <p className="text-xs text-muted-foreground">
                            Upload CSV/Excel file. Existing Sort Nos will be updated; new ones will be added.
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
                            title="Import Sort Master"
                        />
                    </div>
                </DialogContent>
            </Dialog>
            {/* Permission Alert Dialog */}
            <PermissionDeniedDialog
                open={isPermissionAlertOpen}
                onOpenChange={setIsPermissionAlertOpen}
            />
            
            {/* Sync Result Dialog */}
            <Dialog open={isSyncDialogOpen} onOpenChange={setIsSyncDialogOpen}>
                <DialogContent className="sm:max-w-[500px]">
                    <DialogHeader>
                        <DialogTitle>Sync Summary</DialogTitle>
                    </DialogHeader>
                    
                    {syncResult && (
                        <div className="space-y-4 py-4">
                            {/* Simple Stats Grid */}
                            <div className="grid grid-cols-2 gap-4">
                                <div className="space-y-1">
                                    <div className="text-sm text-muted-foreground">Total in Database</div>
                                    <div className="text-2xl font-semibold">{syncResult.totalInDB}</div>
                                </div>
                                
                                <div className="space-y-1">
                                    <div className="text-sm text-muted-foreground">Added</div>
                                    <div className="text-2xl font-semibold text-green-600 dark:text-green-500">{syncResult.added}</div>
                                </div>
                                
                                <div className="space-y-1">
                                    <div className="text-sm text-muted-foreground">Updated</div>
                                    <div className="text-2xl font-semibold text-blue-600 dark:text-blue-500">{syncResult.updated}</div>
                                </div>
                                
                                <div className="space-y-1">
                                    <div className="text-sm text-muted-foreground">Duplicates Skipped</div>
                                    <div className="text-2xl font-semibold text-orange-600 dark:text-orange-500">{syncResult.duplicatesInSource}</div>
                                </div>
                            </div>
                            
                            {/* Duplicate Sort Nos */}
                            {syncResult.duplicatesInSource > 0 && syncResult.duplicateSortNos && syncResult.duplicateSortNos.length > 0 && (
                                <div className="space-y-2">
                                    <div className="text-sm font-medium">Duplicate Sort Numbers ({syncResult.duplicateSortNos.length})</div>
                                    <div className="max-h-[400px] overflow-y-auto rounded-md border bg-muted/50 p-3">
                                        <div className="space-y-1">
                                            {syncResult.duplicateSortNos.map((sortNo) => (
                                                <div key={sortNo} className="text-sm font-mono text-muted-foreground">
                                                    {sortNo}
                                                </div>
                                            ))}
                                        </div>
                                    </div>
                                </div>
                            )}
                            
                            {/* Actions */}
                            <DialogFooter>
                                <Button 
                                    variant="outline" 
                                    onClick={handleCopySyncResult}
                                    className="gap-2"
                                >
                                    {copied ? (
                                        <>
                                            <Check className="h-4 w-4" />
                                            Copied!
                                        </>
                                    ) : (
                                        <>
                                            <Copy className="h-4 w-4" />
                                            Copy
                                        </>
                                    )}
                                </Button>
                                <Button onClick={() => setIsSyncDialogOpen(false)}>
                                    Close
                                </Button>
                            </DialogFooter>
                        </div>
                    )}
                </DialogContent>
            </Dialog>
        </div>
    );
}
