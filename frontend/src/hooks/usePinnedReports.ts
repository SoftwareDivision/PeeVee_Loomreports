import { useState, useCallback, useEffect } from 'react';
import type { ReportDefinition } from '@/types/reports';
import { getReportById } from '@/types/reports';

export interface PinnedReport {
  id: string;
  reportId: string;
  userId: string;
  gridPositionX: number;
  gridPositionY: number;
  widgetSizeW: number;
  widgetSizeH: number;
  pinnedAt: string;
}

// API interface - ready for .NET backend connection
interface PinnedReportsAPI {
  fetchPinned: () => Promise<PinnedReport[]>;
  addPin: (reportId: string) => Promise<PinnedReport>;
  removePin: (reportId: string) => Promise<void>;
  updateLayout: (pins: PinnedReport[]) => Promise<void>;
}

// Mock API implementation - replace with actual API calls
const mockAPI: PinnedReportsAPI = {
  fetchPinned: async () => {
    const stored = localStorage.getItem('tmes-pinned-reports');
    return stored ? JSON.parse(stored) : [];
  },
  addPin: async (reportId: string) => {
    const stored = localStorage.getItem('tmes-pinned-reports');
    const pins: PinnedReport[] = stored ? JSON.parse(stored) : [];
    const newPin: PinnedReport = {
      id: `pin-${Date.now()}`,
      reportId,
      userId: 'current-user',
      gridPositionX: 0,
      gridPositionY: pins.length,
      widgetSizeW: 2,
      widgetSizeH: 1,
      pinnedAt: new Date().toISOString(),
    };
    pins.push(newPin);
    localStorage.setItem('tmes-pinned-reports', JSON.stringify(pins));
    return newPin;
  },
  removePin: async (reportId: string) => {
    const stored = localStorage.getItem('tmes-pinned-reports');
    const pins: PinnedReport[] = stored ? JSON.parse(stored) : [];
    const filtered = pins.filter(p => p.reportId !== reportId);
    localStorage.setItem('tmes-pinned-reports', JSON.stringify(filtered));
  },
  updateLayout: async (pins: PinnedReport[]) => {
    localStorage.setItem('tmes-pinned-reports', JSON.stringify(pins));
  },
};

// Replace mockAPI with actual API when backend is ready
const api = mockAPI;

export function usePinnedReports() {
  const [pinnedReports, setPinnedReports] = useState<PinnedReport[]>([]);
  const [isLoading, setIsLoading] = useState(true);

  // Fetch pinned reports on mount
  useEffect(() => {
    api.fetchPinned()
      .then(setPinnedReports)
      .finally(() => setIsLoading(false));
  }, []);

  const isPinned = useCallback((reportId: string) => {
    return pinnedReports.some(p => p.reportId === reportId);
  }, [pinnedReports]);

  const togglePin = useCallback(async (reportId: string) => {
    if (isPinned(reportId)) {
      await api.removePin(reportId);
      setPinnedReports(prev => prev.filter(p => p.reportId !== reportId));
    } else {
      const newPin = await api.addPin(reportId);
      setPinnedReports(prev => [...prev, newPin]);
    }
  }, [isPinned]);

  const updateLayout = useCallback(async (updatedPins: PinnedReport[]) => {
    await api.updateLayout(updatedPins);
    setPinnedReports(updatedPins);
  }, []);

  // Get full report definitions for pinned items
  const pinnedReportDefinitions = pinnedReports
    .map(pin => {
      const report = getReportById(pin.reportId);
      return report ? { ...report, pin } : null;
    })
    .filter((r): r is ReportDefinition & { pin: PinnedReport } => r !== null);

  return {
    pinnedReports,
    pinnedReportDefinitions,
    isLoading,
    isPinned,
    togglePin,
    updateLayout,
  };
}
