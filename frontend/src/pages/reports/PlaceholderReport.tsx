import { motion } from 'framer-motion';
import { FileText, Pin } from 'lucide-react';
import { GlassCard } from '@/components/ui/glass-card';
import { Button } from '@/components/ui/button';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';

interface PlaceholderReportProps {
  title: string;
}

export default function PlaceholderReport({ title }: PlaceholderReportProps) {
  const { isPinned, togglePin } = usePinnedReportsContext();
  const reportId = title.toLowerCase().replace(/\s+/g, '-');

  return (
    <div className="space-y-6">
      <motion.div
        initial={{ opacity: 0, y: -10 }}
        animate={{ opacity: 1, y: 0 }}
        className="flex items-center justify-between"
      >
        <div>
          <h1 className="text-3xl font-bold gradient-text">{title}</h1>
          <p className="text-muted-foreground">Report coming soon</p>
        </div>
        <Button
          variant={isPinned(reportId) ? 'default' : 'outline'}
          size="sm"
          onClick={() => togglePin(reportId)}
        >
          <Pin className="h-4 w-4 mr-1" />
          {isPinned(reportId) ? 'Pinned' : 'Pin'}
        </Button>
      </motion.div>

      <GlassCard className="p-12 text-center">
        <FileText className="h-16 w-16 text-muted-foreground mx-auto mb-4" />
        <h2 className="text-xl font-semibold text-foreground mb-2">
          {title}
        </h2>
        <p className="text-muted-foreground max-w-md mx-auto">
          This report is ready to be implemented. The data structure and API endpoints are defined,
          awaiting connection to your .NET backend.
        </p>
      </GlassCard>
    </div>
  );
}
