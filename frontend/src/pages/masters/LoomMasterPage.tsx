import { useState, useEffect } from 'react';
import { motion } from 'framer-motion';
import { Plus, Search, Edit, Trash2, Download, Upload } from 'lucide-react';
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
    DialogTrigger,
    DialogFooter,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import { MasterExcelUpload } from '@/components/masters/MasterExcelUpload';
import { parseLoomMaster } from '@/utils/masterParsers';
import { LoomMaster } from '@/types/masters';
import { toast } from 'sonner';
import {
    getLoomMasters,
    createLoomMaster,
    updateLoomMaster,
    deleteLoomMaster,
    bulkCreateLoomMasters
} from '@/services/masterService';

export default function LoomMasterPage() {
    const [looms, setLooms] = useState<LoomMaster[]>([]);
    const [searchQuery, setSearchQuery] = useState('');
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingLoom, setEditingLoom] = useState<LoomMaster | null>(null);
    const [isLoading, setIsLoading] = useState(false);
    const [isImportOpen, setIsImportOpen] = useState(false);

    // Form State
    const [formData, setFormData] = useState<LoomMaster>({
        loomNo: 0,
        wvgShed: '',
        loomType: '',
        loomWidth: '',
        noOfFrames: '',
        ags: 'No'
    });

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
            loomNo: 0,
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

    const filteredLooms = looms.filter(l =>
        l.loomNo.toString().includes(searchQuery) ||
        (l.wvgShed && l.wvgShed.toLowerCase().includes(searchQuery.toLowerCase())) ||
        (l.loomType && l.loomType.toLowerCase().includes(searchQuery.toLowerCase()))
    );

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
                    <Button variant="outline" onClick={() => setIsImportOpen(true)}>
                        <Upload className="mr-2 h-4 w-4" /> Import
                    </Button>
                    <Button variant="outline" onClick={() => { }}>
                        <Download className="mr-2 h-4 w-4" /> Export
                    </Button>
                    <Button onClick={handleAdd}>
                        <Plus className="mr-2 h-4 w-4" /> Add Loom
                    </Button>
                </div>
            </div>

            <div className="grid grid-cols-1 md:grid-cols-3 gap-6">
                {/* Main List */}
                <div className="md:col-span-2 space-y-4">
                    <GlassCard className="p-4">
                        <div className="flex items-center gap-2 mb-4">
                            <Search className="h-4 w-4 text-muted-foreground" />
                            <Input
                                placeholder="Search by Loom No, Shed..."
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
                                    ) : filteredLooms.length === 0 ? (
                                        <TableRow>
                                            <TableCell colSpan={6} className="text-center h-24 text-muted-foreground">
                                                No looms found
                                            </TableCell>
                                        </TableRow>
                                    ) : (
                                        filteredLooms.map((loom) => (
                                            <TableRow key={loom.loomId}>
                                                <TableCell className="font-medium">{loom.loomNo}</TableCell>
                                                <TableCell>{loom.wvgShed}</TableCell>
                                                <TableCell>{loom.loomType}</TableCell>
                                                <TableCell>{loom.noOfFrames}</TableCell>
                                                <TableCell>{loom.loomWidth}</TableCell>
                                                <TableCell className="text-right">
                                                    <div className="flex justify-end gap-2">
                                                        <Button variant="ghost" size="icon" onClick={() => handleEdit(loom)}>
                                                            <Edit className="h-4 w-4" />
                                                        </Button>
                                                        <Button variant="ghost" size="icon" onClick={() => handleDelete(loom.loomId!)}>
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
                    </GlassCard>
                </div>

                {/* Sidebar Actions */}
                <div className="space-y-6">


                    <GlassCard className="p-6">
                        <h3 className="text-lg font-semibold mb-2">Statistics</h3>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="p-4 rounded-lg bg-primary/5 border border-primary/10">
                                <div className="text-2xl font-bold text-primary">{looms.length}</div>
                                <div className="text-xs text-muted-foreground">Total Looms</div>
                            </div>
                        </div>
                    </GlassCard>
                </div>
            </div>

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
                                type="number"
                                value={formData.loomNo}
                                onChange={(e) => setFormData({ ...formData, loomNo: parseInt(e.target.value) || 0 })}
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
                            title="Import Loom Master"
                        />
                    </div>
                </DialogContent>
            </Dialog>
        </div>
    );
}
