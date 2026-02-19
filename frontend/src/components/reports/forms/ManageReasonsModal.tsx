import { useState, useEffect } from 'react';
import { Reorder, useDragControls } from 'framer-motion';
import { Loader2, Plus, GripVertical, Pencil, Trash2, X, Save, Check } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { api } from '@/lib/api';
import { toast } from 'sonner';

interface Reason {
    id: number;
    reasonName: string;
    sequence: number;
    isActive: boolean;
}

interface Props {
    isOpen: boolean;
    onClose: () => void;
    onUpdate: () => void;
}

export function ManageReasonsModal({ isOpen, onClose, onUpdate }: Props) {
    const [reasons, setReasons] = useState<Reason[]>([]);
    const [loading, setLoading] = useState(false);
    const [newReason, setNewReason] = useState('');
    const [adding, setAdding] = useState(false);

    // Editing state
    const [editingId, setEditingId] = useState<number | null>(null);
    const [editName, setEditName] = useState('');

    useEffect(() => {
        if (isOpen) {
            fetchReasons();
        }
    }, [isOpen]);

    const fetchReasons = async () => {
        setLoading(true);
        try {
            const res = await api.get('/api/DetentionReasons');
            if (res.ok) {
                const data = await res.json();
                setReasons(data);
            }
        } catch (e) {
            console.error(e);
            toast.error("Failed to load reasons");
        } finally {
            setLoading(false);
        }
    };

    const handleAdd = async () => {
        if (!newReason.trim()) return;
        setAdding(true);
        try {
            const res = await api.post('/api/DetentionReasons', { reasonName: newReason });
            if (res.ok) {
                const added = await res.json();
                setReasons(prev => [...prev, added]);
                setNewReason('');
                toast.success("Reason added");
                onUpdate();
            }
        } catch (e) {
            console.error(e);
            toast.error("Failed to add reason");
        } finally {
            setAdding(false);
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this reason?")) return;
        try {
            const res = await api.delete(`/api/DetentionReasons/${id}`);
            if (res.ok) {
                setReasons(prev => prev.filter(r => r.id !== id));
                toast.success("Reason deleted");
                onUpdate();
            }
        } catch (e) {
            console.error(e);
            toast.error("Failed to delete reason");
        }
    };

    const startEdit = (r: Reason) => {
        setEditingId(r.id);
        setEditName(r.reasonName);
    };

    const saveEdit = async () => {
        if (!editingId || !editName.trim()) return;
        try {
            const res = await api.put(`/api/DetentionReasons/${editingId}`, { id: editingId, reasonName: editName });
            if (res.ok) {
                setReasons(prev => prev.map(r => r.id === editingId ? { ...r, reasonName: editName } : r));
                setEditingId(null);
                setEditName('');
                toast.success("Reason updated");
                onUpdate();
            }
        } catch (e) {
            console.error(e);
            toast.error("Failed to update reason");
        }
    };

    const handleReorder = async (newOrder: Reason[]) => {
        setReasons(newOrder); // Optimistic update
        try {
            const ids = newOrder.map(r => r.id);
            await api.put('/api/DetentionReasons/reorder', ids);
            onUpdate();
        } catch (e) {
            console.error(e);
            toast.error("Failed to save order");
            fetchReasons(); // Revert
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-md max-h-[80vh] flex flex-col">
                <DialogHeader>
                    <DialogTitle>Manage Detention Reasons</DialogTitle>
                    <DialogDescription>
                        Add, edit, delete, or reorder reasons. Drag to reorder.
                    </DialogDescription>
                </DialogHeader>

                <div className="flex gap-2 mb-4">
                    <Input
                        placeholder="New Reason Name..."
                        value={newReason}
                        onChange={e => setNewReason(e.target.value)}
                        onKeyDown={e => e.key === 'Enter' && handleAdd()}
                    />
                    <Button onClick={handleAdd} disabled={adding || !newReason.trim()}>
                        {adding ? <Loader2 className="w-4 h-4 animate-spin" /> : <Plus className="w-4 h-4" />}
                    </Button>
                </div>

                <div className="flex-1 overflow-y-auto pr-2">
                    {loading ? (
                        <div className="flex justify-center p-4"><Loader2 className="animate-spin" /></div>
                    ) : (
                        <Reorder.Group axis="y" values={reasons} onReorder={handleReorder} className="space-y-2">
                            {reasons.map(reason => (
                                <Reorder.Item key={reason.id} value={reason} className="bg-white dark:bg-slate-800 border rounded-md p-2 flex items-center gap-3 shadow-sm">
                                    <GripVertical className="w-4 h-4 text-slate-400 cursor-grab active:cursor-grabbing" />

                                    {editingId === reason.id ? (
                                        <div className="flex-1 flex gap-2">
                                            <Input
                                                value={editName}
                                                onChange={e => setEditName(e.target.value)}
                                                className="h-8"
                                                autoFocus
                                            />
                                            <Button size="sm" variant="ghost" onClick={saveEdit}><Check className="w-4 h-4 text-green-500" /></Button>
                                            <Button size="sm" variant="ghost" onClick={() => setEditingId(null)}><X className="w-4 h-4 text-red-500" /></Button>
                                        </div>
                                    ) : (
                                        <>
                                            <span className="flex-1 font-medium">{reason.reasonName}</span>
                                            <div className="flex gap-1">
                                                <Button size="sm" variant="ghost" onClick={() => startEdit(reason)}>
                                                    <Pencil className="w-3 h-3 text-slate-500" />
                                                </Button>
                                                <Button size="sm" variant="ghost" onClick={() => handleDelete(reason.id)}>
                                                    <Trash2 className="w-3 h-3 text-red-500" />
                                                </Button>
                                            </div>
                                        </>
                                    )}
                                </Reorder.Item>
                            ))}
                        </Reorder.Group>
                    )}
                    {!loading && reasons.length === 0 && (
                        <div className="text-center text-slate-500 p-4">No reasons found. Add one above.</div>
                    )}
                </div>

                <DialogFooter>
                    <Button onClick={onClose}>Close</Button>
                </DialogFooter>
            </DialogContent>
        </Dialog>
    );
}
