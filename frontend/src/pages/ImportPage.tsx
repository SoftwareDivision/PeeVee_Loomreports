import { motion } from 'framer-motion';
import { ExcelUpload } from '@/components/import/ExcelUpload';
import { GlassCard } from '@/components/ui/glass-card';
import { FileSpreadsheet, Info, CheckCircle2 } from 'lucide-react';
import type { ExcelImportResult } from '@/types';
import { toast } from 'sonner';

export default function ImportPage() {
  const handleImportComplete = (result: ExcelImportResult) => {
    if (result.success) {
      toast.success(`Successfully imported ${result.rowsImported} production records`, {
        description: `Date: ${result.parsedDate} • Shift: ${result.parsedShift}`,
      });
    } else {
      toast.error('Import failed', {
        description: result.errors[0]?.message || 'Unknown error occurred',
      });
    }
  };

  return (
    <div className="space-y-6">
      {/* Page Title */}
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
      >
        <h1 className="text-3xl font-bold">Import Production Data</h1>
        <p className="text-muted-foreground">Upload CSV or Excel files from TMS to import shift data</p>
      </motion.div>

      <div className="grid grid-cols-1 lg:grid-cols-3 gap-6">
        {/* Upload Section */}
        <div className="lg:col-span-2">
          <ExcelUpload onImportComplete={handleImportComplete} />
        </div>

        {/* Instructions */}
        <div className="space-y-4">
          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.2 }}
          >
            <GlassCard className="p-6">
              <div className="flex items-center gap-2 mb-4">
                <Info className="h-5 w-5 text-primary" />
                <h3 className="font-semibold text-foreground">File Format</h3>
              </div>
              <div className="space-y-3 text-sm text-muted-foreground">
                <div>
                  <p className="mb-2">CSV filename pattern:</p>
                  <code className="block bg-accent px-3 py-2 rounded-lg text-foreground">
                    DD.MM.YY X.csv
                  </code>
                  <p className="text-xs mt-1">
                    Example: <code>01.12.25 A.csv</code>
                  </p>
                </div>
                <div>
                  <p className="mb-2">Excel filename pattern:</p>
                  <code className="block bg-accent px-3 py-2 rounded-lg text-foreground">
                    yyyy-MM-dd_Shift.xlsx
                  </code>
                  <p className="text-xs mt-1">
                    Example: <code>2024-01-15_A.xlsx</code>
                  </p>
                </div>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.3 }}
          >
            <GlassCard className="p-6">
              <div className="flex items-center gap-2 mb-4">
                <FileSpreadsheet className="h-5 w-5 text-primary" />
                <h3 className="font-semibold text-foreground">Required Columns</h3>
              </div>
              <div className="space-y-3 text-sm">
                <div>
                  <p className="font-medium text-foreground mb-2">CSV Columns:</p>
                  <ul className="space-y-1">
                    {['srno', 'loom', 'style', 'beam', 'RPM', 'effi', 'run', 'stop', 'prodpick', 'production'].map((col) => (
                      <li key={col} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3 w-3 text-success" />
                        <span className="text-muted-foreground">{col}</span>
                      </li>
                    ))}
                  </ul>
                </div>
                <div>
                  <p className="font-medium text-foreground mb-2">Excel Columns:</p>
                  <ul className="space-y-1">
                    {['Loom No', 'Sort No', 'Meter', 'Efficiency', 'Pick', 'Time'].map((col) => (
                      <li key={col} className="flex items-center gap-2">
                        <CheckCircle2 className="h-3 w-3 text-success" />
                        <span className="text-muted-foreground">{col}</span>
                      </li>
                    ))}
                  </ul>
                </div>
              </div>
            </GlassCard>
          </motion.div>

          <motion.div
            initial={{ opacity: 0, x: 20 }}
            animate={{ opacity: 1, x: 0 }}
            transition={{ delay: 0.4 }}
          >
            <GlassCard className="p-6">
              <h3 className="font-semibold text-foreground mb-4">Validation Rules</h3>
              <ul className="space-y-2 text-sm text-muted-foreground">
                <li>• Efficiency must be 0-100%</li>
                <li>• Time cannot exceed 24 hours</li>
                <li>• Negative values are rejected</li>
                <li>• Loom numbers must be valid</li>
              </ul>
            </GlassCard>
          </motion.div>
        </div>
      </div>
    </div>
  );
}
