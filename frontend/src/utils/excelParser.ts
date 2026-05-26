import * as XLSX from 'xlsx';
import type { ExcelImportResult, ProductionLog, Shift } from '@/types';
import { calculateRPM } from './rpmCalculator';

/**
 * Parse filename to extract date and shift
 * Expected format: yyyy-MM-dd_Shift.xlsx (e.g., 2024-01-15_A.xlsx)
 */
export function parseFilename(filename: string): { date: string; shift: Shift } | null {
  // Pattern: YYYY-MM-DD_X.xlsx where X is A, B, or C
  const pattern = /^(\d{4}-\d{2}-\d{2})_([ABC])\.xlsx$/i;
  const match = filename.match(pattern);

  if (!match) {
    // Also try DD.MM.YY X format (e.g. 14.01.26 A)
    // Actually the Shift Report file contains date inside, so filename might not matter.
    return null;
  }

  return {
    date: match[1],
    shift: match[2].toUpperCase() as Shift,
  };
}

/**
 * Validate Excel columns match TMS export template
 */
const REQUIRED_COLUMNS = ['Loom No', 'Sort No', 'Meter', 'Efficiency', 'Pick', 'Time'];

export function validateColumns(headers: string[]): { valid: boolean; missing: string[] } {
  const normalizedHeaders = headers.map(h => h.toLowerCase().trim());
  const missing: string[] = [];

  REQUIRED_COLUMNS.forEach(col => {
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
 * Parse standard Shift Report Excel file (where data starts row 7)
 */
async function parseShiftReportExcel(worksheet: XLSX.WorkSheet, filename: string): Promise<ExcelImportResult> {
  const data = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1 });
  const preview: ProductionLog[] = [];
  const errors: { row: number; message: string }[] = [];
  const loomSet = new Set<number>();

  // Headers should be at row index 6 (0-based)
  const HEADER_ROW_IDX = 6;
  if (data.length <= HEADER_ROW_IDX) {
    return {
      success: false,
      filename,
      parsedDate: '',
      parsedShift: 'A',
      rowsImported: 0,
      errors: [{ row: 0, message: 'Invalid Shift Report format: Header row not found at index 6' }],
      preview: []
    };
  }

  // Find optional CMPX headers dynamically
  const headers = (data[HEADER_ROW_IDX] as unknown[] || []).map(h => String(h || '').toLowerCase().trim());
  const warpCmpxIdx = headers.findIndex(h => h.includes('warp_cmpx') || h.includes('warp cmpx') || h.includes('warp_cmpf') || h.includes('warp cmpf'));
  const weftCmpxIdx = headers.findIndex(h => h.includes('weft_cmpx') || h.includes('weft cmpx') || h.includes('weft_cmpf') || h.includes('weft cmpf'));
  const totalCmpxIdx = headers.findIndex(h => h.includes('total_cmpx') || h.includes('total cmpx') || h.includes('total_cmpf') || h.includes('total cmpf'));

  // Iterate data rows starting from row 7
  for (let i = HEADER_ROW_IDX + 1; i < data.length; i++) {
    const row = data[i];
    if (!row || !Array.isArray(row) || row.length < 10) continue;

    try {
      // Col 1: Shiftname (Date + Shift) e.g., "2026/01/14.A"
      const shiftNameRaw = String(row[1] || '').trim();
      if (!shiftNameRaw) continue; // Skip empty rows

      const [datePart, shiftPart] = shiftNameRaw.split('.');
      if (!datePart || !shiftPart) {
        // errors.push({ row: i + 1, message: 'Invalid Date/Shift format' });
        continue; // Likely a total row or malformed
      }

      const date = datePart.replace(/\//g, '-');
      const shift = shiftPart.toUpperCase() as Shift;

      const loomNo = Number(row[2]);
      const sortNo = String(row[3] || '').trim();
      const beamNo = String(row[4] || '').trim();
      const rpm = Number(row[5]);
      const efficiency = Number(row[6]);
      const runMinutes = Number(row[7]);
      const stopMinutes = Number(row[8]);
      const productionPickThousand = Number(row[9]);
      const productionMeters = Number(row[10]);

      // Dynamic CMPX columns if present
      const warpCmpx = warpCmpxIdx !== -1 && row[warpCmpxIdx] !== undefined && row[warpCmpxIdx] !== null && row[warpCmpxIdx] !== '' ? Number(row[warpCmpxIdx]) : undefined;
      const weftCmpx = weftCmpxIdx !== -1 && row[weftCmpxIdx] !== undefined && row[weftCmpxIdx] !== null && row[weftCmpxIdx] !== '' ? Number(row[weftCmpxIdx]) : undefined;
      const totalCmpx = totalCmpxIdx !== -1 && row[totalCmpxIdx] !== undefined && row[totalCmpxIdx] !== null && row[totalCmpxIdx] !== '' ? Number(row[totalCmpxIdx]) : undefined;

      // Validation
      if (isNaN(loomNo) || loomNo <= 0) {
        errors.push({ row: i + 1, message: `Invalid Loom No: ${row[2]}` });
        continue;
      }

      if (loomSet.has(loomNo)) {
        errors.push({ row: i + 1, message: `Duplicate Loom No: ${loomNo}` });
        continue;
      }
      loomSet.add(loomNo);

      if (isNaN(productionMeters) || productionMeters < 0) {
        errors.push({ row: i + 1, message: 'Invalid Production Meter value' });
        continue;
      }

      const normalizedEfficiency = efficiency > 1 ? efficiency / 100 : efficiency;
      if (normalizedEfficiency < 0 || normalizedEfficiency > 1) {
        errors.push({ row: i + 1, message: `Invalid Efficiency: ${efficiency}` });
        continue;
      }

      preview.push({
        id: `import-${date}-${loomNo}-${shift}`,
        date,
        shift,
        loomId: `loom-${loomNo}`,
        loomNo,
        sortId: `sort-${sortNo}`,
        sortNo,
        meter: productionMeters,
        efficiency: normalizedEfficiency,
        pick: productionPickThousand * 1000,
        rpmCalculated: rpm,
        timeRunningHours: runMinutes / 60,
        beamNo,
        runMinutes,
        stopMinutes,
        warpCmpx,
        weftCmpx,
        totalCmpx
      });
    } catch (err) {
      errors.push({ row: i + 1, message: 'Unexpected error parsing row' });
    }
  }

  // Determine primary date/shift from first record for summary
  const firstRecord = preview[0];

  return {
    success: errors.length === 0 && preview.length > 0,
    filename,
    parsedDate: firstRecord?.date || '',
    parsedShift: firstRecord?.shift || 'A',
    rowsImported: preview.length,
    errors,
    preview
  };
}

/**
 * Parse Excel file and extract production data
 */
export async function parseExcelFile(file: File): Promise<ExcelImportResult> {
  const errors: { row: number; message: string }[] = [];
  const preview: ProductionLog[] = [];
  const loomSet = new Set<number>();

  // Parse filename
  // Parse filename logic remains for standard files
  const fileInfo = parseFilename(file.name);

  // We don't return error immediately if filename doesn't match, 
  // because we might support the Shift Report format which has varying filenames.
  // We'll check the content first.

  try {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });

    // Check for "Data" sheet (Shift Report format)
    const dataSheetName = "Data";
    if (workbook.SheetNames.includes(dataSheetName)) {
      const worksheet = workbook.Sheets[dataSheetName];
      // Quick check if it looks like Shift Report header at row 6
      // We can delegate to parseShiftReportExcel
      return await parseShiftReportExcel(worksheet, file.name);
    }

    // Fallback to standard parsing (Sheet 0)
    // If filename didn't match standard pattern, and it's not a Shift Report, then fail.
    if (!fileInfo) {
      return {
        success: false,
        filename: file.name,
        parsedDate: '',
        parsedShift: 'A',
        rowsImported: 0,
        errors: [{ row: 0, message: 'Invalid filename format (expected yyyy-MM-dd_Shift.xlsx) and not a valid Shift Report file.' }],
        preview: [],
      };
    }

    // Get first sheet
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    // Convert to JSON - using header: 1 returns array of arrays
    const data = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1 });

    if (data.length < 2) {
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

    // Validate headers - first row is array of header strings
    const headers = (data[0] as unknown[]).map(h => String(h || ''));
    const columnValidation = validateColumns(headers);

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
      if (key.includes('loom')) colIndex['loomNo'] = i;
      else if (key.includes('sort')) colIndex['sortNo'] = i;
      else if (key.includes('meter')) colIndex['meter'] = i;
      else if (key.includes('effic')) colIndex['efficiency'] = i;
      else if (key.includes('pick')) colIndex['pick'] = i;
      else if (key.includes('time')) colIndex['time'] = i;
      else if (key.includes('warp_cmpx') || key.includes('warp cmpx') || key.includes('warp_cmpf') || key.includes('warp cmpf')) colIndex['warpCmpx'] = i;
      else if (key.includes('weft_cmpx') || key.includes('weft cmpx') || key.includes('weft_cmpf') || key.includes('weft cmpf')) colIndex['weftCmpx'] = i;
      else if (key.includes('total_cmpx') || key.includes('total cmpx') || key.includes('total_cmpf') || key.includes('total cmpf')) colIndex['totalCmpx'] = i;
    });

    // Parse data rows
    for (let i = 1; i < data.length; i++) {
      const row = data[i];

      if (!row || !Array.isArray(row) || row.length === 0) continue;

      try {
        const loomNo = Number(row[colIndex['loomNo']]);
        const sortNo = String(row[colIndex['sortNo']] || '');
        const meter = Number(row[colIndex['meter']]);
        const efficiency = Number(row[colIndex['efficiency']]);
        const pick = Number(row[colIndex['pick']]);
        const time = Number(row[colIndex['time']]);
        
        const warpCmpx = colIndex['warpCmpx'] !== undefined && row[colIndex['warpCmpx']] !== undefined && row[colIndex['warpCmpx']] !== null && row[colIndex['warpCmpx']] !== '' ? Number(row[colIndex['warpCmpx']]) : undefined;
        const weftCmpx = colIndex['weftCmpx'] !== undefined && row[colIndex['weftCmpx']] !== undefined && row[colIndex['weftCmpx']] !== null && row[colIndex['weftCmpx']] !== '' ? Number(row[colIndex['weftCmpx']]) : undefined;
        const totalCmpx = colIndex['totalCmpx'] !== undefined && row[colIndex['totalCmpx']] !== undefined && row[colIndex['totalCmpx']] !== null && row[colIndex['totalCmpx']] !== '' ? Number(row[colIndex['totalCmpx']]) : undefined;

        // Validation
        if (isNaN(loomNo) || loomNo <= 0) {
          errors.push({ row: i + 1, message: 'Invalid Loom No' });
          continue;
        }

        if (loomSet.has(loomNo)) {
          errors.push({ row: i + 1, message: `Duplicate Loom No: ${loomNo}` });
          continue;
        }
        loomSet.add(loomNo);

        if (isNaN(meter) || meter < 0) {
          errors.push({ row: i + 1, message: 'Invalid Meter value' });
          continue;
        }

        if (isNaN(efficiency) || efficiency < 0 || efficiency > 100) {
          errors.push({ row: i + 1, message: 'Efficiency must be between 0 and 100' });
          continue;
        }

        if (isNaN(time) || time < 0 || time > 24) {
          errors.push({ row: i + 1, message: 'Time cannot exceed 24 hours' });
          continue;
        }

        const normalizedEfficiency = efficiency > 1 ? efficiency / 100 : efficiency;

        preview.push({
          id: `import-${fileInfo.date}-${loomNo}-${fileInfo.shift}`,
          date: fileInfo.date,
          shift: fileInfo.shift,
          loomId: `loom-${loomNo}`,
          loomNo,
          sortId: `sort-${sortNo}`,
          sortNo,
          meter,
          efficiency: normalizedEfficiency, // Standard format normalized (0-1)
          pick,
          rpmCalculated: calculateRPM(pick, meter, normalizedEfficiency, time),
          timeRunningHours: time,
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

/**
 * Export data to Excel
 */
export function exportToExcel<T extends Record<string, unknown>>(
  data: T[],
  filename: string,
  sheetName: string = 'Report'
): void {
  const worksheet = XLSX.utils.json_to_sheet(data);
  const workbook = XLSX.utils.book_new();
  XLSX.utils.book_append_sheet(workbook, worksheet, sheetName);
  XLSX.writeFile(workbook, filename);
}

/**
 * Generic Excel Parsing for custom templates (e.g. Knotting Gaitting, Detentions).
 * Bypasses shift filename checks and maps exactly to the expected columns.
 */
export async function parseGenericExcelFile(file: File, expectedColumns: string[]): Promise<ExcelImportResult> {
  const errors: { row: number; message: string }[] = [];
  const preview: any[] = [];

  try {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array', cellDates: true });
    const sheetName = workbook.SheetNames[0];
    const worksheet = workbook.Sheets[sheetName];

    // Convert to JSON
    const data = XLSX.utils.sheet_to_json<unknown[]>(worksheet, { header: 1 });
    if (data.length < 2) {
      return {
        success: false, filename: file.name, parsedDate: '', parsedShift: 'A',
        rowsImported: 0, errors: [{ row: 0, message: 'File is empty or has no data rows' }], preview: []
      };
    }

    // Validate Headers
    const headers = (data[0] as unknown[]).map(h => String(h || '').trim());
    const missing: string[] = [];
    expectedColumns.forEach(col => {
      if (!headers.some(h => h.toLowerCase() === col.toLowerCase())) {
        missing.push(col);
      }
    });

    if (missing.length > 0) {
      return {
        success: false, filename: file.name, parsedDate: '', parsedShift: 'A',
        rowsImported: 0, errors: [{ row: 0, message: `Missing required columns: ${missing.join(', ')}` }], preview: []
      };
    }

    // Map column names to indices
    const colIndex: Record<string, number> = {};
    expectedColumns.forEach(col => {
      const idx = headers.findIndex(h => h && h.toLowerCase() === col.toLowerCase());
      if (idx !== -1) colIndex[col] = idx;
    });

    for (let i = 1; i < data.length; i++) {
      const row = data[i] as any[];
      if (!row || row.length === 0) continue;

      try {
        const mappedObj: any = {};
        expectedColumns.forEach(col => {
          const idx = colIndex[col];
          let val = (idx !== undefined && idx < row.length) ? row[idx] : undefined;

          // Normalize and clean value
          if (val === undefined || val === null) {
            val = '';
          } else if (typeof val === 'string') {
            val = val.trim();
          }

          // Special handling for date to ensure YYYY-MM-DD
          if (col.toLowerCase() === 'date' && val) {
            console.log('[ExcelParser] Raw value for Date:', val, 'Type:', typeof val);
            if (typeof val === 'number') {
              // Standard Excel serial date
              val = XLSX.SSF.format('yyyy-mm-dd', val);
              console.log('[ExcelParser] Formatted Numeric Date:', val);
            } else if (val instanceof Date) {
              // JS Date object from XLSX (usually UTC midnight, but can be slightly before due to precision)
              // Adding 12 hours (43,200,000 ms) to round to the nearest day 
              // This handles cases like 23:59:50 from Excel precision errors
              const roundedDate = new Date(val.getTime() + 12 * 60 * 60 * 1000);

              const yyyy = roundedDate.getUTCFullYear();
              const mm = String(roundedDate.getUTCMonth() + 1).padStart(2, '0');
              const dd = String(roundedDate.getUTCDate()).padStart(2, '0');
              val = `${yyyy}-${mm}-${dd}`;
              console.log('[ExcelParser] Formatted Date Object (Rounded):', val, 'Original Time:', val.toString());
            } else if (typeof val === 'string') {
              // Handle common string formats if library didn't parse as date
              console.log('[ExcelParser] Handling String Date:', val);
              if (val.includes('/') || (val.includes('-') && val.split('-')[0].length !== 4)) {
                const parts = val.split(/[/-]/);
                if (parts.length === 3) {
                  const monthMap: Record<string, string> = {
                    'jan': '01', 'feb': '02', 'mar': '03', 'apr': '04', 'may': '05', 'jun': '06',
                    'jul': '07', 'aug': '08', 'sep': '09', 'oct': '10', 'nov': '11', 'dec': '12'
                  };

                  let dd = parts[0].padStart(2, '0');
                  let mm = parts[1].toLowerCase();
                  let yyyy = parts[2];

                  // Handle text month (Apr -> 04)
                  if (monthMap[mm]) {
                    mm = monthMap[mm];
                  } else {
                    mm = mm.padStart(2, '0');
                  }

                  if (yyyy.length === 2) yyyy = `20${yyyy}`;
                  
                  // Check if format is actually YYYY-MM-DD (e.g. 2026-04-01)
                  if (parts[0].length === 4) {
                     val = `${parts[0]}-${parts[1].padStart(2, '0')}-${parts[2].padStart(2, '0')}`;
                  } else {
                     val = `${yyyy}-${mm}-${dd}`;
                  }
                }
              }
              console.log('[ExcelParser] Normalized String Date:', val);
            }
          }

          mappedObj[col] = val;
        });
        preview.push(mappedObj);
      } catch (err) {
        errors.push({ row: i + 1, message: `Failed to parse row: ${err}` });
      }
    }

    return {
      success: errors.length === 0,
      filename: file.name, parsedDate: preview[0]?.date || '', parsedShift: preview[0]?.shift || 'A',
      rowsImported: preview.length, errors, preview
    };

  } catch (err) {
    return {
      success: false, filename: file.name, parsedDate: '', parsedShift: 'A',
      rowsImported: 0, errors: [{ row: 0, message: `Failed to parse generic file: ${err instanceof Error ? err.message : 'Unknown error'}` }], preview: []
    };
  }
}
