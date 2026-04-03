import { useState, useEffect, useMemo } from 'react';
import { motion } from 'framer-motion';
import { Plus, Search, Edit, Trash2, Download, Upload, Server, Layers, Settings, Printer } from 'lucide-react';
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
    DialogTrigger,
    DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { MasterExcelUpload } from '@/components/masters/MasterExcelUpload';
import { parseLoomMaster } from '@/utils/masterParsers';
import { LoomMaster } from '@/types/masters';
import { toast } from 'sonner';
import PermissionDeniedDialog from '@/components/common/PermissionDeniedDialog';
import {
    getLoomMasters,
    createLoomMaster,
    updateLoomMaster,
    deleteLoomMaster,
    bulkCreateLoomMasters
} from '@/services/masterService';

import { useAuth } from '@/hooks/useAuth';

export default function LoomMasterPage() {
    const { canEditPage, canDeletePage, isAdmin } = useAuth();
    const canEdit = canEditPage('/masters/loom');
    const canDelete = canDeletePage('/masters/loom');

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

    const [looms, setLooms] = useState<LoomMaster[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingLoom, setEditingLoom] = useState<LoomMaster | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    // Form State
    const [formData, setFormData] = useState<LoomMaster>({
        loomNo: '',
        wvgShed: '',
        loomType: '',
        loomWidth: '',
        noOfFrames: '',
        ags: 'No'
    });

    // Calculate statistics
    const stats = useMemo(() => {
        const shedCounts = looms.reduce((acc, loom) => {
            const shed = loom.wvgShed || 'Unknown';
            acc[shed] = (acc[shed] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        const typeCounts = looms.reduce((acc, loom) => {
            const type = loom.loomType || 'Unknown';
            acc[type] = (acc[type] || 0) + 1;
            return acc;
        }, {} as Record<string, number>);

        const agsEnabled = looms.filter(l => l.ags?.toLowerCase() === 'yes').length;

        return {
            total: looms.length,
            shedCounts,
            typeCounts,
            agsEnabled,
            uniqueSheds: Object.keys(shedCounts).length,
            uniqueTypes: Object.keys(typeCounts).length,
        };
    }, [looms]);

    const fetchLooms = async () => {
        setIsLoading(true);
        try {
            const data = await getLoomMasters();
            setLooms(data);
        } catch (error) {
            toast.error("Failed to fetch loom data");
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchLooms();
    }, []);

    const handleEdit = (loom: LoomMaster) => {
        setEditingLoom(loom);
        setFormData(loom);
        setIsDialogOpen(true);
    };

    const handleAdd = () => {
        setEditingLoom(null);
        setFormData({
            loomNo: '',
            wvgShed: '',
            loomType: '',
            loomWidth: '',
            noOfFrames: '',
            ags: 'No',
        });
        setIsDialogOpen(true);
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure you want to delete this loom?')) {
            try {
                await deleteLoomMaster(id);
                setLooms(prev => prev.filter(l => l.loomId !== id)); // Note: key mismatch fix
                toast.success('Loom deleted successfully');
                fetchLooms(); // Refresh to be sure
            } catch (error) {
                toast.error('Failed to delete loom');
            }
        }
    };

    const handleSave = async () => {
        try {
            if (editingLoom && editingLoom.loomId) {
                await updateLoomMaster(editingLoom.loomId, formData);
                toast.success('Loom updated successfully');
            } else {
                await createLoomMaster(formData);
                toast.success('Loom added successfully');
            }
            setIsDialogOpen(false);
            fetchLooms();
        } catch (error) {
            toast.error('Failed to save loom');
            console.error(error);
        }
    };

    const handleImport = async (file: File) => {
        return await parseLoomMaster(file);
    };

    const handleImportConfirm = async (data: LoomMaster[]) => {
        try {
            const result = await bulkCreateLoomMasters(data);
            toast.success(result.message || `Imported ${data.length} records`);
            fetchLooms();
        } catch (error) {
            toast.error("Bulk import failed");
            console.error(error);
        }
    };

    const filteredLooms = useMemo(() => {
        return looms.filter(l =>
            l.loomNo.toString().includes(searchQuery) ||
            (l.wvgShed && l.wvgShed.toLowerCase().includes(searchQuery.toLowerCase())) ||
            (l.loomType && l.loomType.toLowerCase().includes(searchQuery.toLowerCase()))
        );
    }, [looms, searchQuery]);

    // Paginated looms
    const paginatedLooms = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        return filteredLooms.slice(startIndex, endIndex);
    }, [filteredLooms, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(filteredLooms.length / itemsPerPage);

    // Reset to page 1 when search changes
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);

    const handleItemsPerPageChange = (newItemsPerPage: number) => {
        setItemsPerPage(newItemsPerPage);
        setCurrentPage(1);
    };

    const handleDownloadTemplate = () => {
        const templateData = [
            {
                'LoomId': '1',
                'NoOfFrames': '16',
                'LoomNo': '101',
                'Ags': 'No',
                'LoomType': 'Airjet',
                'LoomWidth': '190',
                'WvgShed': 'Shed 1'
            }
        ];

        exportToExcel({
            data: templateData,
            columns: Object.keys(templateData[0]).map(key => ({ key, header: key })),
            filename: 'loom-master-template',
            sheetName: 'Template'
        });
    };
    const handleExport = () => {
        if (!filteredLooms.length) return;
        exportToExcel({
            data: filteredLooms as unknown as Record<string, unknown>[],
            columns: [
                { key: 'loomNo', header: 'Loom No' },
                { key: 'wvgShed', header: 'Shed' },
                { key: 'loomType', header: 'Type' },
                { key: 'noOfFrames', header: 'Frames' },
                { key: 'loomWidth', header: 'Width' },
                { key: 'ags', header: 'AGS' },
            ],
            filename: `loom-master-${format(getUtcNow(), 'yyyy-MM-dd')}`,
        });
    };

    const handlePrint = () => handlePrintReport({
        title: 'Loom Master List',
        dateLabel: format(getUtcNow(), 'MMM d, yyyy'),
    });

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        Loom Master
                    </h1>
                    <p className="text-muted-foreground">Manage detailed loom configurations and specifications</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => checkPermission('edit', () => setIsImportOpen(true))}>
                        <Upload className="mr-2 h-4 w-4" /> Import
                    </Button>
                    <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button variant="outline" onClick={handleExport}>
                        <Download className="mr-2 h-4 w-4" /> Export
                    </Button>
                    <Button onClick={() => checkPermission('edit', handleAdd)}>
                        <Plus className="mr-2 h-4 w-4" /> Add Loom
                    </Button>
                </div>
            </div>

            {/* Overall Summary Statistics */}
            <GlassCard className="p-4 mb-6">
                <h3 className="text-sm font-semibold mb-3 text-muted-foreground">Overall Summary</h3>
                <StatsGrid columns={4}>
                    <StatCard
                        title="Total Looms"
                        value={stats.total}
                        icon={Server}
                    />
                    <StatCard
                        title="Unique Sheds"
                        value={stats.uniqueSheds}
                        icon={Layers}
                    />
                    <StatCard
                        title="Loom Types"
                        value={stats.uniqueTypes}
                        icon={Settings}
                    />
                    <StatCard
                        title="AGS Enabled"
                        value={stats.agsEnabled}
                        subtitle={`${stats.total > 0 ? ((stats.agsEnabled / stats.total) * 100).toFixed(1) : 0}% of total`}
                    />
                </StatsGrid>
            </GlassCard>

            {/* Main Table */}
            <GlassCard className="p-4">
                <div className="flex items-center gap-2 mb-4">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <Input
                        placeholder="Search by Loom No, Shed, Type..."
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="max-w-sm"
                    />
                </div>

                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Loom No</TableHead>
                                <TableHead>Shed</TableHead>
                                <TableHead>Type</TableHead>
                                <TableHead>Frames</TableHead>
                                <TableHead>Width</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                                        Loading...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedLooms.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                                        No looms found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedLooms.map((loom) => (
                                    <TableRow key={loom.loomId}>
                                        <TableCell className="font-medium">{loom.loomNo}</TableCell>
                                        <TableCell>{loom.wvgShed}</TableCell>
                                        <TableCell>{loom.loomType}</TableCell>
                                        <TableCell>{loom.noOfFrames}</TableCell>
                                        <TableCell>{loom.loomWidth}</TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="icon" onClick={() => checkPermission('edit', () => handleEdit(loom))}>
                                                    <Edit className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => checkPermission('delete', () => handleDelete(loom.loomId!))}>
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
                    totalItems={filteredLooms.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={handleItemsPerPageChange}
                />
            </GlassCard>

            {/* Add/Edit Dialog */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{editingLoom ? 'Edit Loom' : 'Add New Loom'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="loomNo" className="text-right">Loom No</Label>
                            <Input
                                id="loomNo"
                                type="text" // Changed from number to text
                                value={formData.loomNo}
                                onChange={(e) => setFormData({ ...formData, loomNo: e.target.value })} // Removed parseInt
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="wvgShed" className="text-right">Shed</Label>
                            <Input
                                id="wvgShed"
                                value={formData.wvgShed}
                                onChange={(e) => setFormData({ ...formData, wvgShed: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="loomType" className="text-right">Type</Label>
                            <Input
                                id="loomType"
                                value={formData.loomType}
                                onChange={(e) => setFormData({ ...formData, loomType: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="loomWidth" className="text-right">Width</Label>
                            <Input
                                id="loomWidth"
                                value={formData.loomWidth}
                                onChange={(e) => setFormData({ ...formData, loomWidth: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="frames" className="text-right">Frames</Label>
                            <Input
                                id="frames"
                                value={formData.noOfFrames}
                                onChange={(e) => setFormData({ ...formData, noOfFrames: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="ags" className="text-right">AGS (Lycra)</Label>
                            <Input
                                id="ags"
                                value={formData.ags}
                                onChange={(e) => setFormData({ ...formData, ags: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSave}>
                            {editingLoom ? "Update" : "Save"}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Import Dialog */}
            <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
                <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                        <DialogTitle>Import Loom Master</DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <MasterExcelUpload
                            onImport={handleImport}
                            onConfirm={(data) => {
                                handleImportConfirm(data);
                                setIsImportOpen(false);
                            }}
                            onDownloadSample={handleDownloadTemplate}
                            title="Import Loom Master"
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
