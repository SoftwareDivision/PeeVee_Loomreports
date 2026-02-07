import * as XLSX from 'xlsx';
import { LoomMaster, ShiftMaster, SortMaster, MasterImportResult } from '@/types/masters';

/**
 * Generic parser for master data
 */
async function parseMasterFile<T>(
    file: File,
    columnMap: Record<string, keyof T>,
    validateRow: (row: T) => string | null
): Promise<MasterImportResult<T>> {
    const errors: { row: number; message: string }[] = [];
    const preview: T[] = [];

    try {
        const arrayBuffer = await file.arrayBuffer();
        const workbook = XLSX.read(arrayBuffer, { type: 'array' });
        const worksheet = workbook.Sheets[workbook.SheetNames[0]];
        const jsonData = XLSX.utils.sheet_to_json<any>(worksheet);

        if (jsonData.length === 0) {
            return {
                success: false,
                filename: file.name,
                rowsImported: 0,
                errors: [{ row: 0, message: 'File is empty' }],
                preview: [],
            };
        }

        jsonData.forEach((row, index) => {
            const parsedRow: any = {};
            let hasData = false;

            // dynamic mapping based on column names - normalized
            Object.keys(columnMap).forEach(excelCol => {
                const targetKey = columnMap[excelCol];
                // Find matching column in row (ignoring case, whitespace, newlines)
                const fileCol = Object.keys(row).find(k =>
                    k.replace(/[\r\n\s]+/g, '').toLowerCase() === excelCol.replace(/[\r\n\s]+/g, '').toLowerCase()
                );

                if (fileCol) {
                    parsedRow[targetKey] = row[fileCol];
                }
            });

            // Auto-fill missing keys with defaults if needed or keep undefined

            // Validation
            const error = validateRow(parsedRow);
            if (error) {
                errors.push({ row: index + 2, message: error }); // +2 for header and 1-based index
            } else {
                preview.push(parsedRow);
            }
        });

        return {
            success: errors.length === 0,
            filename: file.name,
            rowsImported: preview.length,
            errors,
            preview,
        };

    } catch (err) {
        return {
            success: false,
            filename: file.name,
            rowsImported: 0,
            errors: [{ row: 0, message: `Failed to parse file: ${err instanceof Error ? err.message : 'Unknown error'}` }],
            preview: [],
        };
    }
}

export async function parseLoomMaster(file: File): Promise<MasterImportResult<LoomMaster>> {
    const columnMap: Record<string, keyof LoomMaster> = {
        'LoomNo.': 'loomNo',           // Matches "Loom No." -> "loomno."
        'WvgShed': 'wvgShed',          // Matches "Wvg \r\nShed" -> "wvgshed"
        'LoomType': 'loomType',        // Matches "Loom Type" -> "loomtype"
        'LoomWidth(CM)': 'loomWidth',  // Matches "Loom\r\nWidth (CM)" -> "loomwidth(cm)"
        'No.ofShaft': 'noOfFrames',    // Matches "No. of Shaft" -> "no.ofshaft"
        'Ags': 'ags'                   // Matches "Ags" -> "ags"
    };

    return parseMasterFile<LoomMaster>(file, columnMap, (row) => {
        // Transform LoomNo - ensure it is an integer
        if (row.loomNo !== undefined && row.loomNo !== null) {
            const val = String(row.loomNo).trim();
            const num = parseInt(val, 10);
            if (!isNaN(num)) {
                (row as any).loomNo = num;
            } else {
                return `Invalid Loom No: ${val}`;
            }
        } else {
            return 'Loom No is required';
        }

        // Sanitize strings
        (row as any).wvgShed = row.wvgShed ? String(row.wvgShed).trim() : '';
        (row as any).loomType = row.loomType ? String(row.loomType).trim() : '';
        (row as any).loomWidth = row.loomWidth ? String(row.loomWidth).trim() : '';
        (row as any).noOfFrames = row.noOfFrames ? String(row.noOfFrames).trim() : '';
        (row as any).ags = row.ags ? String(row.ags).trim() : 'No';

        return null;
    });
}

export async function parseShiftMaster(file: File): Promise<MasterImportResult<ShiftMaster>> {
    const columnMap: Record<string, keyof ShiftMaster> = {
        'Shift Name': 'shiftName', 'Shift': 'shiftName', 'ShiftName': 'shiftName', 'Code': 'shiftName', 'Shift Code': 'shiftName',
        'Start Time': 'startTime', 'StartTime': 'startTime', 'From': 'startTime', 'Begin Time': 'startTime', 'Start': 'startTime',
        'End Time': 'endTime', 'EndTime': 'endTime', 'To': 'endTime', 'End': 'endTime', 'Shift End Time': 'endTime',
        'Total Hours': 'totalHours', 'TotalHours': 'totalHours', 'Hours': 'totalHours', 'Duration': 'totalHours',
        'Break Duration': 'breakDurationMinutes', 'BreakDuration': 'breakDurationMinutes', 'Break': 'breakDurationMinutes'
    };

    return parseMasterFile<ShiftMaster>(file, columnMap, (row) => {
        if (!row.shiftName) return 'Shift Name is required';

        // Helper to format time
        const formatTime = (val: any): string => {
            if (!val) return '';

            // If it's a number (Excel serial date for time, e.g. 0.333...)
            if (typeof val === 'number') {
                // Excel date/time format handle
                // If val < 1, it's just time. If val > 1, it's date + time.
                // We only want time.
                const fraction = val % 1;
                const totalSeconds = Math.round(fraction * 86400);
                const hours = Math.floor(totalSeconds / 3600);
                const minutes = Math.floor((totalSeconds % 3600) / 60);
                const seconds = totalSeconds % 60;

                const pad = (n: number) => Math.floor(n).toString().padStart(2, '0');
                return `${pad(hours)}:${pad(minutes)}:${pad(seconds)}`;
            }

            // If it's a string, try to normalize
            const str = String(val).trim();
            // If strictly "7:00 AM" or similar, we might need moment or date parsing.
            // But simple HH:mm check:
            if (/^\d{1,2}:\d{2}/.test(str)) {
                // Ensure HH:mm:ss
                const parts = str.split(':');
                if (parts.length === 2) return `${str}:00`;
                return str;
            }
            // Fallback: return as is, backend might reject if invalid format
            return str;
        };

        (row as any).startTime = formatTime(row.startTime);
        (row as any).endTime = formatTime(row.endTime);
        (row as any).shiftName = String(row.shiftName).trim();

        // Parse numerics
        if (row.totalHours) (row as any).totalHours = parseFloat(String(row.totalHours)) || 0;
        if (row.breakDurationMinutes) (row as any).breakDurationMinutes = parseFloat(String(row.breakDurationMinutes)) || 0;

        if (!row.startTime || !row.endTime) return 'Start and End times are required';
        return null;
    });
}

export async function parseSortMaster(file: File): Promise<MasterImportResult<SortMaster>> {
    // Extensive mapping
    const columnMap: Record<string, keyof SortMaster> = {
        // Excel / Standard Names
        'Sort No': 'sortNo',
        'Warp Count 1': 'warpCount1', 'Warp Yarn Type 1': 'warpYarnType1', 'Warp Material 1': 'warpMaterial1', 'Warp Blend Per 1': 'warpBlendPer1',
        'Warp Count 2': 'warpCount2', 'Warp Yarn Type 2': 'warpYarnType2', 'Warp Material 2': 'warpMaterial2', 'Warp Blend Per 2': 'warpBlendPer2',
        'Weft Count 1': 'weftCount1', 'Weft Yarn Type 1': 'weftYarnType1', 'Weft Material 1': 'weftMaterial1', 'Weft Blend Per 1': 'weftBlendPer1',
        'Weft Count 2': 'weftCount2', 'Weft Yarn Type 2': 'weftYarnType2', 'Weft Material 2': 'weftMaterial2', 'Weft Blend Per 2': 'weftBlendPer2',
        'Weft Count 3': 'weftCount3', 'Weft Yarn Type 3': 'weftYarnType3', 'Weft Material 3': 'weftMaterial3', 'Weft Blend Per 3': 'weftBlendPer3',
        'Reed Space': 'reedSpace', 'Reed Count': 'reedCount',
        'Pick': 'picksInch1', 'Picks Inch 1': 'picksInch1', 'Picks Inch 2': 'picksInch2', 'Picks Inch 3': 'picksInch3',
        'Ends Inch 1': 'endsInch1', 'Ends Inch 2': 'endsInch2',
        'No Of Ends Dent': 'noOfEndsDent',
        'Weave': 'weave', 'Direction': 'direction',
        'Unsized Glm': 'unsizedGlm', 'Unsized Gsm': 'unsizedGsm',
        'Hsn Code': 'hsnCode', 'Remarks': 'remarks',

        // CSV / Database Names (lowercase with underscores)
        'sort_no': 'sortNo',
        'warp_count_1': 'warpCount1', 'warp_yarn_type_1': 'warpYarnType1', 'warp_material_1': 'warpMaterial1', 'warp_blend_per_1': 'warpBlendPer1',
        'warp_count_2': 'warpCount2', 'warp_yarn_type_2': 'warpYarnType2', 'warp_material_2': 'warpMaterial2', 'warp_blend_per_2': 'warpBlendPer2',
        'weft_count_1': 'weftCount1', 'weft_yarn_type_1': 'weftYarnType1', 'weft_material_1': 'weftMaterial1', 'weft_blend_per_1': 'weftBlendPer1',
        'weft_count_2': 'weftCount2', 'weft_yarn_type_2': 'weftYarnType2', 'weft_material_2': 'weftMaterial2', 'weft_blend_per_2': 'weftBlendPer2',
        'weft_count_3': 'weftCount3', 'weft_yarn_type_3': 'weftYarnType3', 'weft_material_3': 'weftMaterial3', 'weft_blend_per_3': 'weftBlendPer3',
        'ends_inch_1': 'endsInch1', 'ends_inch_2': 'endsInch2',
        'reedcount': 'reedCount', 'reed_count': 'reedCount',
        'noofends_dent': 'noOfEndsDent', 'no_of_ends_dent': 'noOfEndsDent',
        'picks_inch_1': 'picksInch1', 'picks_inch_2': 'picksInch2', 'picks_inch_3': 'picksInch3',
        'reed_space': 'reedSpace',
        'weave': 'weave', 'direction': 'direction',
        'unsizedglm': 'unsizedGlm', 'unsized_glm': 'unsizedGlm',
        'unsizedgsm': 'unsizedGsm', 'unsized_gsm': 'unsizedGsm',
        'hsncode': 'hsnCode', 'hsn_code': 'hsnCode',
        'remarks': 'remarks'
    };

    // For now, allow flexible mapping if headers match property names exactly or closely
    // But since the user provided specific CSV/Excel files before, I should probably stick to standard naming conventions.
    // I'll start with this basic map and extend it if I see the file.

    return parseMasterFile<SortMaster>(file, columnMap, (row) => {
        if (!row.sortNo) return 'Sort No is required';

        // numeric fields sanitization
        const floatFields: (keyof SortMaster)[] = [
            'endsInch1', 'endsInch2', 'picksInch1', 'picksInch2', 'picksInch3',
            'unsizedGlm', 'unsizedGsm'
        ];

        floatFields.forEach(field => {
            if (row[field] !== undefined && row[field] !== null) {
                const val = parseFloat(String(row[field]));
                if (!isNaN(val)) {
                    (row as any)[field] = val;
                } else {
                    // console.warn(`Invalid number for ${field}: ${row[field]}`);
                    (row as any)[field] = 0; // Default to 0 if invalid? or null? Model allows nullable double?
                    // Model: public double? EndsInch1 { get; set; }
                    // So we could set to null. But let's set to 0 strictly or null.
                    (row as any)[field] = null;
                }
            }
        });

        // Ensure strings are strings
        (row as any).sortNo = String(row.sortNo).trim();
        (row as any).weave = row.weave ? String(row.weave).trim() : '';

        // Sanitize all other potential string fields
        const stringFields: (keyof SortMaster)[] = [
            'warpCount1', 'warpYarnType1', 'warpMaterial1', 'warpBlendPer1',
            'warpCount2', 'warpYarnType2', 'warpMaterial2', 'warpBlendPer2',
            'weftCount1', 'weftYarnType1', 'weftMaterial1', 'weftBlendPer1',
            'weftCount2', 'weftYarnType2', 'weftMaterial2', 'weftBlendPer2',
            'weftCount3', 'weftYarnType3', 'weftMaterial3', 'weftBlendPer3',
            'reedSpace', 'reedCount', 'noOfEndsDent', 'direction', 'hsnCode', 'remarks'
        ];

        stringFields.forEach(field => {
            if ((row as any)[field] === undefined || (row as any)[field] === null || (row as any)[field] === 'NULL') {
                (row as any)[field] = '';
            } else {
                (row as any)[field] = String((row as any)[field]).trim();
            }
        });

        return null;
    });
}
