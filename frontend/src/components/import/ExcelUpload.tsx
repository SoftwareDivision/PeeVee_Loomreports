import { useCallback, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { Upload, FileSpreadsheet, AlertCircle, CheckCircle2, X } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { parseExcelFile } from '@/utils/excelParser';
import { parseCSVFile } from '@/utils/csvParser';
import { uploadBulkProductionData } from '@/services/productionService';
import type { ExcelImportResult } from '@/types';
import { toast } from 'sonner';

interface ExcelUploadProps {
  onImportComplete?: (results: ExcelImportResult[]) => void;
  validationRules?: string[];
}

export function ExcelUpload({ onImportComplete, validationRules }: ExcelUploadProps) {
  const [isDragActive, setIsDragActive] = useState(false);
  const [isProcessing, setIsProcessing] = useState(false);
  const [isUploading, setIsUploading] = useState(false);
  const [results, setResults] = useState<ExcelImportResult[]>([]);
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

  const processFiles = async (files: FileList | File[]) => {
    setIsProcessing(true);
    const newResults: ExcelImportResult[] = [];

    for (let i = 0; i < files.length; i++) {
      const file = files[i];
      const isCSV = file.name.endsWith('.csv');
      const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

      if (!isCSV && !isExcel) {
        newResults.push({
          success: false,
          filename: file.name,
          parsedDate: '',
          parsedShift: 'A',
          rowsImported: 0,
          errors: [{ row: 0, message: 'Please upload a CSV or Excel file (.csv, .xlsx, or .xls)' }],
          preview: [],
        });
        continue;
      }

      try {
        const importResult = isCSV
          ? await parseCSVFile(file)
          : await parseExcelFile(file);
        newResults.push(importResult);
      } catch (err) {
        newResults.push({
          success: false,
          filename: file.name,
          parsedDate: '',
          parsedShift: 'A',
          rowsImported: 0,
          errors: [{ row: 0, message: 'Failed to process file' }],
          preview: [],
        });
      }
    }

    setResults(prev => [...prev, ...newResults]);
    setIsProcessing(false);
  };

  const handleDrop = useCallback((e: React.DragEvent) => {
    e.preventDefault();
    e.stopPropagation();
    setIsDragActive(false);

    if (e.dataTransfer.files && e.dataTransfer.files.length > 0) {
      processFiles(e.dataTransfer.files);
    }
  }, []);

  const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    if (e.target.files && e.target.files.length > 0) {
      processFiles(e.target.files);
    }
  };

  const handleClear = () => {
    setResults([]);
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleRemoveFile = (index: number) => {
    setResults(prev => prev.filter((_, i) => i !== index));
    if (fileInputRef.current) {
      fileInputRef.current.value = '';
    }
  };

  const handleConfirmImport = async () => {
    const validResults = results.filter(r => r.success && r.preview.length > 0);
    if (validResults.length === 0) return;

    setIsUploading(true);

    try {
      const payload = validResults.map(r => ({
        fileName: r.filename,
        data: r.preview
      }));

      await uploadBulkProductionData(payload);

      onImportComplete?.(results);
      handleClear();
    } catch (error: any) {
      toast.error(`Bulk upload failed`, {
        description: error.message || 'Database constraints or validation failed',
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

        {results.length === 0 && (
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
              multiple
              accept=".xlsx,.xls,.csv"
              className="hidden"
              onChange={handleFileChange}
            />

            {isProcessing ? (
              <div className="flex flex-col items-center gap-3">
                <div className="animate-spin h-10 w-10 border-4 border-primary border-t-transparent rounded-full" />
                <p className="text-sm text-muted-foreground">Processing files...</p>
              </div>
            ) : (
              <>
                <Upload className="h-12 w-12 text-primary/60 mx-auto mb-4" />
                <p className="text-lg font-medium text-foreground mb-2">
                  Drop your CSV or Excel files here
                </p>
                <div className="text-xs text-muted-foreground space-y-1 mb-3">
                  <p>CSV format: <code className="bg-accent px-2 py-1 rounded">DD.MM.YY X.csv</code></p>
                  <p>Excel format: <code className="bg-accent px-2 py-1 rounded">yyyy-MM-dd_Shift.xlsx</code></p>
                </div>
                <div onClick={(e) => e.stopPropagation()}>
                  <a 
                    href="/templates/Daily_Production_Template.csv" 
                    download="19.05.26 A.csv" 
                    className="inline-flex items-center text-xs font-semibold text-primary hover:underline cursor-pointer"
                  >
                    <FileSpreadsheet className="h-3.5 w-3.5 mr-1" />
                    Download Sample CSV Template
                  </a>
                </div>
              </>
            )}
          </div>
        )}

        {results.length > 0 && (
          <div className="space-y-4">
            <div className="flex justify-between items-center bg-accent/30 p-2 rounded-lg mb-2">
              <span className="text-sm font-medium">{results.length} File(s) Selected</span>
              <Button variant="outline" size="sm" onClick={() => fileInputRef.current?.click()}>
                Add More Files
              </Button>
              <input
                ref={fileInputRef}
                type="file"
                multiple
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={handleFileChange}
              />
            </div>

            <div className="max-h-[400px] overflow-y-auto space-y-4 pr-2">
              {results.map((result, index) => (
                <div key={index} className="border border-border/50 rounded-lg p-4 bg-background/50">
                  {/* File Info */}
                  <div className={cn(
                    'flex items-center gap-4 p-3 rounded-lg mb-3',
                    result.success ? 'bg-success/10' : 'bg-destructive/10'
                  )}>
                    <FileSpreadsheet className={cn(
                      'h-8 w-8',
                      result.success ? 'text-success' : 'text-destructive'
                    )} />
                    <div className="flex-1">
                      <p className="font-medium text-foreground break-all">{result.filename}</p>
                      <p className="text-xs text-muted-foreground">
                        {result.parsedDate && `Date: ${result.parsedDate} • Shift: ${result.parsedShift}`}
                      </p>
                    </div>
                    <Button variant="ghost" size="icon" className="h-8 w-8" onClick={() => handleRemoveFile(index)}>
                      <X className="h-4 w-4" />
                    </Button>
                  </div>

                  {/* Status */}
                  <div className={cn(
                    'flex items-center gap-2 text-sm',
                    result.success ? 'text-success' : 'text-destructive'
                  )}>
                    {result.success ? (
                      <>
                        <CheckCircle2 className="h-4 w-4" />
                        <span>Successfully parsed {result.rowsImported} rows</span>
                      </>
                    ) : (
                      <>
                        <AlertCircle className="h-4 w-4" />
                        <span>Parse failed</span>
                      </>
                    )}
                  </div>

                  {/* Errors */}
                  {result.errors.length > 0 && (
                    <div className="mt-2 space-y-1">
                      <p className="text-xs font-semibold text-destructive">Errors:</p>
                      <div className="max-h-24 overflow-y-auto space-y-1">
                        {result.errors.map((error, idx) => (
                          <div
                            key={idx}
                            className="text-xs text-destructive bg-destructive/5 px-2 py-1 rounded"
                          >
                            {error.row > 0 && <span className="font-medium">Row {error.row}: </span>}
                            {error.message}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              ))}
            </div>

            {/* Actions */}
            <div className="flex gap-3 pt-4 border-t border-border">
              <Button variant="outline" onClick={handleClear} className="flex-1" disabled={isUploading}>
                Clear All
              </Button>
              <Button
                className="flex-1"
                onClick={handleConfirmImport}
                disabled={isUploading || !results.some(r => r.success)}
              >
                {isUploading ? 'Uploading...' : 'Confirm Upload Validation & Import'}
              </Button>
            </div>
          </div>
        )}

        {validationRules && validationRules.length > 0 && (
          <div className="bg-muted/30 border rounded-lg p-4 mt-6">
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
