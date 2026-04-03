import React, { useState, useEffect, useMemo } from 'react';
import { formulaService, FormulaMaster } from '../services/formulaService';
import { format } from 'date-fns';
import { Plus, RefreshCw, Trash2, Edit, Save, X, Calculator, Search, Filter } from 'lucide-react';
import { Button } from '@/components/ui/button';
import { Input } from '@/components/ui/input';
import { Textarea } from '@/components/ui/textarea';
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
    DialogDescription,
} from '@/components/ui/dialog';
import { Label } from '@/components/ui/label';
import {
    Select,
    SelectContent,
    SelectItem,
    SelectTrigger,
    SelectValue,
} from "@/components/ui/select";
import { TablePagination } from '@/components/ui/table-pagination';
import { toast } from 'sonner';

const FormulaMasterPage: React.FC = () => {
    const [formulas, setFormulas] = useState<FormulaMaster[]>([]);
    const [loading, setLoading] = useState(true);
    const [isDialogOpen, setIsDialogOpen] = useState(false);
    const [searchQuery, setSearchQuery] = useState('');
    
    // Pagination state
    const [currentPage, setCurrentPage] = useState(1);
    const [itemsPerPage, setItemsPerPage] = useState(25);
    
    // Form state
    const [newFormula, setNewFormula] = useState({
        name: '',
        expression: '',
        effectiveFrom: format(new Date(), 'yyyy-MM-dd'),
        description: '',
        scope: ''
    });
    
    const [testParams, setTestParams] = useState<string>('{"Production": 1000, "AvgPick": 50}');
    const [testResult, setTestResult] = useState<number | null>(null);
    const [isCustomName, setIsCustomName] = useState(false);
    const [refreshing, setRefreshing] = useState(false);

    // Hardcoded scopes for now, or fetch from API if we want dynamic list
    const availableScopes = ["", "Group-wise", "E-Shed", "Summary", "Shift-wise"];

    useEffect(() => {
        fetchFormulas();
    }, []);

    const fetchFormulas = async () => {
        try {
            setLoading(true);
            const data = await formulaService.getAll();
            setFormulas(data);
        } catch (error) {
            console.error("Error fetching formulas:", error);
            toast.error("Failed to fetch formulas");
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newFormula.name || !newFormula.expression || !newFormula.effectiveFrom) {
            toast.error("Please fill all required fields");
            return;
        }

        try {
            // Send null if scope is empty string (Global)
            const payload = {
                ...newFormula,
                scope: newFormula.scope === "" ? undefined : newFormula.scope
            };
            await formulaService.create(payload);
            toast.success("Formula version created successfully!");
            setNewFormula({ ...newFormula, expression: '', description: '' }); 
            setIsDialogOpen(false);
            fetchFormulas();
        } catch (error) {
            console.error("Error creating formula:", error);
            toast.error("Failed to create formula");
        }
    };

    const handleTest = async () => {
        try {
            const params = JSON.parse(testParams);
            const result = await formulaService.test(newFormula.expression, params);
            setTestResult(result.result);
            toast.success("Expression test completed!");
        } catch (error) {
            console.error("Test error:", error);
            toast.error("Test failed. Check JSON format and expression syntax.");
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this version?")) return;
        try {
            await formulaService.delete(id);
            toast.success("Version deleted");
            fetchFormulas();
        } catch (error) {
            console.error("Error deleting formula:", error);
            toast.error("Failed to delete formula");
        }
    };

    const handleRefresh = async () => {
        try {
            setRefreshing(true);
            await formulaService.refresh();
            toast.success("Formula cache cleared! Reports will now use latest data.");
        } catch (error) {
            console.error("Refresh error:", error);
            toast.error("Failed to refresh cache");
        } finally {
            setRefreshing(false);
        }
    };

    const distinctNames = useMemo(() => Array.from(new Set(formulas.map(f => f.name))), [formulas]);

    const filteredFormulas = useMemo(() => {
        const query = searchQuery.toLowerCase();
        return formulas.filter(f => 
            f.name.toLowerCase().includes(query) || 
            f.expression.toLowerCase().includes(query) ||
            (f.scope && f.scope.toLowerCase().includes(query)) ||
            (f.description && f.description.toLowerCase().includes(query))
        );
    }, [formulas, searchQuery]);

    // Paginated formulas
    const paginatedFormulas = useMemo(() => {
        const startIndex = (currentPage - 1) * itemsPerPage;
        return filteredFormulas.slice(startIndex, startIndex + itemsPerPage);
    }, [filteredFormulas, currentPage, itemsPerPage]);

    const totalPages = Math.ceil(filteredFormulas.length / itemsPerPage);

    const handleItemsPerPageChange = (newSize: number) => {
        setItemsPerPage(newSize);
        setCurrentPage(1);
    };

    // Reset page on search
    useEffect(() => {
        setCurrentPage(1);
    }, [searchQuery]);

    const handleAdd = () => {
        setNewFormula({
            name: '',
            expression: '',
            effectiveFrom: format(new Date(), 'yyyy-MM-dd'),
            description: '',
            scope: ''
        });
        setIsCustomName(true);
        setIsDialogOpen(true);
    };

    return (
        <div className="container mx-auto p-6 space-y-6">
            <div className="flex flex-col md:flex-row justify-between items-start md:items-center gap-4">
                <div>
                    <h1 className="text-3xl font-bold bg-gradient-to-r from-primary to-primary/60 bg-clip-text text-transparent">
                        Formula Master
                    </h1>
                    <p className="text-muted-foreground">Define and manage calculation logic across reports</p>
                </div>
                <div className="flex flex-wrap gap-2">
                    <Button 
                        variant="outline" 
                        onClick={handleRefresh} 
                        disabled={refreshing}
                    >
                        <RefreshCw className={`mr-2 h-4 w-4 ${refreshing ? 'animate-spin' : ''}`} />
                        {refreshing ? 'Refreshing...' : 'Refresh Cache'}
                    </Button>
                    <Button onClick={handleAdd} className="gap-2">
                        <Plus className="h-4 w-4" /> Add Formula
                    </Button>
                </div>
            </div>

            {/* Main Content: Formula List */}
            <GlassCard className="p-0 overflow-hidden border-primary/10">
                <div className="p-4 border-b bg-muted/30 flex items-center gap-3">
                    <Search className="h-4 w-4 text-muted-foreground" />
                    <Input 
                        placeholder="Search formulas, expressions, or scopes..." 
                        value={searchQuery}
                        onChange={(e) => setSearchQuery(e.target.value)}
                        className="max-w-md bg-background/50"
                    />
                    <div className="ml-auto text-xs font-medium text-muted-foreground bg-background/50 px-2 py-1 rounded-md border">
                        {filteredFormulas.length} Versions Found
                    </div>
                </div>

                <div className="overflow-x-auto">
                    <Table>
                        <TableHeader className="bg-muted/50">
                            <TableRow>
                                <TableHead className="w-[200px]">Formula Name</TableHead>
                                <TableHead className="w-[120px]">Scope</TableHead>
                                <TableHead>Expression</TableHead>
                                <TableHead className="w-[150px]">Effective From</TableHead>
                                <TableHead className="text-right">Actions</TableHead>
                            </TableRow>
                        </TableHeader>
                        <TableBody>
                            {loading ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-64 text-center">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <RefreshCw className="h-8 w-8 animate-spin text-primary/40" />
                                            <p className="text-muted-foreground animate-pulse">Loading formulas...</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : paginatedFormulas.length === 0 ? (
                                <TableRow>
                                    <TableCell colSpan={5} className="h-64 text-center">
                                        <div className="flex flex-col items-center justify-center gap-2">
                                            <Filter className="h-8 w-8 text-muted-foreground/40" />
                                            <p className="text-muted-foreground">No formulas found matching your search.</p>
                                        </div>
                                    </TableCell>
                                </TableRow>
                            ) : (
                                paginatedFormulas.map((formula) => {
                                    return (
                                        <TableRow key={formula.id} className="group hover:bg-primary/5 transition-colors">
                                            <TableCell className="font-bold text-primary/80">
                                                {formula.name}
                                                {formula.description && (
                                                    <p className="text-[10px] font-normal text-muted-foreground mt-0.5 line-clamp-1 italic">
                                                        {formula.description}
                                                    </p>
                                                )}
                                            </TableCell>
                                            <TableCell>
                                                <span className={`px-2 py-0.5 rounded text-[10px] font-bold uppercase tracking-wider ${formula.scope ? 'bg-purple-100 text-purple-700 dark:bg-purple-900/30' : 'bg-slate-100 text-slate-600 dark:bg-slate-800'}`}>
                                                    {formula.scope || 'Global'}
                                                </span>
                                            </TableCell>
                                            <TableCell>
                                                <code className="text-xs font-mono bg-muted px-1.5 py-0.5 rounded border border-primary/5 text-foreground/90">
                                                    {formula.expression}
                                                </code>
                                            </TableCell>
                                            <TableCell className="text-xs text-muted-foreground font-medium">
                                                {format(new Date(formula.effectiveFrom.includes('T') ? formula.effectiveFrom : `${formula.effectiveFrom}T00:00:00`), 'dd-MMM-yyyy')}
                                            </TableCell>
                                            <TableCell className="text-right">
                                                <div className="flex justify-end gap-1 opacity-0 group-hover:opacity-100 transition-opacity">
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="h-8 w-8 text-primary"
                                                        onClick={() => {
                                                            const { id, ...rest } = formula;
                                                            setNewFormula({
                                                                ...rest,
                                                                effectiveFrom: format(new Date(), 'yyyy-MM-dd')
                                                            });
                                                            setIsCustomName(false);
                                                            setIsDialogOpen(true);
                                                        }}
                                                        title="Create new version"
                                                    >
                                                        <Plus className="h-4 w-4" />
                                                    </Button>
                                                    <Button 
                                                        variant="ghost" 
                                                        size="icon" 
                                                        className="h-8 w-8 text-destructive"
                                                        onClick={() => handleDelete(formula.id)}
                                                        title="Delete version"
                                                    >
                                                        <Trash2 className="h-4 w-4" />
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
                
                <div className="p-4 border-t bg-muted/20">
                    <TablePagination
                        currentPage={currentPage}
                        totalPages={totalPages}
                        totalItems={filteredFormulas.length}
                        itemsPerPage={itemsPerPage}
                        onPageChange={setCurrentPage}
                        onItemsPerPageChange={handleItemsPerPageChange}
                    />
                </div>
            </GlassCard>

            {/* Create/Update Dialog */}
            <Dialog open={isDialogOpen} onOpenChange={setIsDialogOpen}>
                <DialogContent className="max-w-2xl border-primary/20 backdrop-blur-xl bg-background/95">
                    <DialogHeader>
                        <DialogTitle className="flex items-center gap-2 text-2xl font-bold">
                            <Calculator className="h-6 w-6 text-primary" />
                            {isCustomName ? 'New Formula' : `Add Version: ${newFormula.name}`}
                        </DialogTitle>
                        <DialogDescription>
                            Create a new formula version. New versions take effect from the specified date.
                        </DialogDescription>
                    </DialogHeader>

                    <div className="grid grid-cols-2 gap-6 py-4">
                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-tight text-muted-foreground">Formula Name</Label>
                                {isCustomName ? (
                                    <Input 
                                        placeholder="e.g. TotalProduction" 
                                        value={newFormula.name}
                                        onChange={e => setNewFormula({...newFormula, name: e.target.value})}
                                    />
                                ) : (
                                    <div className="flex items-center h-10 px-3 py-2 rounded-md border bg-muted/40 font-bold text-primary">
                                        {newFormula.name}
                                    </div>
                                )}
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-tight text-muted-foreground">Scope (Default: Global)</Label>
                                <Select 
                                    value={newFormula.scope || ''} 
                                    onValueChange={v => setNewFormula({...newFormula, scope: v})}
                                >
                                    <SelectTrigger>
                                        <SelectValue placeholder="Global (Default)" />
                                    </SelectTrigger>
                                    <SelectContent>
                                        <SelectItem value="global">Global (All Reports)</SelectItem>
                                        {availableScopes.filter(s => s !== "").map(s => (
                                            <SelectItem key={s} value={s}>{s}</SelectItem>
                                        ))}
                                    </SelectContent>
                                </Select>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-tight text-muted-foreground">Effective From</Label>
                                <Input 
                                    type="date"
                                    value={newFormula.effectiveFrom}
                                    onChange={e => setNewFormula({...newFormula, effectiveFrom: e.target.value})}
                                />
                            </div>
                        </div>

                        <div className="space-y-4">
                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-tight text-muted-foreground">Expression</Label>
                                <Textarea 
                                    placeholder="e.g. 39.37 * Production * Pick" 
                                    className="font-mono h-[100px] text-sm bg-muted/30 focus:bg-background transition-colors"
                                    value={newFormula.expression}
                                    onChange={e => setNewFormula({...newFormula, expression: e.target.value})}
                                />
                                <p className="text-[10px] text-muted-foreground leading-relaxed">
                                    Use +, -, *, /, (, ) and numeric constants or available parameter names.
                                </p>
                            </div>

                            <div className="space-y-2">
                                <Label className="text-xs font-bold uppercase tracking-tight text-muted-foreground">Description</Label>
                                <Input 
                                    placeholder="Brief summary of what this formula does"
                                    value={newFormula.description}
                                    onChange={e => setNewFormula({...newFormula, description: e.target.value})}
                                />
                            </div>
                        </div>
                    </div>

                    <div className="border-t pt-4 mt-2">
                        <div className="flex items-center justify-between mb-3">
                            <Label className="text-xs font-bold uppercase tracking-tight text-primary flex items-center gap-1.5">
                                <Calculator className="h-3.5 w-3.5" />
                                Test Environment
                            </Label>
                            <Button 
                                variant="outline" 
                                size="sm" 
                                onClick={handleTest}
                                className="h-7 text-xs font-bold"
                            >
                                Run Test
                            </Button>
                        </div>
                        <div className="grid grid-cols-2 gap-4">
                            <div className="space-y-1">
                                <span className="text-[10px] text-muted-foreground uppercase font-bold">Parameters (JSON)</span>
                                <Input 
                                    className="font-mono text-[11px] h-8"
                                    value={testParams}
                                    onChange={e => setTestParams(e.target.value)}
                                />
                            </div>
                            <div className="flex flex-col justify-end">
                                <div className={`h-8 px-3 flex items-center rounded-md border text-sm font-bold ${testResult !== null ? 'bg-emerald-50 text-emerald-700 border-emerald-200' : 'bg-muted/30 text-muted-foreground border-transparent'}`}>
                                    Result: {testResult !== null ? testResult.toLocaleString() : 'Waiting for test...'}
                                </div>
                            </div>
                        </div>
                    </div>

                    <DialogFooter className="mt-6">
                        <Button variant="ghost" onClick={() => setIsDialogOpen(false)}>Cancel</Button>
                        <Button onClick={handleCreate} className="px-8 font-bold">Save Version</Button>
                    </DialogFooter>
                </DialogContent>
            </Dialog>
        </div>
    );
};

export default FormulaMasterPage;
