import { useState, useEffect } from 'react';
import {
    Dialog,
    DialogContent,
    DialogHeader,
    DialogTitle,
    DialogDescription,
} from '@/components/ui/dialog';
import {
    Table,
    TableBody,
    TableCell,
    TableHead,
    TableHeader,
    TableRow,
} from '@/components/ui/table';
import { Button } from '@/components/ui/button';
import { api } from '@/lib/api';
import { Pencil, Trash2, Plus } from 'lucide-react';
import { toast } from 'sonner';
import { LoomGroupForm } from './LoomGroupForm';

interface LoomGroup {
    groupId: number;
    groupName: string;
    loomRanges: string;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onGroupsChange: () => void;
}

export function LoomGroupTableDialog({ isOpen, onClose, onGroupsChange }: Props) {
    const [groups, setGroups] = useState<LoomGroup[]>([]);
    const [loading, setLoading] = useState(false);
    const [editingGroup, setEditingGroup] = useState<LoomGroup | null>(null);
    const [isFormOpen, setIsFormOpen] = useState(false);

    useEffect(() => {
        if (isOpen) {
            fetchGroups();
        }
    }, [isOpen]);

    const fetchGroups = async () => {
        setLoading(true);
        try {
            const res = await api.get('/api/LoomGroups');
            if (res.ok) {
                const data = await res.json();
                setGroups(data);
            }
        } catch (error) {
            console.error('Failed to fetch groups', error);
        } finally {
            setLoading(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm('Are you sure you want to delete this group?')) return;

        try {
            const res = await api.delete(`/api/LoomGroups/${id}`);
            if (res.ok) {
                toast.success('Group deleted successfully');
                fetchGroups();
                onGroupsChange();
            } else {
                toast.error('Failed to delete group');
            }
        } catch (error) {
            toast.error('Error deleting group');
        }
    };

    const handleFormSubmit = async (values: any) => {
        try {
            if (editingGroup) {
                const res = await api.put(`/api/LoomGroups/${editingGroup.groupId}`, {
                    ...values,
                    groupId: editingGroup.groupId
                });
                if (res.ok) {
                    toast.success('Group updated successfully');
                    fetchGroups();
                    onGroupsChange();
                } else {
                    toast.error('Failed to update group');
                }
            } else {
                const res = await api.post('/api/LoomGroups', values);
                if (res.ok) {
                    toast.success('Group added successfully');
                    fetchGroups();
                    onGroupsChange();
                } else {
                    toast.error('Failed to add group');
                }
            }
        } catch (error) {
            toast.error('Error saving group');
        }
    };

    return (
        <>
            <Dialog open={isOpen} onOpenChange={onClose}>
                <DialogContent className="sm:max-w-[600px] max-h-[80vh] overflow-hidden flex flex-col">
                    <DialogHeader className="flex flex-row items-center justify-between space-y-0 pb-4 border-b">
                        <div className="flex flex-col gap-1">
                            <DialogTitle>Manage Loom Groups</DialogTitle>
                            <DialogDescription>View and manage all your defined loom groups.</DialogDescription>
                        </div>
                        <Button size="sm" onClick={() => { setEditingGroup(null); setIsFormOpen(true); }}>
                            <Plus className="h-4 w-4 mr-2" /> Add New Group
                        </Button>
                    </DialogHeader>

                    <div className="flex-1 overflow-y-auto pt-4">
                        {loading ? (
                            <div className="p-8 text-center text-muted-foreground italic">Loading groups...</div>
                        ) : groups.length === 0 ? (
                            <div className="p-8 text-center text-muted-foreground italic">No groups defined.</div>
                        ) : (
                            <Table>
                                <TableHeader>
                                    <TableRow>
                                        <TableHead>Group Name</TableHead>
                                        <TableHead>Loom Ranges</TableHead>
                                        <TableHead className="text-right">Actions</TableHead>
                                    </TableRow>
                                </TableHeader>
                                <TableBody>
                                    {groups.map((group) => (
                                        <TableRow key={group.groupId} className="hover:bg-muted/50 transition-colors">
                                            <TableCell className="font-medium text-primary">{group.groupName}</TableCell>
                                            <TableCell>{group.loomRanges}</TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-1">
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="h-8 w-8 text-muted-foreground hover:text-primary"
                                                        onClick={() => {
                                                            setEditingGroup(group);
                                                            setIsFormOpen(true);
                                                        }}
                                                    >
                                                        <Pencil className="h-4 w-4" />
                                                    </Button>
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="h-8 w-8 text-muted-foreground hover:text-destructive"
                                                        onClick={() => handleDelete(group.groupId)}
                                                    >
                                                        <Trash2 className="h-4 w-4" />
                                                    </Button>
                                                </div>
                                            </TableCell>
                                        </TableRow>
                                    ))}
                                </TableBody>
                            </Table>
                        )}
                    </div>
                </DialogContent>
            </Dialog>

            {isFormOpen && (
                <LoomGroupForm
                    isOpen={isFormOpen}
                    onClose={() => setIsFormOpen(false)}
                    onSubmit={handleFormSubmit}
                    initialData={editingGroup ? {
                        groupName: editingGroup.groupName,
                        loomRanges: editingGroup.loomRanges,
                    } : undefined}
                />
            )}
        </>
    );
}
