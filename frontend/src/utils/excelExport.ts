import * as XLSX from 'xlsx';

interface ExportColumn {
    key: string;
    header: string;
}

interface ExportOptions {
    data: Record<string, unknown>[];
    columns: ExportColumn[];
    filename: string;
    sheetName?: string;
    groupBy?: string;
}

/**
 * Export filtered report data to a proper Excel (.xlsx) file.
 * Uses SheetJS to produce true Excel format (not CSV).
 * 
 * @param options - Export configuration
 * @param options.data - The filtered data array to export
 * @param options.columns - Column definitions with key/header mapping
 * @param options.filename - Filename without extension
 * @param options.sheetName - Optional worksheet name (defaults to 'Report')
 * @param options.groupBy - Optional field to group rows by (inserts group headers)
 */
export function exportToExcel({ data, columns, filename, sheetName = 'Report', groupBy }: ExportOptions): void {
    if (!data.length) return;

    let rows: Record<string, unknown>[];

    if (groupBy) {
        // Group data and insert group header rows
        const groups = new Map<string, Record<string, unknown>[]>();
        data.forEach(row => {
            const groupKey = String(row[groupBy] ?? 'Other');
            if (!groups.has(groupKey)) groups.set(groupKey, []);
            groups.get(groupKey)!.push(row);
        });

        rows = [];
        groups.forEach((groupRows, groupName) => {
            // Insert a group header row (first column has group name, rest empty)
            const headerRow: Record<string, unknown> = {};
            columns.forEach((col, i) => {
                headerRow[col.header] = i === 0 ? `── ${groupName} (${groupRows.length} records) ──` : '';
            });
            rows.push(headerRow);

            // Insert data rows
            groupRows.forEach(row => {
                const mapped: Record<string, unknown> = {};
                columns.forEach(col => {
                    mapped[col.header] = row[col.key] ?? '';
                });
                rows.push(mapped);
            });
        });
    } else {
        // Flat mapping — column headers as keys
        rows = data.map(row => {
            const mapped: Record<string, unknown> = {};
            columns.forEach(col => {
                mapped[col.header] = row[col.key] ?? '';
            });
            return mapped;
        });
    }

    const ws = XLSX.utils.json_to_sheet(rows);

    // Auto-size column widths based on header length and content
    const colWidths = columns.map(col => {
        let maxLen = col.header.length;
        data.forEach(row => {
            const val = String(row[col.key] ?? '');
            if (val.length > maxLen) maxLen = val.length;
        });
        return { wch: Math.min(maxLen + 2, 50) };
    });
    ws['!cols'] = colWidths;

    const wb = XLSX.utils.book_new();
    XLSX.utils.book_append_sheet(wb, ws, sheetName);
    XLSX.writeFile(wb, `${filename}.xlsx`);
}

/**
 * Legacy CSV export fallback (kept for backward compatibility).
 */
export function exportToCSV(
    data: Record<string, unknown>[],
    columns: ExportColumn[],
    filename: string
): void {
    if (!data.length) return;

    const header = columns.map(c => c.header).join(',') + '\n';
    const csvRows = data.map(row =>
        columns.map(col => {
            const val = String(row[col.key] ?? '');
            // Escape values containing commas or quotes
            return val.includes(',') || val.includes('"') ? `"${val.replace(/"/g, '""')}"` : val;
        }).join(',')
    ).join('\n');

    const blob = new Blob([header + csvRows], { type: 'text/csv;charset=utf-8;' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `${filename}.csv`;
    a.click();
    URL.revokeObjectURL(url);
}
