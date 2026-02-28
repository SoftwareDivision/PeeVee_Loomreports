import { useState, useEffect } from 'react';
import { format } from 'date-fns';
import { Loader2, Plus, Save } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle, DialogFooter, DialogDescription } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Label } from '@/components/ui/label';
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from '@/components/ui/select';
import { api } from '@/lib/api';
import { toast } from 'sonner';
import { ManageReasonsModal } from './ManageReasonsModal';

interface Props {
    isOpen: boolean;
    onClose: () => void;
    defaultDate?: Date;
    onSuccess?: () => void;
    mode?: 'group' | 'loomType';
    loomTypes?: string[];
}

interface LoomGroup {
    id: string;
    name: string;
}

interface DetentionReason {
    id: number;
    reasonName: string;
}

// Map id (groupId or loomType) -> reasonId -> value (HH:MM)
type DetentionEntries = Record<string, Record<number, string>>;

export function MajorDetentionForm({ isOpen, onClose, defaultDate, onSuccess, mode = 'group', loomTypes = [] }: Props) {
    const [date, setDate] = useState<Date>(defaultDate || new Date());
    const [shift, setShift] = useState<string>('A');
    const [loading, setLoading] = useState(false);
    const [groups, setGroups] = useState<LoomGroup[]>([]);
    const [reasons, setReasons] = useState<DetentionReason[]>([]);
    const [entries, setEntries] = useState<DetentionEntries>({});

    // Manage Reasons State
    const [isManageReasonsOpen, setIsManageReasonsOpen] = useState(false);

    // Fetch initial data
    useEffect(() => {
        if (isOpen) {
            if (defaultDate) setDate(defaultDate);
            fetchGroupsAndReasons();
        }
    }, [isOpen, defaultDate]);

    // Fetch existing data when context changes
    useEffect(() => {
        if (isOpen && groups.length > 0 && reasons.length > 0) {
            fetchExistingData();
        }
    }, [date, shift, isOpen, groups, reasons]);

    const fetchGroupsAndReasons = async () => {
        try {
            let groupData: LoomGroup[] = [];

            const reasonRes = await api.get('/api/DetentionReasons');

            if (mode === 'group') {
                const groupRes = await api.get('/api/LoomGroups');
                if (groupRes.ok) {
                    const rawGroups = await groupRes.json();
                    groupData = rawGroups.map((g: any) => ({ id: g.groupId.toString(), name: g.groupName }));
                }
            } else {
                groupData = loomTypes.map(t => ({ id: t, name: t }));
            }

            if (reasonRes.ok) {
                const reasonData = await reasonRes.json();

                setGroups(groupData);
                setReasons(reasonData);

                // Initialize entries structure
                const initialEntries: DetentionEntries = {};
                groupData.forEach((g: LoomGroup) => {
                    initialEntries[g.id] = {};
                    reasonData.forEach((r: DetentionReason) => {
                        initialEntries[g.id][r.id] = '';
                    });
                });
                setEntries(initialEntries);
            }
        } catch (e) {
            console.error(e);
            toast.error("Failed to load setup data");
        }
    };

    const fetchExistingData = async () => {
        setLoading(true);
        try {
            const url = `/api/Reports/major-detentions?date=${format(date, 'yyyy-MM-dd')}&shift=${shift}`;
            const res = await api.get(url);
            if (res.ok) {
                const data = await res.json();
                // data is List<MajorDetention> : { detentionReasonId, minutes, groupId ... }

                const newEntries: DetentionEntries = {};

                // Initialize with empty
                groups.forEach(g => {
                    newEntries[g.id] = {};
                    reasons.forEach(r => {
                        newEntries[g.id][r.id] = '';
                    });
                });

                // Fill with fetched data
                data.forEach((d: any) => {
                    const idKey = mode === 'group' ? d.groupId?.toString() : d.loomType;
                    if (idKey && newEntries[idKey]) {
                        newEntries[idKey][d.detentionReasonId] = minutesToHHMM(d.minutes);
                    }
                });

                setEntries(newEntries);
            }
        } catch (e) {
            console.error(e);
        } finally {
            setLoading(false);
        }
    };

    const minutesToHHMM = (mins: number) => {
        if (!mins) return '';
        const hours = Math.floor(mins / 60);
        const m = Math.round(mins % 60);
        return `${hours.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    const hhmmToMinutes = (timeStr: string) => {
        if (!timeStr) return 0;
        const [h, m] = timeStr.split(':').map(Number);
        return (h || 0) * 60 + (m || 0);
    };

    const handleInputChange = (id: string, reasonId: number, value: string) => {
        setEntries(prev => ({
            ...prev,
            [id]: {
                ...prev[id],
                [reasonId]: value
            }
        }));
    };


    const handleSubmit = async () => {
        setLoading(true);
        try {
            const payload = {
                date: format(date, 'yyyy-MM-dd'),
                shift,
                entries: Object.entries(entries).map(([id, reasonMap]) => ({
                    groupId: mode === 'group' ? parseInt(id) : null,
                    loomType: mode === 'loomType' ? id : null,
                    detentions: Object.entries(reasonMap).map(([reasonId, value]) => ({
                        reasonId: parseInt(reasonId),
                        minutes: hhmmToMinutes(value)
                    })).filter(d => d.minutes > 0)
                })).filter(g => g.detentions.length > 0)
            };

            const res = await api.post('/api/Reports/major-detentions', payload);

            if (res.ok) {
                toast.success("Detentions saved successfully");
                if (onSuccess) onSuccess();
                onClose();
            } else {
                const err = await res.json().catch(() => ({}));
                toast.error(err.Message || "Failed to save data");
            }
        } catch (e) {
            console.error(e);
            toast.error("Error saving data");
        } finally {
            setLoading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={onClose}>
            <DialogContent className="max-w-[95vw] w-full max-h-[90vh] flex flex-col p-0 gap-0">
                <DialogHeader className="p-4 py-3 border-b">
                    <DialogTitle>Major Detentions Entry</DialogTitle>
                </DialogHeader>

                <div className="p-4 grid grid-cols-2 gap-4 bg-slate-50 dark:bg-slate-900 border-b items-end">
                    <div className="grid w-full items-center gap-1.5">
                        <Label>Date</Label>
                        <Input
                            type="date"
                            value={format(date, 'yyyy-MM-dd')}
                            onChange={(e) => setDate(new Date(e.target.value))}
                            className="bg-white dark:bg-slate-800"
                        />
                    </div>
                    <div className="flex items-end gap-2">
                        <div className="grid w-full items-center gap-1.5 flex-1">
                            <Label>Shift</Label>
                            <Select value={shift} onValueChange={setShift}>
                                <SelectTrigger className="bg-white dark:bg-slate-800">
                                    <SelectValue placeholder="Select shift" />
                                </SelectTrigger>
                                <SelectContent>
                                    <SelectItem value="A">Shift A</SelectItem>
                                    <SelectItem value="B">Shift B</SelectItem>
                                    <SelectItem value="C">Shift C</SelectItem>
                                </SelectContent>
                            </Select>
                        </div>
                        <Button size="sm" variant="outline" onClick={() => setIsManageReasonsOpen(true)} className="mb-0.5">
                            <Plus className="w-4 h-4 mr-1" /> Manage Reasons
                        </Button>
                    </div>
                </div>

                <div className="flex-1 overflow-auto p-0">
                    <table className="w-full text-sm border-collapse">
                        <thead className="bg-slate-100 dark:bg-slate-800 sticky top-0 z-10 shadow-sm">
                            <tr>
                                <th className="p-2 pl-4 text-left font-semibold border-b border-r min-w-[150px] bg-slate-100 dark:bg-slate-800 sticky left-0 z-20">Group</th>
                                {reasons.map(r => (
                                    <th key={r.id} className="p-2 text-center font-medium border-b min-w-[100px] whitespace-nowrap">
                                        {r.reasonName}
                                    </th>
                                ))}
                            </tr>
                        </thead>
                        <tbody>
                            {groups.map(g => (
                                <tr key={g.id} className="border-b last:border-0 hover:bg-slate-50 dark:hover:bg-slate-800/50">
                                    <td className="p-2 pl-4 font-medium border-r bg-slate-50/80 dark:bg-slate-900/80 sticky left-0 z-10">
                                        {g.name}
                                    </td>
                                    {reasons.map(r => (
                                        <td key={r.id} className="p-1 border-r last:border-r-0">
                                            <Input
                                                type="text"
                                                placeholder="00:00"
                                                className="h-8 text-center border-0 bg-transparent focus-visible:ring-0 focus-visible:bg-white dark:focus-visible:bg-slate-800 px-1"
                                                value={entries[g.id]?.[r.id] || ''}
                                                onChange={(e) => handleInputChange(g.id, r.id, e.target.value)}
                                            />
                                        </td>
                                    ))}
                                </tr>
                            ))}
                            {groups.length === 0 && !loading && (
                                <tr><td colSpan={reasons.length + 1} className="p-8 text-center text-slate-500">No groups found</td></tr>
                            )}
                        </tbody>
                    </table>
                </div>


                <DialogFooter className="p-4 border-t bg-slate-50 dark:bg-slate-900">
                    <Button variant="outline" onClick={onClose} disabled={loading}>Cancel</Button>
                    <Button onClick={handleSubmit} disabled={loading}>
                        {loading && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}
                        <Save className="w-4 h-4 mr-2" /> Save Changes
                    </Button>
                </DialogFooter>

                <ManageReasonsModal
                    isOpen={isManageReasonsOpen}
                    onClose={() => setIsManageReasonsOpen(false)}
                    onUpdate={fetchGroupsAndReasons}
                />
            </DialogContent>
        </Dialog>
    );
}
