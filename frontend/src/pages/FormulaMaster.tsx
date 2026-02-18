import React, { useState, useEffect } from 'react';
import { formulaService, FormulaMaster } from '../services/formulaService';

const FormulaMasterPage: React.FC = () => {
    const [formulas, setFormulas] = useState<FormulaMaster[]>([]);
    const [loading, setLoading] = useState(true);
    const [selectedName, setSelectedName] = useState<string | null>(null);
    const [newFormula, setNewFormula] = useState({
        name: '',
        expression: '',
        effectiveFrom: new Date().toISOString().split('T')[0],
        description: ''
    });
    const [testParams, setTestParams] = useState<string>('{"Production": 1000, "AvgPick": 50}');
    const [testResult, setTestResult] = useState<number | null>(null);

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
            await formulaService.create(newFormula);
            alert("Formula version created successfully!");
            setNewFormula({ ...newFormula, expression: '', description: '' }); // Reset some fields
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
                            <input
                                type="text"
                                className="w-full border p-2 rounded"
                                value={newFormula.name}
                                onChange={e => setNewFormula({ ...newFormula, name: e.target.value })}
                                placeholder="e.g. TotalPick"
                                list="formula-names"
                            />
                            <datalist id="formula-names">
                                {distinctNames.map(name => <option key={name} value={name} />)}
                            </datalist>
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
                <div className="bg-white p-4 rounded shadow">
                    <h2 className="text-xl mb-4">Existing Formulas</h2>
                    {loading ? <p>Loading...</p> : (
                        <div className="space-y-4">
                            {distinctNames.map(name => (
                                <div key={name} className="border rounded p-3">
                                    <h3 className="font-bold text-lg text-blue-800 flex justify-between items-center">
                                        {name}
                                        <button
                                            onClick={() => {
                                                setNewFormula({
                                                    ...newFormula,
                                                    name: name,
                                                    // Pre-fill with latest expression for convenience?
                                                    expression: formulas.find(f => f.name === name)?.expression || ''
                                                });
                                            }}
                                            className="text-xs bg-blue-100 text-blue-800 px-2 py-1 rounded"
                                        >
                                            Edit New Version
                                        </button>
                                    </h3>
                                    <div className="mt-2 space-y-2">
                                        {formulas.filter(f => f.name === name).map(version => (
                                            <div key={version.id} className="text-sm bg-gray-50 p-2 rounded flex justify-between items-start">
                                                <div>
                                                    <div className="font-mono font-semibold">{version.expression}</div>
                                                    <div className="text-gray-500 text-xs">
                                                        Effective: {new Date(version.effectiveFrom).toLocaleDateString()}
                                                    </div>
                                                    {version.description && <div className="text-gray-600 italic text-xs">{version.description}</div>}
                                                </div>
                                                <button onClick={() => handleDelete(version.id)} className="text-red-500 text-xs hover:underline">Delete</button>
                                            </div>
                                        ))}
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
