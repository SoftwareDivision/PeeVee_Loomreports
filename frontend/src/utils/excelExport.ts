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

    // Helper to resolve nested keys like "unitWeights.W-1"
    const getNestedValue = (obj: any, path: string) => {
        return path.split('.').reduce((acc, part) => acc && acc[part], obj);
    };

    let rows: Record<string, unknown>[] = [];

    if (groupBy) {
        // Group data and insert group header rows
        const groups = new Map<string, Record<string, unknown>[]>();
        data.forEach(row => {
            const groupKey = String(row[groupBy] ?? 'Other');
            if (!groups.has(groupKey)) groups.set(groupKey, []);
            groups.get(groupKey)!.push(row);
        });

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
                    mapped[col.header] = getNestedValue(row, col.key) ?? '';
                });
                rows.push(mapped);
            });
        });
    } else {
        // Flat mapping — column headers as keys
        rows = data.map(row => {
            const mapped: Record<string, unknown> = {};
            columns.forEach(col => {
                mapped[col.header] = getNestedValue(row, col.key) ?? '';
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
/**
 * Specialized Excel export for GroupWise report to mimic the 2-column print layout.
 */
export function exportGroupWiseReportToExcel(data: any, filename: string): void {
    const wb = XLSX.utils.book_new();
    const ws_data: any[][] = [];

    const formatMinsToTime = (mins: number | string) => {
        const totalMinutes = typeof mins === 'string' ? parseInt(mins) : mins;
        if (isNaN(totalMinutes) || totalMinutes <= 0) return "00:00";
        const h = Math.floor(totalMinutes / 60);
        const m = totalMinutes % 60;
        return `${h.toString().padStart(2, '0')}:${m.toString().padStart(2, '0')}`;
    };

    // Header Rows
    ws_data.push(["Pee Vee Textiles Ltd. JAMB"]);
    ws_data.push(["Weaving Division"]);
    ws_data.push(["Loom Production Report (Group-wise)"]);
    ws_data.push([`Date: ${data.dateLabel}`]);
    ws_data.push([]); // Spacer

    // ISO Number (Top Right equivalent)
    if (data.isoNumber) {
        ws_data[0][8] = `ISO: ${data.isoNumber}`; // Position in column I
    }

    // We'll build the two-column layout by maintaining a current row for the left (Groups) and right (Summaries)
    let leftRow = 6;

    // Helper to write a Group block starting at a specific row/col
    const writeGroup = (group: any, startRow: number, startCol: number) => {
        const r = startRow;
        const c = startCol;
        
        // Ensure rows exist
        for (let i = 0; i < 10; i++) if (!ws_data[r + i]) ws_data[r + i] = [];

        // Title
        ws_data[r][c] = `${group.groupName} (${group.loomRanges})`;
        
        // Table 1 Header
        ws_data[r+1][c] = ""; ws_data[r+1][c+1] = "A"; ws_data[r+1][c+2] = "B"; ws_data[r+1][c+3] = "C";
        // Table 1 Body
        ws_data[r+2][c] = "Total Mtrs"; ws_data[r+2][c+1] = group.shiftA.production; ws_data[r+2][c+2] = group.shiftB.production; ws_data[r+2][c+3] = group.shiftC.production;
        ws_data[r+3][c] = "Efficiency"; ws_data[r+3][c+1] = group.shiftA.efficiency; ws_data[r+3][c+2] = group.shiftB.efficiency; ws_data[r+3][c+3] = group.shiftC.efficiency;
        ws_data[r+4][c] = "Loss Eff"; ws_data[r+4][c+1] = group.shiftA.lossEfficiency; ws_data[r+4][c+2] = group.shiftB.lossEfficiency; ws_data[r+4][c+3] = group.shiftC.lossEfficiency;
        ws_data[r+5][c] = "Total"; ws_data[r+5][c+1] = group.shiftA.totalEfficiency; ws_data[r+5][c+2] = group.shiftB.totalEfficiency; ws_data[r+5][c+3] = group.shiftC.totalEfficiency;

        // Table 2 Header
        ws_data[r+1][c+5] = "Metric"; ws_data[r+1][c+6] = "Today"; ws_data[r+1][c+7] = "Upto Date";
        // Table 2 Body
        ws_data[r+2][c+5] = "Total Mtr"; ws_data[r+2][c+6] = group.totalMeters.today; ws_data[r+2][c+7] = group.totalMeters.upToDate;
        ws_data[r+3][c+5] = "Avg Effi"; ws_data[r+3][c+6] = group.averageEfficiency.today; ws_data[r+3][c+7] = group.averageEfficiency.upToDate;
        ws_data[r+4][c+5] = "Avg EPI"; ws_data[r+4][c+6] = group.avgEPI.today; ws_data[r+4][c+7] = group.avgEPI.upToDate;
        ws_data[r+5][c+5] = "Avg Pick"; ws_data[r+5][c+6] = group.avgPick.today; ws_data[r+5][c+7] = group.avgPick.upToDate;
        ws_data[r+6][c+5] = "Avg RPM"; ws_data[r+6][c+6] = group.avgRPM.today; ws_data[r+6][c+7] = group.avgRPM.upToDate;

        return r + 8; // Next group start
    };

    // Write Groups in 2 columns (Left area: columns A-D and F-H approx)
    for (let i = 0; i < data.groups.length; i++) {
        const group = data.groups[i];
        if (i % 2 === 0) {
            writeGroup(group, leftRow, 0); // Col A
        } else {
            const nextRow = writeGroup(group, leftRow, 9); // Col J
            leftRow = nextRow;
        }
    }

    // Right Column: Summary Tables (Starting at Col S)
    let sRow = 6;
    const sCol = 18; // Column S

    const ensureRow = (r: number) => { if (!ws_data[r]) ws_data[r] = []; };

    // 1. Shift Summary
    ensureRow(sRow); ws_data[sRow][sCol] = "Shift Summary";
    ensureRow(sRow+1); ws_data[sRow+1][sCol] = "Shift"; ws_data[sRow+1][sCol+1] = "Today's Prod"; ws_data[sRow+1][sCol+2] = "Upto Date Prod"; ws_data[sRow+1][sCol+3] = "Today Effi"; ws_data[sRow+1][sCol+4] = "Upto Dt Effi";
    
    let totalTodayProd = 0;
    let totalUptodateProd = 0;
    let totalTodayEff = 0;
    let totalUptodateEff = 0;

    data.shiftSummary.forEach((s: any, idx: number) => {
        ensureRow(sRow+2+idx);
        ws_data[sRow+2+idx][sCol] = s.shift;
        ws_data[sRow+2+idx][sCol+1] = s.production.today;
        ws_data[sRow+2+idx][sCol+2] = s.production.upToDate;
        ws_data[sRow+2+idx][sCol+3] = s.efficiency.today;
        ws_data[sRow+2+idx][sCol+4] = s.efficiency.upToDate;

        totalTodayProd += s.production.today;
        totalUptodateProd += s.production.upToDate;
        totalTodayEff += s.efficiency.today;
        totalUptodateEff += s.efficiency.upToDate;
    });

    // Total Row for Shift Summary
    const shiftTotalRowIdx = sRow + 2 + data.shiftSummary.length;
    ensureRow(shiftTotalRowIdx);
    ws_data[shiftTotalRowIdx][sCol] = "Total";
    ws_data[shiftTotalRowIdx][sCol+1] = totalTodayProd;
    ws_data[shiftTotalRowIdx][sCol+2] = totalUptodateProd;
    ws_data[shiftTotalRowIdx][sCol+3] = totalTodayEff / (data.shiftSummary.length || 1);
    ws_data[shiftTotalRowIdx][sCol+4] = totalUptodateEff / (data.shiftSummary.length || 1);

    sRow = shiftTotalRowIdx + 2;

    // 2. Plant Averages
    ensureRow(sRow); ws_data[sRow][sCol] = "Plant Averages";
    ensureRow(sRow+1); ws_data[sRow+1][sCol+1] = "TODAY"; ws_data[sRow+1][sCol+2] = "UPTO DATE";
    ensureRow(sRow+2); ws_data[sRow+2][sCol] = "Avg Pick"; ws_data[sRow+2][sCol+1] = data.plantAvg.avgPick.today; ws_data[sRow+2][sCol+2] = data.plantAvg.avgPick.upToDate;
    ensureRow(sRow+3); ws_data[sRow+3][sCol] = "Avg EPI"; ws_data[sRow+3][sCol+1] = data.plantAvg.avgEPI.today; ws_data[sRow+3][sCol+2] = data.plantAvg.avgEPI.upToDate;
    ensureRow(sRow+4); ws_data[sRow+4][sCol] = "Avg RPM"; ws_data[sRow+4][sCol+1] = data.plantAvg.avgRPM.today; ws_data[sRow+4][sCol+2] = data.plantAvg.avgRPM.upToDate;
    ensureRow(sRow+5); ws_data[sRow+5][sCol] = "Total Pick"; ws_data[sRow+5][sCol+1] = data.plantAvg.totalPick.today; ws_data[sRow+5][sCol+2] = data.plantAvg.totalPick.upToDate;
    sRow += 7;

    // 3. Major Detentions
    ensureRow(sRow); ws_data[sRow][sCol] = "Major Detentions";
    ensureRow(sRow+1); ws_data[sRow+1][sCol] = "Reason"; ws_data[sRow+1][sCol+1] = "Today"; ws_data[sRow+1][sCol+2] = "Upto Date";
    
    let detIdx = 0;
    let totalDetToday = 0;
    let totalDetUptodate = 0;

    // Contributing Reasons
    data.majorDetentions.filter((m: any) => !m.excludeFromTotal).forEach((m: any) => {
        ensureRow(sRow+2+detIdx);
        ws_data[sRow+2+detIdx][sCol] = m.reason;
        ws_data[sRow+2+detIdx][sCol+1] = formatMinsToTime(m.today);
        ws_data[sRow+2+detIdx][sCol+2] = formatMinsToTime(m.upToDate);
        
        totalDetToday += parseInt(m.today) || 0;
        totalDetUptodate += parseInt(m.upToDate) || 0;
        detIdx++;
    });

    // Total Detention Row
    const detTotalRowIdx = sRow + 2 + detIdx;
    ensureRow(detTotalRowIdx);
    ws_data[detTotalRowIdx][sCol] = "Total";
    ws_data[detTotalRowIdx][sCol+1] = formatMinsToTime(totalDetToday);
    ws_data[detTotalRowIdx][sCol+2] = formatMinsToTime(totalDetUptodate);
    detIdx++;

    // Excluded Reasons (Special Detentions)
    data.majorDetentions.filter((m: any) => m.excludeFromTotal).forEach((m: any) => {
        ensureRow(sRow+2+detIdx);
        ws_data[sRow+2+detIdx][sCol] = m.reason;
        ws_data[sRow+2+detIdx][sCol+1] = m.today;
        ws_data[sRow+2+detIdx][sCol+2] = m.upToDate;
        detIdx++;
    });

    sRow += 2 + detIdx + 2;

    // 4. Units
    ensureRow(sRow); ws_data[sRow][sCol] = "UNITS"; ws_data[sRow][sCol+1] = "WVG PLANT";
    ensureRow(sRow+1); ws_data[sRow+1][sCol] = "TDSY"; ws_data[sRow+1][sCol+1] = data.plantUnitToday;
    ensureRow(sRow+2); ws_data[sRow+2][sCol] = "UPDT"; ws_data[sRow+2][sCol+1] = data.plantUnitUpToDate;
    sRow += 4;

    // Remarks at bottom of left column (after groups)
    if (data.remarks) {
        ensureRow(leftRow + 2);
        ws_data[leftRow+2][0] = `REMARKS: ${data.remarks}`;
    }

    const ws = XLSX.utils.aoa_to_sheet(ws_data);
    XLSX.utils.book_append_sheet(wb, ws, "Group-wise Report");
    XLSX.writeFile(wb, `${filename}.xlsx`);
}
