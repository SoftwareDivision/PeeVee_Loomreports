import { useState, useMemo } from "react";
import { useQuery, useMutation, useQueryClient } from "@tanstack/react-query";
import { Card, CardContent } from "@/components/ui/card";
import { Input } from "@/components/ui/input";
import { Button } from "@/components/ui/button";
import { Loader2, Save, Plus, Edit, Trash2, Printer } from "lucide-react";
import { toast } from "sonner";
import { api } from "@/lib/api";
import { GlassCard } from "@/components/ui/glass-card";
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from "@/components/ui/table";
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogFooter,
} from "@/components/ui/dialog";
import { Label } from "@/components/ui/label";
import { IsoNumberMaster } from "@/types/masters";
import { handlePrintReport } from "@/utils/printUtils";
import { getUtcNow } from "@/utils/dateUtils";
import { format } from "date-fns";

const IsoNumberMasterPage = () => {
    const queryClient = useQueryClient();
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [editingItem, setEditingItem] = useState<IsoNumberMaster | null>(null);
    const [formData, setFormData] = useState<IsoNumberMaster>({ isoNumber: "" });

    const { data: isoNumbers = [], isLoading } = useQuery<IsoNumberMaster[]>({
        queryKey: ["isoNumberMaster"],
        queryFn: async () => {
            const response = await api.get("/api/IsoNumberMasters");
            if (response.ok) {
                return await response.json();
            }
            return [];
        },
    });

    const saveMutation = useMutation({
        mutationFn: async (data: IsoNumberMaster) => {
            if (data.id) {
                const response = await api.put(`/api/IsoNumberMasters/${data.id}`, data);
                if (!response.ok) throw new Error("Failed to update ISO number");
            } else {
                const response = await api.post("/api/IsoNumberMasters", data);
                if (!response.ok) throw new Error("Failed to create ISO number");
            }
        },
        onSuccess: () => {
            toast.success(`ISO Number ${editingItem ? 'updated' : 'added'} successfully`);
            setIsDialogOpen(false);
            queryClient.invalidateQueries({ queryKey: ["isoNumberMaster"] });
            queryClient.invalidateQueries({ queryKey: ["groupWiseReport"] });
        },
        onError: () => {
            toast.error("Failed to save ISO Number");
        },
    });

    const deleteMutation = useMutation({
        mutationFn: async (id: number) => {
            const response = await api.delete(`/api/IsoNumberMasters/${id}`);
            if (!response.ok) throw new Error("Failed to delete ISO number");
        },
        onSuccess: () => {
            toast.success("ISO Number deleted successfully");
            queryClient.invalidateQueries({ queryKey: ["isoNumberMaster"] });
        },
        onError: () => {
            toast.error("Failed to delete ISO Number");
        },
    });

    const handleAdd = () => {
        setEditingItem(null);
        setFormData({ isoNumber: "" });
        setIsDialogOpen(true);
    };

    const handleEdit = (item: IsoNumberMaster) => {
        setEditingItem(item);
        setFormData(item);
        setIsDialogOpen(true);
    };

    const handleDelete = (id: number) => {
        if (confirm("Are you sure you want to delete this ISO number?")) {
            deleteMutation.mutate(id);
        }
    };

    const handleSave = () => {
        if (!formData.isoNumber.trim()) {
            toast.error("ISO Number cannot be empty");
            return;
        }
        saveMutation.mutate(formData);
    };

    const handlePrint = () => handlePrintReport({
        title: 'ISO Number Master List',
        dateLabel: format(getUtcNow(), 'MMM d, yyyy'),
    });

    return (
        <div className="space-y-6 container mx-auto p-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        ISO Number Master
                    </h1>
                    <p className="text-muted-foreground">Manage ISO Number configurations for reports</p>
                </div>
                <div className="flex gap-2">
                    <Button variant="outline" onClick={handlePrint}>
                        <Printer className="mr-2 h-4 w-4" /> Print
                    </Button>
                    <Button onClick={handleAdd}>
                        <Plus className="mr-2 h-4 w-4" /> Add ISO Number
                    </Button>
                </div>
            </div>

            <GlassCard className="p-4">
                <div className="rounded-md border">
                    <Table>
                        <TableHeader>
                            <TableRow>
                                <TableHead>ISO Number</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {isLoading ? (
                                <TableRow>
                                    <TableCell colSpan={2} className="text-center h-24 text-muted-foreground">
                                        <Loader2 className="h-6 w-6 animate-spin mx-auto" />
                                    </TableCell>
                                </TableRow>
                            ) : isoNumbers.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={2} className="text-center h-24 text-muted-foreground">
                                        No ISO numbers found
                                    </TableCell>
                                </TableRow>
                            ) : (
                                isoNumbers.map((item) => (
                                    <TableRow key={item.id}>
                                        <TableCell className="font-medium">{item.isoNumber}</TableCell>
                                        <TableCell className="text-right">
                                            <div className="flex justify-end gap-2">
                                                <Button variant="ghost" size="icon" onClick={() => handleEdit(item)}>
                                                    <Edit className="h-4 w-4" />
                                                </Button>
                                                <Button variant="ghost" size="icon" onClick={() => handleDelete(item.id!)}>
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

            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="sm:max-w-[425px]">
                    <DialogHeader>
                        <DialogTitle>{editingItem ? 'Edit ISO Number' : 'Add New ISO Number'}</DialogTitle>
                    </DialogHeader>
                    <div className="grid gap-4 py-4">
                        <div className="grid grid-cols-4 items-center gap-4">
                            <Label htmlFor="isoNumber" className="text-right">ISO Number</Label>
                            <Input
                                id="isoNumber"
                                value={formData.isoNumber}
                                onChange={(e) => setFormData({ ...formData, isoNumber: e.target.value })}
                                className="col-span-3"
                                placeholder="e.g. DI/WVG/PDN/02"
                            />
                        </div>
                    </div>
                    <DialogFooter>
                        <Button type="submit" onClick={handleSave} disabled={saveMutation.isPending}>
                            {saveMutation.isPending && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                            {editingItem ? 'Update' : 'Save'}
                        </Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default IsoNumberMasterPage;
