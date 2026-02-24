import { useCallback, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { parseExcelFile } from '@/utils/excelParser';
import { parseCSVFile } from '@/utils/csvParser';
import { uploadProductionData } from '@/services/productionService';
import type { ExcelImportResult } from '@/types';
import { toast } from 'sonner';

interface ExcelUploadProps {
  onImportComplete?: (result: ExcelImportResult) => void;
  validationRules?: string[];
}

export function ExcelUpload({ onImportComplete, validationRules }: ExcelUploadProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [result, setResult] = useState<ExcelImportResult | null>(null);
  const fileInputRef = useRef<HTMLInputElement>(null);

  const handleDragEnter = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(true);
  }, []);

  const handleDragLeave = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);
  }, []);

  const handleDragOver = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
  }, []);

  const processFile = async (file: File) => {
    const isCSV = file.name.endsWith('.csv');
    const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

    if (!isCSV && !isExcel) {
      setResult({
        success: false,
        filename: file.name,
        parsedDate: '',
        parsedShift: 'A',
        rowsImported: 0,
        errors: [{ row: 0, message: 'Please upload a CSV or Excel file (.csv, .xlsx, or .xls)' }],
        preview: [],
      });
      return;
    }

    setIsProcessing(true);
    try {
      const importResult = isCSV
        ? await parseCSVFile(file)
        : await parseExcelFile(file);
      setResult(importResult);
      onImportComplete?.(importResult);
    } catch (err) {
      setResult({
        success: false,
        filename: file.name,
        parsedDate: '',
        parsedShift: 'A',
        rowsImported: 0,
        errors: [{ row: 0, message: 'Failed to process file' }],
        preview: [],
      });
    } finally {
      setIsProcessing(false);
    }
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    const file = e.dataTransfer.files?.[0];
    if (file) {
      processFile(file);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (file) {
      processFile(file);
    }
  };

  const handleClear = () => {
    setResult(null);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    if (!result || !result.success || result.preview.length === 0) {
      return;
    }

    setIsUploading(true);
    try {
      const response = await uploadProductionData(result.filename, result.preview);
      toast.success('Data uploaded successfully!', {
        description: `${response.count} records saved to database`,
      });
      handleClear();
    } catch (error: any) {
      toast.error('Upload failed', {
        description: error.message || 'Failed to save data to database',
      });
    } finally {
      setIsUploading(false);
    }
  };

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <GlassCard className="p-6">
        <h3 className="text-lg font-semibold text-foreground mb-4">Import Production Data</h3>

        {!result && (
          <div
            className={cn(
              'dropzone',
              isDragActive && 'active'
            )}
            onDragEnter={handleDragEnter}
            onDragLeave={handleDragLeave}
            onDragOver={handleDragOver}
            onDrop={handleDrop}
            onClick={() => fileInputRef.current?.click()}
          >
            <input
              ref={fileInputRef}
              type="file"
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFileChange}
            />

            {isProcessing ? (
              <div className="flex flex-col items-center gap-3">
                <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full" />
                <p className="text-sm text-muted-foreground">Processing file...</p>
              </div>
            ) : (
              <>
                <Upload className="h-12 w-12 text-primary/60 mx-auto mb-4" />
                <p className="text-lg font-medium text-foreground mb-2">
                  Drop your CSV or Excel file here
                </p>
                <p className="text-sm text-muted-foreground mb-4">
                  or click to browse
                </p>
                <div className="text-xs text-muted-foreground space-y-1">
                  <p>CSV format: <code className="bg-accent px-2 py-1 rounded">DD.MM.YY X.csv</code></p>
                  <p>Excel format: <code className="bg-accent px-2 py-1 rounded">yyyy-MM-dd_Shift.xlsx</code></p>
                </div>
              </>
            )}
          </div>
        )}

        {result && (
          <div className="space-y-4">
            {/* File Info */}
            <div className={cn(
              'flex items-center gap-4 p-4 rounded-xl',
              result.success ? 'bg-success/10' : 'bg-destructive/10'
            )}>
              <FileSpreadsheet className={cn(
                'h-10 w-10',
                result.success ? 'text-success' : 'text-destructive'
              )} />
              <div className="flex-1">
                <p className="font-medium text-foreground">{result.filename}</p>
                <p className="text-sm text-muted-foreground">
                  {result.parsedDate && `Date: ${result.parsedDate} • Shift: ${result.parsedShift}`}
                </p>
              </div>
              <Button variant="ghost" size="icon" onClick={handleClear}>
                <X className="h-5 w-5" />
              </Button>
            </div>

            {/* Status */}
            <div className={cn(
              'flex items-center gap-2 p-3 rounded-lg',
              result.success ? 'bg-success/10 text-success' : 'bg-destructive/10 text-destructive'
            )}>
              {result.success ? (
                <>
                  <CheckCircle2 className="h-5 w-5" />
                  <span className="font-medium">
                    Successfully imported {result.rowsImported} rows
                  </span>
                </>
              ) : (
                <>
                  <AlertCircle className="h-5 w-5" />
                  <span className="font-medium">Import failed</span>
                </>
              )}
            </div>

            {/* Errors */}
            {result.errors.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-destructive">Errors:</p>
                <div className="max-h-40 overflow-y-auto space-y-1">
                  {result.errors.map((error, idx) => (
                    <div
                      key={idx}
                      className="text-sm text-destructive bg-destructive/5 px-3 py-2 rounded-lg"
                    >
                      {error.row > 0 && <span className="font-medium">Row {error.row}: </span>}
                      {error.message}
                    </div>
                  ))}
                </div>
              </div>
            )}

            {/* Preview */}
            {result.preview.length > 0 && (
              <div className="space-y-2">
                <p className="text-sm font-medium text-foreground">Preview (first 5 rows):</p>
                <div className="overflow-x-auto">
                  <table className="w-full text-sm">
                    <thead>
                      <tr className="border-b border-border">
                        <th className="px-2 py-2 text-left text-muted-foreground">Loom</th>
                        <th className="px-2 py-2 text-left text-muted-foreground">Sort</th>
                        <th className="px-2 py-2 text-right text-muted-foreground">Meter</th>
                        <th className="px-2 py-2 text-right text-muted-foreground">Efficiency</th>
                        <th className="px-2 py-2 text-right text-muted-foreground">RPM</th>
                      </tr>
                    </thead>
                    <tbody>
                      {result.preview.slice(0, 5).map((row) => (
                        <tr key={row.id} className="border-b border-border/50">
                          <td className="px-2 py-2">{row.loomNo}</td>
                          <td className="px-2 py-2">{row.sortNo}</td>
                          <td className="px-2 py-2 text-right">{row.meter}</td>
                          <td className="px-2 py-2 text-right">{(row.efficiency * 100).toFixed(1)}%</td>
                          <td className="px-2 py-2 text-right">{row.rpmCalculated.toFixed(1)}</td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              </div>
            )}

            {/* Actions */}
            <div className="flex gap-3 pt-2">
              <Button variant="outline" onClick={handleClear} className="flex-1" disabled={isUploading}>
                Upload Another
              </Button>
              {result.success && (
                <Button className="flex-1" onClick={handleConfirmImport} disabled={isUploading}>
                  {isUploading ? 'Uploading...' : 'Confirm Import'}
                </Button>
              )}
            </div>
          </div>
        )}

        {validationRules && validationRules.length > 0 && (
          <div className="bg-muted/30 border rounded-lg p-4 mt-4">
            <h4 className="flex items-center gap-2 text-sm font-semibold mb-2 text-foreground">
              <AlertCircle className="h-4 w-4 text-primary" />
              Validation Rules
            </h4>
            <ul className="space-y-1 text-sm text-muted-foreground pl-6 list-disc">
              {validationRules.map((rule, idx) => (
                <li key={idx} className="leading-relaxed">{rule}</li>
              ))}
            </ul>
          </div>
        )}
      </GlassCard>
    </motion.div>
  );
}
