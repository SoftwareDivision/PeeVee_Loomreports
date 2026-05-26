import type { ExcelImportResult, ProductionLog, Shift } from '@/types';

/**
 * Parse CSV filename to extract date and shift
 * Expected format: DD.MM.YY X.csv (e.g., 01.12.25 A.csv)
 */
export function parseCSVFilename(filename: string): { date: string; shift: Shift } | null {
    // Pattern: DD.MM.YY X.csv where X is A, B, or C
    const pattern = /^(\d{2})\.(\d{2})\.(\d{2})\s+([ABC])\.csv$/i;
    const match = filename.match(pattern);

    if (!match) {
        return null;
    }

    const day = match[1];
    const month = match[2];
    const year = `20${match[3]}`; // Assuming 20xx

    return {
        date: `${year}-${month}-${day}`,
        shift: match[4].toUpperCase() as Shift,
    };
}

/**
 * Parse CSV text content
 */
function parseCSVContent(csvText: string): string[][] {
    const lines = csvText.split(/\r?\n/);
    const rows: string[][] = [];

    for (const line of lines) {
        if (!line.trim()) continue;

        // Simple CSV parsing (handles basic cases)
        const values = line.split(',').map(v => v.trim());
        rows.push(values);
    }

    return rows;
}

/**
 * Validate CSV columns match TMS export template
 */
const REQUIRED_CSV_COLUMNS = ['loom', 'style', 'beam', 'rpm', 'effi', 'run', 'stop', 'prodpick', 'production'];

export function validateCSVColumns(headers: string[]): { valid: boolean; missing: string[] } {
    const normalizedHeaders = headers.map(h => h.toLowerCase().trim());
    const missing: string[] = [];

    REQUIRED_CSV_COLUMNS.forEach(col => {
        if (!normalizedHeaders.includes(col.toLowerCase())) {
            missing.push(col);
        }
    });

    return {
        valid: missing.length === 0,
        missing,
    };
}

/**
 * Parse CSV file and extract production data
 */
export async function parseCSVFile(file: File, expectedColumns?: string[]): Promise<ExcelImportResult> {
    const errors: { row: number; message: string }[] = [];
    const preview: ProductionLog[] = [];

    // Parse filename
    const fileInfo = parseCSVFilename(file.name);
    if (!fileInfo) {
        return {
            success: false,
            filename: file.name,
            parsedDate: '',
            parsedShift: 'A',
            rowsImported: 0,
            errors: [{ row: 0, message: 'Invalid filename format. Expected: DD.MM.YY X.csv (e.g., 01.12.25 A.csv)' }],
            preview: [],
        };
    }

    try {
        // Read file as text
        const text = await file.text();
        const rows = parseCSVContent(text);

        if (rows.length < 2) {
            return {
                success: false,
                filename: file.name,
                parsedDate: fileInfo.date,
                parsedShift: fileInfo.shift,
                rowsImported: 0,
                errors: [{ row: 0, message: 'File is empty or has no data rows' }],
                preview: [],
            };
        }

        // Validate headers
        const headers = rows[0];
        let columnValidation: { valid: boolean; missing: string[] };

        if (expectedColumns && expectedColumns.length > 0) {
            const normalizedHeaders = headers.map(h => h.toLowerCase().trim());
            const missing = expectedColumns.filter(col => !normalizedHeaders.includes(col.toLowerCase()));
            columnValidation = { valid: missing.length === 0, missing };
        } else {
            columnValidation = validateCSVColumns(headers);
        }

        if (!columnValidation.valid) {
            return {
                success: false,
                filename: file.name,
                parsedDate: fileInfo.date,
                parsedShift: fileInfo.shift,
                rowsImported: 0,
                errors: [{
                    row: 0,
                    message: `Missing required columns: ${columnValidation.missing.join(', ')}`
                }],
                preview: [],
            };
        }

        // Map column indices
        const colIndex: Record<string, number> = {};
        headers.forEach((h, i) => {
            const key = h.toLowerCase().trim();
            colIndex[key] = i;
        });

        // Parse data rows
        for (let i = 1; i < rows.length; i++) {
            const row = rows[i];

            if (!row || row.length === 0) continue;

            try {
                const loomNo = Number(row[colIndex['loom']]);
                const sortNo = String(row[colIndex['style']] || '');
                const beam = String(row[colIndex['beam']] || '');
                const rpm = Number(row[colIndex['rpm']]);
                const efficiency = Number(row[colIndex['effi']]);
                const runTime = Number(row[colIndex['run']]);
                const stopTime = Number(row[colIndex['stop']]);
                const prodPick = Number(row[colIndex['prodpick']]);
                const production = Number(row[colIndex['production']]);
                
                const warpIdx = colIndex['warp_cmpx'] !== undefined ? colIndex['warp_cmpx'] : colIndex['warp_cmpf'];
                const weftIdx = colIndex['weft_cmpx'] !== undefined ? colIndex['weft_cmpx'] : colIndex['weft_cmpf'];
                const totalIdx = colIndex['total_cmpx'] !== undefined ? colIndex['total_cmpx'] : colIndex['total_cmpf'];

                const warpCmpx = warpIdx !== undefined && row[warpIdx] !== undefined && row[warpIdx] !== null && row[warpIdx] !== '' ? Number(row[warpIdx]) : undefined;
                const weftCmpx = weftIdx !== undefined && row[weftIdx] !== undefined && row[weftIdx] !== null && row[weftIdx] !== '' ? Number(row[weftIdx]) : undefined;
                const totalCmpx = totalIdx !== undefined && row[totalIdx] !== undefined && row[totalIdx] !== null && row[totalIdx] !== '' ? Number(row[totalIdx]) : undefined;

                // Validation
                if (isNaN(loomNo) || loomNo <= 0) {
                    errors.push({ row: i + 1, message: 'Invalid Loom No' });
                    continue;
                }

                if (isNaN(production) || production < 0) {
                    errors.push({ row: i + 1, message: 'Invalid Production value' });
                    continue;
                }

                if (isNaN(efficiency) || efficiency < 0 || efficiency > 100) {
                    errors.push({ row: i + 1, message: 'Efficiency must be between 0 and 100' });
                    continue;
                }

                const normalizedEfficiency = efficiency > 1 ? efficiency / 100 : efficiency;
                const totalTime = (runTime + stopTime) / 60; // Convert minutes to hours

                preview.push({
                    id: `import-${fileInfo.date}-${loomNo}-${fileInfo.shift}`,
                    date: fileInfo.date,
                    shift: fileInfo.shift,
                    loomId: `loom-${loomNo}`,
                    loomNo,
                    sortId: `sort-${sortNo}`,
                    sortNo,
                    meter: production,
                    efficiency: normalizedEfficiency,
                    pick: prodPick,
                    rpmCalculated: rpm,
                    timeRunningHours: totalTime,
                    beamNo: beam,
                    runMinutes: runTime,
                    stopMinutes: stopTime,
                    warpCmpx,
                    weftCmpx,
                    totalCmpx
                });
            } catch (err) {
                errors.push({ row: i + 1, message: 'Failed to parse row data' });
            }
        }

        return {
            success: errors.length === 0,
            filename: file.name,
            parsedDate: fileInfo.date,
            parsedShift: fileInfo.shift,
            rowsImported: preview.length,
            errors,
            preview,
        };
    } catch (err) {
        return {
            success: false,
            filename: file.name,
            parsedDate: fileInfo?.date || '',
            parsedShift: fileInfo?.shift || 'A',
            rowsImported: 0,
            errors: [{ row: 0, message: `Failed to parse file: ${err instanceof Error ? err.message : 'Unknown error'}` }],
            preview: [],
        };
    }
}
