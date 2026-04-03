import { api } from '@/lib/api';

export interface FormulaMaster {
    id: number;
    name: string;
    expression: string;
    effectiveFrom: string;
    createdAt: string;
    description?: string;
    scope?: string;
}

export const formulaService = {
    getAll: async () => {
        const response = await api.get('/api/Formulas');
        if (!response.ok) throw new Error('Failed to fetch formulas');
        return await response.json() as FormulaMaster[];
    },

    getHistory: async (name: string) => {
        const response = await api.get(`/api/Formulas/${name}`);
        if (!response.ok) throw new Error('Failed to fetch formula history');
        return await response.json() as FormulaMaster[];
    },

    create: async (formula: Omit<FormulaMaster, 'id' | 'createdAt'>) => {
        const response = await api.post('/api/Formulas', formula);
        if (!response.ok) throw new Error('Failed to create formula');
        return await response.json() as FormulaMaster;
    },

    test: async (expression: string, parameters: Record<string, number>) => {
        const response = await api.post('/api/Formulas/test', { expression, parameters });
        if (!response.ok) throw new Error('Failed to test formula');
        return await response.json() as { result: number };
    },

    delete: async (id: number) => {
        const response = await api.delete(`/api/Formulas/${id}`);
        if (!response.ok) throw new Error('Failed to delete formula');
    },

    bulkUpdate: async (formulas: FormulaMaster[]) => {
        const response = await api.put('/api/Formulas/bulk', formulas);
        if (!response.ok) throw new Error('Failed to bulk update formulas');
        return await response.json();
    },

    refresh: async () => {
        const response = await api.post('/api/Formulas/refresh');
        if (!response.ok) throw new Error('Failed to refresh formulas');
        return await response.json();
    }
};
