import { motion } from 'framer-motion';
import { Download, FileSpreadsheet, Printer, Pin, PinOff, ArrowLeft } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { Tabs, TabsContent, TabsList, TabsTrigger } from '@/components/ui/tabs';
import { ReactNode, useState } from 'react';

interface ReportContainerProps {
  title: string;
  description?: string;
  children: ReactNode;
  actions?: ReactNode;
  chartView?: ReactNode;
  tableView?: ReactNode;
  onExport?: () => void;
  onPrint?: () => void;
  isPinned?: boolean;
  onTogglePin?: () => void;
}

export function ReportContainer({
  title,
  description,
  children,
  actions,
  chartView,
  tableView,
  onExport,
  onPrint,
  isPinned = false,
  onTogglePin,
}: ReportContainerProps) {
  const [activeTab, setActiveTab] = useState('chart');

  return (
    <motion.div
      initial={{ opacity: 0, y: 20 }}
      animate={{ opacity: 1, y: 0 }}
      transition={{ duration: 0.4 }}
    >
      <GlassCard className="p-3 sm:p-4 lg:p-6">
        {/* Header */}
        <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3 sm:gap-4 mb-4 sm:mb-6 print:hidden">
          <div className="min-w-0">
            <h2 className="text-lg sm:text-xl lg:text-2xl font-bold gradient-text truncate">{title}</h2>
            {description && (
              <p className="text-sm text-muted-foreground mt-1">{description}</p>
            )}
          </div>
          <div className="flex items-center gap-2">
            {/* Back Button */}
            <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
              <ArrowLeft className="h-5 w-5" />
            </Button>
            {onTogglePin && (
              <Button
                variant="ghost"
                size="icon"
                onClick={onTogglePin}
                className={isPinned ? 'text-primary' : ''}
              >
                {isPinned ? <PinOff className="h-5 w-5" /> : <Pin className="h-5 w-5" />}
              </Button>
            )}
            {onExport && (
              <Button variant="outline" size="sm" onClick={onExport}>
                <FileSpreadsheet className="h-4 w-4 mr-2" />
                Export
              </Button>
            )}
            {onPrint && (
              <Button variant="outline" size="sm" onClick={onPrint}>
                <Printer className="h-4 w-4 mr-2" />
                Print
              </Button>
            )}
            {actions}
          </div>
        </div>

        {/* Content */}
        {children}

        {(chartView || tableView) && (
          <>
            {/* Web View with Tabs */}
            <Tabs value={activeTab} onValueChange={setActiveTab} className="mt-6 print:hidden">
              <TabsList className="mb-4">
                {chartView && <TabsTrigger value="chart">Chart View</TabsTrigger>}
                {tableView && <TabsTrigger value="table">Table View</TabsTrigger>}
              </TabsList>
              {chartView && <TabsContent value="chart">{chartView}</TabsContent>}
              {tableView && <TabsContent value="table">{tableView}</TabsContent>}
            </Tabs>
            {/* Print View - Show Table if available, otherwise Charts */}
            <div className="hidden print:block print:mt-0 print:overflow-visible">
              {tableView || chartView}
            </div>
          </>
        )}
      </GlassCard>
    </motion.div>
  );
}
