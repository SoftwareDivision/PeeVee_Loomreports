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
 * Parse Excel file and extract production data
 */
export async function parseExcelFile(file: File): Promise<ExcelImportResult> {
  const errors: { row: number; message: string }[] = [];
  const preview: ProductionLog[] = [];
  
  // Parse filename
  const fileInfo = parseFilename(file.name);
  if (!fileInfo) {
    return {
      success: false,
      filename: file.name,
      parsedDate: '',
      parsedShift: 'A',
      rowsImported: 0,
      errors: [{ row: 0, message: 'Invalid filename format. Expected: yyyy-MM-dd_Shift.xlsx' }],
      preview: [],
    };
  }
  
  try {
    const arrayBuffer = await file.arrayBuffer();
    const workbook = XLSX.read(arrayBuffer, { type: 'array' });
    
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
        
        // Validation
        if (isNaN(loomNo) || loomNo <= 0) {
          errors.push({ row: i + 1, message: 'Invalid Loom No' });
          continue;
        }
        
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
          efficiency: normalizedEfficiency,
          pick,
          rpmCalculated: calculateRPM(pick, meter, normalizedEfficiency, time),
          timeRunningHours: time,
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
