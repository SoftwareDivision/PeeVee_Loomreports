import { useState, useEffect, useMemo } from 'react';
import { Plus, Edit, Trash2, Download, Upload, Clock, Printer, Search } from 'lucide-react';
import { format } from 'date-fns';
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
import { MasterExcelUpload } from '@/components/masters/MasterExcelUpload';
import { parseShiftMaster } from '@/utils/masterParsers';
import { ShiftMaster } from '@/types/masters';
import { Select, SelectTrigger, SelectValue, SelectContent, SelectItem } from '@/components/ui/select';
import { toast } from 'sonner';
import PermissionDeniedDialog from '@/components/common/PermissionDeniedDialog';
import {
    getShiftMasters,
    createShiftMaster,
    updateShiftMaster,
    deleteShiftMaster,
    bulkCreateShiftMasters
} from '@/services/masterService';

import { useAuth } from '@/hooks/useAuth';

export default function ShiftMasterPage() {
    const { canEditPage, canDeletePage, isAdmin } = useAuth();
    const canEdit = canEditPage('/masters/shift');
    const canDelete = canDeletePage('/masters/shift');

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

    const [shifts, setShifts] = useState<ShiftMaster[]>([]);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingShift, setEditingShift] = useState<ShiftMaster | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);
    const [searchTerm, setSearchTerm] = useState('');

    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);

    const [formData, setFormData] = useState<ShiftMaster>({
        shiftName: '',
        startTime: '',
        endTime: ''
    });

    // Calculate statistics
    const stats = useMemo(() => {
        return {
            total: shifts.length,
        };
    }, [shifts]);

    const fetchShifts = async () => {
        setIsLoading(true);
        try {
            const data = await getShiftMasters();
            setShifts(data);
        } catch (error) {
            toast.error("Failed to fetch shift data");
            console.error(error);
        } finally {
            setIsLoading(false);
        }
    };

    useEffect(() => {
        fetchShifts();
    }, []);

    const handleEdit = (shift: ShiftMaster) => {
        setEditingShift(shift);
        setFormData(shift);
        setIsDialogOpen(true);
    };

    const handleAdd = () => {
        setEditingShift(null);
        setFormData({ shiftName: '', startTime: '', endTime: '' });
        setIsDialogOpen(true);
    };

    const handleDelete = async (id: number) => {
        if (confirm('Are you sure you want to delete this shift?')) {
            try {
                await deleteShiftMaster(id);
                setShifts(prev => prev.filter(s => s.shiftId !== id));
                toast.success('Shift deleted successfully');
                fetchShifts();
            } catch (error) {
                toast.error('Failed to delete shift');
            }
        }
    };

    const handleSave = async () => {
        try {
            if (editingShift && editingShift.shiftId) {
                await updateShiftMaster(editingShift.shiftId, formData);
                toast.success('Shift updated successfully');
            } else {
                await createShiftMaster(formData);
                toast.success('Shift added successfully');
            }
            setIsDialogOpen(false);
            fetchShifts();
        } catch (error) {
            toast.error('Failed to save shift');
            console.error(error);
        }
    };

    const handleImport = async (file: File) => {
        return await parseShiftMaster(file);
    };

    const handleImportConfirm = async (data: ShiftMaster[]) => {
        try {
            const result = await bulkCreateShiftMasters(data);
            toast.success(result.message || `Imported ${data.length} records`);
            fetchShifts();
            setIsImportOpen(false);
        } catch (error) {
            console.error("Shift import failed", error);
            toast.error("Import failed");
        }
    };

    // Filter shifts
    const filteredShifts = useMemo(() => {
        if (!searchTerm) return shifts;
        const lower = searchTerm.toLowerCase();
        return shifts.filter(s => s.shiftName?.toLowerCase().includes(lower));
    }, [shifts, searchTerm]);

    // Paginated shifts
    const paginatedShifts = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        const endIndex = startIndex + itemsPerPage;
        return filteredShifts.slice(startIndex, endIndex);
    }, [filteredShifts, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(filteredShifts.length / itemsPerPage);

    const handleExport = () => {
        if (!filteredShifts.length) return;
        exportToExcel({
            data: filteredShifts as unknown as Record<string, unknown>[],
            columns: [
                { key: 'shiftName', header: 'Shift Name' },
                { key: 'startTime', header: 'Start Time' },
                { key: 'startUnit', header: 'Start Unit' },
                { key: 'endTime', header: 'End Time' },
                { key: 'endUnit', header: 'End Unit' },
            ],
            filename: `shift-master-${format(new Date(), 'yyyy-MM-dd')}`,
        });
    };

    const handlePrint = () => handlePrintReport({
        title: 'Shift Master List',
        dateLabel: format(new Date(), 'MMM d, yyyy'),
    });

    const handleItemsPerPageChange = (newItemsPerPage: number) => {
        setItemsPerPage(newItemsPerPage);
        setCurrentPage(1);
    };

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        Shift Master
                    </h1>
                    <p className="text-muted-foreground">Manage production shifts and timings</p>
                </div>
                <div className="flex gap-2 items-center">
                    <div className="relative w-48 lg:w-64">
                        <Search className="absolute left-2 top-2.5 h-4 w-4 text-muted-foreground" />
                        <Input
                            placeholder="Search shifts..."
                            value={searchTerm}
                            onChange={(e) => setSearchTerm(e.target.value)}
                            className="pl-8"
                        />
                    </div>
                    <Button variant="outline" onClick={() => checkPermission('edit', () => setIsImportOpen(true))}>
                        <Upload className="mr-2 h-4 w-4" /> Import
                    </Button>
                    <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button variant="outline" onClick={handleExport}><Download className="mr-2 h-4 w-4" /> Export</Button>
                    <Button onClick={() => checkPermission('edit', handleAdd)}><Plus className="mr-2 h-4 w-4" /> Add Shift</Button>
                </div>
            </div>



            {/* Main Table */}
            <GlassCard className="p-4">
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>Shift Name</TableHead>
                                <TableHead>Start Time</TableHead>
                                <TableHead>End Time</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center h-24 text-muted-foreground">
                                        Loading...
                                    </TableCell>
                                </TableRow>
                            ) : paginatedShifts.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={4} className="text-center h-24 text-muted-foreground">
                                        No shifts found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedShifts.map((shift) => (
                                    <TableRow key={shift.shiftId}>
                                        <TableCell className="font-medium">{shift.shiftName}</TableCell>
                                        <TableCell>{shift.startTime} {shift.startUnit}</TableCell>
                                        <TableCell>{shift.endTime} {shift.endUnit}</TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="icon" onClick={() => checkPermission('edit', () => handleEdit(shift))}>
                                                    <Edit className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => checkPermission('delete', () => handleDelete(shift.shiftId!))}>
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
                    totalItems={filteredShifts.length}
                    itemsPerPage={itemsPerPage}
                    onPageChange={setCurrentPage}
                    onItemsPerPageChange={handleItemsPerPageChange}
                />
            </GlassCard>

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{editingShift ? 'Edit Shift' : 'Add New Shift'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="shiftName" className="text-right">Name</Label>
                            <Input
                                id="shiftName"
                                value={formData.shiftName}
                                onChange={(e) => setFormData({ ...formData, shiftName: e.target.value })}
                                className="col-span-3"
                                placeholder="A, B, C"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="startTime" className="text-right">Start Time</Label>
                            <div className="col-span-3 flex gap-2">
                                <Input
                                    id="startTime"
                                    type="time"
                                    step="1"
                                    value={formData.startTime}
                                    onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                                    className="flex-1"
                                />
                                <Select
                                    value={formData.startUnit}
                                    onValueChange={(val) => setFormData({ ...formData, startUnit: val })}
                                >
                                    <SelectTrigger className="w-[80px]">
                                        <SelectValue placeholder="Unit" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="AM">AM</SelectItem>
                                        <SelectItem value="PM">PM</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="endTime" className="text-right">End Time</Label>
                            <div className="col-span-3 flex gap-2">
                                <Input
                                    id="endTime"
                                    type="time"
                                    step="1"
                                    value={formData.endTime}
                                    onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                                    className="flex-1"
                                />
                                <Select
                                    value={formData.endUnit}
                                    onValueChange={(val) => setFormData({ ...formData, endUnit: val })}
                                >
                                    <SelectTrigger className="w-[80px]">
                                        <SelectValue placeholder="Unit" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="AM">AM</SelectItem>
                                        <SelectItem value="PM">PM</SelectItem>
                                    </SelectContent>
                                </Select>
                            </div>
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSave}>Save changes</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>

            {/* Import Dialog */}
            <Dialog open={isImportOpen} onOpenChange={setIsImportOpen}>
                <DialogContent className="sm:max-w-[600px]">
                    <DialogHeader>
                        <DialogTitle>Import Shift Master</DialogTitle>
                    </DialogHeader>
                    <div className="py-4">
                        <MasterExcelUpload
                            onImport={handleImport}
                            onConfirm={(data) => {
                                handleImportConfirm(data);
                                setIsImportOpen(false);
                            }}
                            title="Import Shift Master"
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
