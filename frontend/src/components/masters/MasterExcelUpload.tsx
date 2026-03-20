import { useCallback, useState, useRef } from 'react';
import { motion } from 'framer-motion';
import { Upload, FileSpreadsheet, X, CheckCircle2, AlertCircle, Download } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { MasterImportResult } from '@/types/masters';

interface MasterExcelUploadProps<T> {
    onImport: (file: File) => Promise<MasterImportResult<T>>;
    onConfirm: (data: T[]) => void;
    onDownloadSample?: () => void;
    title?: string;
}

export function MasterExcelUpload<T>({ onImport, onConfirm, onDownloadSample, title = "Import Data" }: MasterExcelUploadProps<T>) {
    const [isDragActive, setIsDragActive] = useState(false);
    const [isProcessing, setIsProcessing] = useState(false);
    const [result, setResult] = useState<MasterImportResult<T> | null>(null);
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
        const validExtensions = ['.xlsx', '.xls', '.csv'];
        const extension = '.' + file.name.split('.').pop()?.toLowerCase();

        if (!validExtensions.includes(extension)) {
            // Simple error state, or toast
            return;
        }

        setIsProcessing(true);
        try {
            const importResult = await onImport(file);
            setResult(importResult);
        } catch (err) {
            console.error(err);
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
    }, [onImport]);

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

    const handleConfirm = () => {
        if (result) {
            onConfirm(result.preview);
            handleClear();
        }
    }

    return (
        <div className="w-full">
            {!result ? (
                <>
                <div
                    className={cn(
                        'border-2 border-dashed rounded-xl p-8 text-center transition-colors cursor-pointer',
                        isDragActive ? 'border-primary bg-primary/5' : 'border-border hover:border-primary/50 hover:bg-muted/50'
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
                            <div className="animate-spin h-6 w-6 border-2 border-primary border-t-transparent rounded-full" />
                            <p className="text-sm text-muted-foreground">Processing...</p>
                        </div>
                    ) : (
                        <div className="flex flex-col items-center gap-2">
                            <Upload className="h-8 w-8 text-muted-foreground" />
                            <p className="font-medium">{title}</p>
                            <p className="text-sm text-muted-foreground">Drop Excel/CSV file or click to browse</p>
                        </div>
                    )}
                </div>
                {onDownloadSample && (
                    <div className="mt-4 flex justify-center">
                        <Button
                            variant="link"
                            size="sm"
                            className="text-primary hover:text-primary/80 flex items-center gap-2"
                            onClick={(e) => {
                                e.stopPropagation();
                                onDownloadSample();
                            }}
                        >
                            <Download className="h-4 w-4" />
                            Download Sample File
                        </Button>
                    </div>
                )}
                </>
            ) : (
                <GlassCard className="p-4 space-y-4">
                    <div className="flex items-center justify-between">
                        <div className="flex items-center gap-3">
                            <FileSpreadsheet className={cn("h-5 w-5", result.success ? "text-success" : "text-destructive")} />
                            <div>
                                <p className="font-medium">{result.filename}</p>
                                <p className="text-sm text-muted-foreground">{result.rowsImported} rows found</p>
                            </div>
                        </div>
                        <Button variant="ghost" size="icon" onClick={handleClear}>
                            <X className="h-4 w-4" />
                        </Button>
                    </div>

                    {result.errors.length > 0 && (
                        <div className="bg-destructive/10 text-destructive text-sm p-3 rounded-md max-h-32 overflow-y-auto">
                            {result.errors.map((e, i) => (
                                <div key={i}>Row {e.row}: {e.message}</div>
                            ))}
                        </div>
                    )}

                    <div className="flex justify-end gap-2">
                        <Button variant="outline" onClick={handleClear}>Cancel</Button>
                        <Button onClick={handleConfirm} disabled={!result.success}>Import {result.rowsImported} Rows</Button>
                    </div>
                </GlassCard>
            )}
        </div>
    );
}
