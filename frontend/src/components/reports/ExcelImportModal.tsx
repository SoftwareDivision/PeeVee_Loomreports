import { useRef, useState } from 'react';
import { Upload, X, FileSpreadsheet, AlertCircle, CheckCircle2 } from 'lucide-react';
import { Dialog, DialogContent, DialogHeader, DialogTitle } from '@/components/ui/dialog';
import { Button } from '@/components/ui/button';
import { parseExcelFile, parseGenericExcelFile } from '@/utils/excelParser';
import { parseCSVFile } from '@/utils/csvParser';
import { cn } from '@/lib/utils';
import { toast } from 'sonner';
import { ExcelImportResult } from '@/types';

interface ExcelImportModalProps {
    isOpen: boolean;
    onClose: () => void;
    onUpload: (data: any[]) => Promise<void>;
    title?: string;
    sampleFileLink?: string;
    expectedColumns?: string[];
    validationRules?: string[];
}

export function ExcelImportModal({
    isOpen,
    onClose,
    onUpload,
    title = "Import Data",
    sampleFileLink,
    expectedColumns,
    validationRules
}: ExcelImportModalProps) {
    const [isDragActive, setIsDragActive] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [isUploading, setIsUploading] = useState(false);
    const [result, setResult] = useState<ExcelImportResult | null>(null);
    const fileInputRef = useRef<HTMLInputElement>(null);

    const handleDragEnter = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(true);
    };

    const handleDragLeave = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(false);
    };

    const handleDragOver = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
    };

    const processFile = async (file: File) => {
        const isCSV = file.name.endsWith('.csv');
        const isExcel = file.name.endsWith('.xlsx') || file.name.endsWith('.xls');

        if (!isCSV && !isExcel) {
            toast.error("Invalid file type", { description: "Please upload a CSV or Excel file" });
            return;
        }

        setIsProcessing(true);
        try {
            let importResult;

            if (expectedColumns && expectedColumns.length > 0) {
                // If expected columns are specified (like for Hard Waste), 
                // we use the generic parser which handles both Excel and CSV via XLSX library.
                importResult = await parseGenericExcelFile(file, expectedColumns);
            } else if (isCSV) {
                // Standard TMS CSV import
                importResult = await parseCSVFile(file);
            } else {
                // Standard TMS Excel import
                importResult = await parseExcelFile(file);
            }

            setResult(importResult);
        } catch (err) {
            console.error(err);
            toast.error("Failed to process file");
        } finally {
            setIsProcessing(false);
        }
    };

    const handleDrop = (e: React.DragEvent) => {
        e.preventDefault();
        e.stopPropagation();
        setIsDragActive(false);
        const file = e.dataTransfer.files?.[0];
        if (file) processFile(file);
    };

    const handleFileChange = (e: React.ChangeEvent<HTMLInputElement>) => {
        const file = e.target.files?.[0];
        if (file) processFile(file);
    };

    const handleClear = () => {
        setResult(null);
        if (fileInputRef.current) fileInputRef.current.value = '';
    };

    const handleConfirmImport = async () => {
        if (!result || !result.success || result.preview.length === 0) return;

        setIsUploading(true);
        try {
            await onUpload(result.preview);
            toast.success("Import successful");
            onClose();
            handleClear();
        } catch (error) {
            console.error(error);
            toast.error("Import failed");
        } finally {
            setIsUploading(false);
        }
    };

    return (
        <Dialog open={isOpen} onOpenChange={(open) => !open && onClose()}>
            <DialogContent className="sm:max-w-[600px]">
                <DialogHeader>
                    <DialogTitle>{title}</DialogTitle>
                </DialogHeader>

                <div className="space-y-4">
                    {!result ? (
                        <div
                            className={cn(
                                'border-2 border-dashed rounded-lg p-8 text-center transition-colors cursor-pointer',
                                isDragActive ? 'border-primary bg-primary/5' : 'border-muted-foreground/25 hover:border-primary/50'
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
                                <div className="flex flex-col items-center gap-2">
                                    <div className="animate-spin h-8 w-8 border-2 border-primary border-t-transparent rounded-full" />
                                    <p className="text-sm text-muted-foreground">Processing...</p>
                                </div>
                            ) : (
                                <>
                                    <Upload className="h-10 w-10 text-muted-foreground mx-auto mb-2" />
                                    <p className="font-medium">Drop file here or click to browse</p>
                                    <p className="text-xs text-muted-foreground mt-1">Supports .xlsx, .xls, .csv</p>
                                </>
                            )}
                        </div>
                    ) : (
                        <div className="bg-muted/30 rounded-lg p-4 space-y-4">
                            <div className="flex items-start gap-3">
                                <FileSpreadsheet className={cn("h-8 w-8", result.success ? "text-primary" : "text-destructive")} />
                                <div className="flex-1 min-w-0">
                                    <p className="font-medium truncate">{result.filename}</p>
                                    <div className="flex items-center gap-2 text-sm text-muted-foreground mt-1">
                                        {result.success ? (
                                            <><CheckCircle2 className="h-3 w-3 text-green-500" /> {result.rowsImported} rows found</>
                                        ) : (
                                            <><AlertCircle className="h-3 w-3 text-red-500" /> Import failed</>
                                        )}
                                    </div>
                                </div>
                                <Button variant="ghost" size="icon" onClick={handleClear} disabled={isUploading}>
                                    <X className="h-4 w-4" />
                                </Button>
                            </div>

                            {result.errors.length > 0 && (
                                <div className="bg-destructive/10 text-destructive text-sm p-3 rounded max-h-[100px] overflow-y-auto">
                                    <p className="font-semibold mb-1">Errors:</p>
                                    {result.errors.map((e, i) => (
                                        <div key={i}>Row {e.row}: {e.message}</div>
                                    ))}
                                </div>
                            )}
                        </div>
                    )}

                    {sampleFileLink && (
                        <div className="text-xs text-muted-foreground text-center">
                            <a href={sampleFileLink} className="underline hover:text-primary">Download Sample File</a>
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

                    <div className="flex justify-end gap-2 mt-4">
                        <Button variant="outline" onClick={onClose} disabled={isUploading}>Cancel</Button>
                        <Button onClick={handleConfirmImport} disabled={!result?.success || isUploading}>
                            {isUploading ? 'Importing...' : 'Import'}
                        </Button>
                    </div>
                </div>
            </DialogContent>
        </Dialog>
    );
}
