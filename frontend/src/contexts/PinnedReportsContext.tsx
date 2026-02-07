import { createContext, useContext, ReactNode } from 'react';
import { usePinnedReports, PinnedReport } from '@/hooks/usePinnedReports';
import type { ReportDefinition } from '@/types/reports';

interface PinnedReportsContextValue {
  pinnedReports: PinnedReport[];
  pinnedReportDefinitions: (ReportDefinition & { pin: PinnedReport })[];
  isLoading: boolean;
  isPinned: (reportId: string) => boolean;
  togglePin: (reportId: string) => Promise<void>;
  updateLayout: (pins: PinnedReport[]) => Promise<void>;
}

const PinnedReportsContext = createContext<PinnedReportsContextValue | null>(null);

export function PinnedReportsProvider({ children }: { children: ReactNode }) {
  const value = usePinnedReports();

  return (
    <PinnedReportsContext.Provider value={value}>
      {children}
    </PinnedReportsContext.Provider>
  );
}

export function usePinnedReportsContext() {
  const context = useContext(PinnedReportsContext);
  if (!context) {
    throw new Error('usePinnedReportsContext must be used within PinnedReportsProvider');
  }
  return context;
}
