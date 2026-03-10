import React, { useState, useEffect } from 'react';
import { formulaService, FormulaMaster } from '../services/formulaService';
import { format } from 'date-fns';

const FormulaMasterPage: React.FC = () => {
    const [formulas, setFormulas] = useState<FormulaMaster[]>([]);
    const [loading, setLoading] = useState(true);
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
    const [isEditingAll, setIsEditingAll] = useState(false);
    const [editedFormulas, setEditedFormulas] = useState<Record<number, FormulaMaster>>({});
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
        } finally {
            setLoading(false);
        }
    };

    const handleCreate = async (e: React.FormEvent) => {
        e.preventDefault();
        if (!newFormula.name || !newFormula.expression || !newFormula.effectiveFrom) {
            alert("Please fill all required fields");
            return;
        }

        try {
            // Send null if scope is empty string (Global)
            const payload = {
                ...newFormula,
                scope: newFormula.scope === "" ? undefined : newFormula.scope
            };
            await formulaService.create(payload);
            alert("Formula version created successfully!");
            setNewFormula({ ...newFormula, expression: '', description: '' }); // Keep Name/Scope for easy entry of variants?
            fetchFormulas();
        } catch (error) {
            console.error("Error creating formula:", error);
            alert("Failed to create formula");
        }
    };

    const handleTest = async () => {
        try {
            const params = JSON.parse(testParams);
            const result = await formulaService.test(newFormula.expression, params);
            setTestResult(result.result);
        } catch (error) {
            console.error("Test error:", error);
            alert("Test failed. Check JSON format and expression syntax.");
        }
    };

    const handleDelete = async (id: number) => {
        if (!confirm("Are you sure you want to delete this version?")) return;
        try {
            await formulaService.delete(id);
            fetchFormulas();
        } catch (error) {
            console.error("Error deleting formula:", error);
            alert("Failed to delete formula");
        }
    };

    const handleEditAll = () => {
        setIsEditingAll(true);
        const editingObj: Record<number, FormulaMaster> = {};
        formulas.forEach(f => {
            editingObj[f.id] = { ...f, effectiveFrom: f.effectiveFrom.split('T')[0] };
        });
        setEditedFormulas(editingObj);
    };

    const handleSaveAll = async () => {
        try {
            const updatedList = Object.values(editedFormulas).map(f => ({
                ...f,
                scope: f.scope === "" ? undefined : f.scope
            }));
            await formulaService.bulkUpdate(updatedList as FormulaMaster[]);
            alert("All formulas updated successfully!");
            setIsEditingAll(false);
            fetchFormulas();
        } catch (error) {
            console.error("Bulk update error:", error);
            alert("Failed to save changes");
        }
    };

    const cancelEditAll = () => {
        setIsEditingAll(false);
        setEditedFormulas({});
    };

    const handleRefresh = async () => {
        try {
            setRefreshing(true);
            await formulaService.refresh();
            alert("Formula cache cleared! Reports will now use the latest formulas.");
        } catch (error) {
            console.error("Refresh error:", error);
            alert("Failed to refresh formulas");
        } finally {
            setRefreshing(false);
        }
    };

    const handleFormulaChange = (id: number, field: keyof FormulaMaster, value: string) => {
        setEditedFormulas(prev => ({
            ...prev,
            [id]: { ...prev[id], [field]: value }
        }));
    };

    // Group by Name for easy viewing
    const distinctNames = Array.from(new Set(formulas.map(f => f.name)));

    return (
        <div className="p-6">
            <h1 className="text-2xl font-bold mb-4">Formula Master</h1>

            <div className="grid grid-cols-1 md:grid-cols-2 gap-6">
                {/* Create New Version Form */}
                <div className="bg-white p-4 rounded shadow">
                    <h2 className="text-xl mb-4">Create / Update Formula</h2>
                    <form onSubmit={handleCreate} className="space-y-4">
                        <div>
                            <label className="block text-sm font-medium">Formula Name</label>
                            <div className="flex gap-2">
                                <select
                                    className="w-full border p-2 rounded flex-1"
                                    value={isCustomName ? 'custom' : newFormula.name}
                                    onChange={e => {
                                        const val = e.target.value;
                                        if (val === 'custom') {
                                            setIsCustomName(true);
                                            setNewFormula({ ...newFormula, name: '' });
                                        } else if (val === '') {
                                            setIsCustomName(false);
                                            setNewFormula({ ...newFormula, name: '' });
                                        } else {
                                            setIsCustomName(false);
                                            const latest = formulas.find(f => f.name === val);
                                            setNewFormula({
                                                ...newFormula,
                                                name: val,
                                                expression: latest?.expression || '',
                                                scope: latest?.scope || '',
                                                description: latest?.description || ''
                                            });
                                        }
                                    }}
                                >
                                    <option value="">-- Select Formula --</option>
                                    {distinctNames.map(name => <option key={name} value={name}>{name}</option>)}
                                    <option value="custom">-- Create New Formula Name --</option>
                                </select>
                                {(isCustomName || distinctNames.length === 0) && (
                                    <input
                                        type="text"
                                        className="w-full border p-2 rounded flex-1"
                                        value={newFormula.name}
                                        onChange={e => setNewFormula({ ...newFormula, name: e.target.value })}
                                        placeholder="e.g. TotalPick"
                                    />
                                )}
                            </div>
                        </div>

                        <div>
                            <label className="block text-sm font-medium">Scope (Optional)</label>
                            <div className="flex gap-2">
                                <select
                                    className="w-full border p-2 rounded"
                                    value={newFormula.scope}
                                    onChange={e => setNewFormula({ ...newFormula, scope: e.target.value })}
                                >
                                    <option value="">Global (Default)</option>
                                    {availableScopes.filter(s => s !== "").map(s => <option key={s} value={s}>{s}</option>)}
                                    <option value="custom">Custom...</option>
                                </select>
                                {newFormula.scope === "custom" && (
                                    <input
                                        type="text"
                                        className="w-full border p-2 rounded"
                                        placeholder="Enter scope name"
                                        onChange={e => setNewFormula({ ...newFormula, scope: e.target.value })}
                                    />
                                )}
                            </div>
                            <p className="text-xs text-gray-500">Global formulas apply to all reports unless a specific scope is defined.</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium">Expression</label>
                            <textarea
                                className="w-full border p-2 rounded h-24 font-mono"
                                value={newFormula.expression}
                                onChange={e => setNewFormula({ ...newFormula, expression: e.target.value })}
                                placeholder="e.g. 39.37 * Production * AvgPick"
                            />
                            <p className="text-xs text-gray-500 mt-1">Supported: +, -, *, /, (, ) and numbers/parameters.</p>
                        </div>

                        <div>
                            <label className="block text-sm font-medium">Effective From Date</label>
                            <input
                                type="date"
                                className="w-full border p-2 rounded"
                                value={newFormula.effectiveFrom}
                                onChange={e => setNewFormula({ ...newFormula, effectiveFrom: e.target.value })}
                            />
                        </div>

                        <div>
                            <label className="block text-sm font-medium">Description</label>
                            <input
                                type="text"
                                className="w-full border p-2 rounded"
                                value={newFormula.description}
                                onChange={e => setNewFormula({ ...newFormula, description: e.target.value })}
                            />
                        </div>

                        <div className="flex gap-2">
                            <button type="submit" className="bg-blue-600 text-white px-4 py-2 rounded hover:bg-blue-700">
                                Save Version
                            </button>
                        </div>
                    </form>

                    {/* Test Section */}
                    <div className="mt-8 border-t pt-4">
                        <h3 className="font-semibold mb-2">Test Formula</h3>
                        <div className="mb-2">
                            <label className="text-sm">Test Parameters (JSON)</label>
                            <textarea
                                className="w-full border p-2 rounded font-mono text-sm"
                                value={testParams}
                                onChange={e => setTestParams(e.target.value)}
                            />
                        </div>
                        <button type="button" onClick={handleTest} className="bg-gray-600 text-white px-3 py-1 rounded text-sm hover:bg-gray-700">
                            Test Expression
                        </button>
                        {testResult !== null && (
                            <div className="mt-2 p-2 bg-green-50 text-green-800 rounded">
                                Result: <strong>{testResult}</strong>
                            </div>
                        )}
                    </div>
                </div>

                {/* List View */}
                <div className="bg-white p-4 rounded shadow flex flex-col h-full">
                    <div className="flex justify-between items-center mb-4">
                        <h2 className="text-xl">Existing Formulas</h2>
                        <div className="flex gap-2">
                            {isEditingAll ? (
                                <>
                                    <button onClick={cancelEditAll} className="bg-gray-500 text-white px-3 py-1 rounded text-sm hover:bg-gray-600">Cancel</button>
                                    <button onClick={handleSaveAll} className="bg-green-600 text-white px-3 py-1 rounded text-sm hover:bg-green-700">Save All</button>
                                </>
                            ) : (
                                <>
                                    <button 
                                        onClick={handleRefresh} 
                                        disabled={refreshing}
                                        className="bg-amber-600 text-white px-3 py-1 rounded text-sm hover:bg-amber-700 disabled:opacity-50 flex items-center gap-1"
                                        title="Clear formula cache if calculations are using old data"
                                    >
                                        {refreshing ? 'Refreshing...' : 'Refresh Cache'}
                                    </button>
                                    <button onClick={handleEditAll} className="bg-blue-600 text-white px-3 py-1 rounded text-sm hover:bg-blue-700">Edit All</button>
                                </>
                            )}
                        </div>
                    </div>
                    {loading ? <p>Loading...</p> : (
                        <div className="space-y-4">
                            {distinctNames.map(name => (
                                <div key={name} className="border rounded p-3">
                                    <h3 className="font-bold text-lg text-blue-800 flex justify-between items-center">
                                        {name}
                                        {!isEditingAll && (
                                            <button
                                                onClick={() => {
                                                    setNewFormula({
                                                        ...newFormula,
                                                        name: name,
                                                        scope: '',
                                                        expression: formulas.find(f => f.name === name)?.expression || ''
                                                    });
                                                    setIsCustomName(false);
                                                }}
                                                className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded"
                                            >
                                                Edit New Version
                                            </button>
                                        )}
                                    </h3>
                                    <div className="mt-2 space-y-2">
                                        {formulas.filter(f => f.name === name).map(version => {
                                            const isEditing = isEditingAll && editedFormulas[version.id];
                                            const editData = editedFormulas[version.id];
                                            return (
                                                <div key={version.id} className="text-sm bg-gray-50 p-2 rounded flex justify-between items-start">
                                                    <div className="flex-1 space-y-2 w-full">
                                                        {isEditing ? (
                                                            <div className="flex flex-col gap-2 pr-4">
                                                                <div className="flex items-center gap-2">
                                                                    <select
                                                                        className="border p-1 rounded"
                                                                        value={editData.scope || ''}
                                                                        onChange={e => handleFormulaChange(version.id, 'scope', e.target.value)}
                                                                    >
                                                                        <option value="">Global</option>
                                                                        {availableScopes.filter(s => s !== "").map(s => <option key={s} value={s}>{s}</option>)}
                                                                        {editData.scope && !availableScopes.includes(editData.scope) && (
                                                                            <option value={editData.scope}>Custom: {editData.scope}</option>
                                                                        )}
                                                                    </select>
                                                                    <input
                                                                        type="text"
                                                                        className="w-full border p-1 rounded font-mono"
                                                                        value={editData.expression}
                                                                        onChange={e => handleFormulaChange(version.id, 'expression', e.target.value)}
                                                                    />
                                                                </div>
                                                                <div className="flex items-center gap-2">
                                                                    <span className="text-gray-500 text-xs text-nowrap">Effective:</span>
                                                                    <input
                                                                        type="date"
                                                                        className="border p-1 rounded text-xs"
                                                                        value={editData.effectiveFrom}
                                                                        onChange={e => handleFormulaChange(version.id, 'effectiveFrom', e.target.value)}
                                                                    />
                                                                    <input
                                                                        type="text"
                                                                        className="w-full border p-1 rounded text-xs"
                                                                        placeholder="Description"
                                                                        value={editData.description || ''}
                                                                        onChange={e => handleFormulaChange(version.id, 'description', e.target.value)}
                                                                    />
                                                                </div>
                                                            </div>
                                                        ) : (
                                                            <>
                                                                <div className="flex items-center gap-2">
                                                                    <span className={`px-1.5 py-0.5 rounded text-xs text-white ${version.scope ? 'bg-purple-600' : 'bg-gray-500'}`}>
                                                                        {version.scope || 'Global'}
                                                                    </span>
                                                                    <span className="font-mono font-semibold">{version.expression}</span>
                                                                </div>
                                                                <div className="text-gray-500 text-xs mt-1">
                                                                    Effective: {format(new Date(version.effectiveFrom.includes('T') ? version.effectiveFrom : `${version.effectiveFrom}T00:00:00`), 'dd-MMM-yyyy')}
                                                                </div>
                                                                {version.description && <div className="text-gray-600 italic text-xs">{version.description}</div>}
                                                            </>
                                                        )}
                                                    </div>
                                                    {!isEditingAll && (
                                                        <button onClick={() => handleDelete(version.id)} className="text-red-500 text-xs hover:underline ml-2 pt-1.5">Delete</button>
                                                    )}
                                                </div>
                                            )
                                        })}
                                    </div>
                                </div>
                            ))}
                            {distinctNames.length === 0 && <p className="text-gray-500">No formulas found.</p>}
                        </div>
                    )}
                </div>
            </div>
        </div>
    );
};

export default FormulaMasterPage;
