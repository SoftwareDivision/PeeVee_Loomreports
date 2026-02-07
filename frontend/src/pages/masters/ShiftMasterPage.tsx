import { useState, useEffect } from 'react';
import { Plus, Edit, Trash2, Download, Upload } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { GlassCard } from '@/components/ui/glass-card';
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
import { toast } from 'sonner';
import {
    getShiftMasters,
    createShiftMaster,
    updateShiftMaster,
    deleteShiftMaster,
    bulkCreateShiftMasters
} from '@/services/masterService';

export default function ShiftMasterPage() {
    const [shifts, setShifts] = useState<ShiftMaster[]>([]);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingShift, setEditingShift] = useState<ShiftMaster | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);

    const [formData, setFormData] = useState<ShiftMaster>({
        shiftName: '',
        startTime: '',
        endTime: ''
    });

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
        // Ensure times are in HH:mm:ss format for input type="time" if needed, 
        // though backend might return TimeSpan string "hh:mm:ss" which works generally.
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
                setShifts(prev => prev.filter(s => s.shiftId !== id)); // fix key mapping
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
            setIsImportOpen(false); // Close dialog on success
        } catch (error) {
            console.error("Shift import failed", error);
            toast.error("Import failed");
        }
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
                <div className="flex gap-2">
                    <Button variant="outline" onClick={() => setIsImportOpen(true)}>
                        <Upload className="mr-2 h-4 w-4" /> Import
                    </Button>
                    <Button variant="outline"><Download className="mr-2 h-4 w-4" /> Export</Button>
                    <Button onClick={handleAdd}><Plus className="mr-2 h-4 w-4" /> Add Shift</Button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                <div className="md:col-span-2 space-y-4">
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
                                    ) : shifts.map((shift) => (
                                        <TableRow key={shift.shiftId}>
                                            <TableCell className="font-medium bg-primary/5 rounded-l-md">{shift.shiftName}</TableCell>
                                            <TableCell>{shift.startTime}</TableCell>
                                            <TableCell>{shift.endTime}</TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-2">
                                                    <Button variant="ghost" size="icon" onClick={() => handleEdit(shift)}>
                                                        <Edit className="h-4 w-4" />
                                                    </Button>
                                                    <Button variant="ghost" size="icon" onClick={() => handleDelete(shift.shiftId!)}>
                                                        <Trash2 className="h-4 w-4 text-destructive" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        </div>
                    </GlassCard>
                </div>

                <div className="space-y-6">
                    <GlassCard className="p-6">
                        <h3 className="text-lg font-semibold mb-2">Statistics</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 rounded-lg bg-primary/5 border border-primary/10">
                                <div className="text-2xl font-bold text-primary">{shifts.length}</div>
                                <div className="text-xs text-muted-foreground">Total Shifts</div>
                            </div>
                        </div>
                    </GlassCard>
                </div>
            </div>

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
                            <Input
                                id="startTime"
                                type="time"
                                step="1"
                                value={formData.startTime}
                                onChange={(e) => setFormData({ ...formData, startTime: e.target.value })}
                                className="col-span-3"
                            />
                        </div>
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="endTime" className="text-right">End Time</Label>
                            <Input
                                id="endTime"
                                type="time"
                                step="1"
                                value={formData.endTime}
                                onChange={(e) => setFormData({ ...formData, endTime: e.target.value })}
                                className="col-span-3"
                            />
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
        </div>
    );
}
