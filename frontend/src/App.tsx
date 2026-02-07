import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { PinnedReportsProvider } from "@/contexts/PinnedReportsContext";

// Pages
import Dashboard from "./pages/Dashboard";
import ImportPage from "./pages/ImportPage";
import NotFound from "./pages/NotFound";

// Core Reports
import MonthlyLoomReport from "./pages/reports/MonthlyLoomReport";
import GroupWiseReport from "./pages/reports/GroupWiseReport";
import EShedJacquardReport from "./pages/reports/EShedJacquardReport";
import KnottingGaittingReport from "./pages/reports/KnottingGaittingReport";
import MachineWiseReport from "./pages/reports/MachineWiseReport";
import DetentionReport from "./pages/reports/DetentionReport";
import SortProductionReport from "./pages/reports/SortProductionReport";

// Combined Report Pages
import AverageReportsPage from "./pages/reports/AverageReportsPage";
import ReedSpaceReportsPage from "./pages/reports/ReedSpaceReportsPage";
import SummaryReportsPage from "./pages/reports/SummaryReportsPage";

// Placeholder for other reports
import PlaceholderReport from "./pages/reports/PlaceholderReport";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <PinnedReportsProvider>
        <Toaster />
        <Sonner position="top-right" />
        <BrowserRouter>
          <MainLayout>
            <Routes>
              {/* Dashboard */}
              <Route path="/" element={<Dashboard />} />
              
              {/* Core Reports */}
              <Route path="/reports/monthly-loom" element={<MonthlyLoomReport />} />
              <Route path="/reports/group-wise" element={<GroupWiseReport />} />
              <Route path="/reports/e-shed-jacquard" element={<EShedJacquardReport />} />
              <Route path="/reports/knotting-gaitting" element={<KnottingGaittingReport />} />
              <Route path="/reports/machine-wise" element={<MachineWiseReport />} />
              <Route path="/reports/detentions" element={<DetentionReport />} />
              <Route path="/reports/sort-production" element={<SortProductionReport />} />
              
              {/* Combined Report Pages */}
              <Route path="/reports/averages" element={<AverageReportsPage />} />
              <Route path="/reports/reed-space" element={<ReedSpaceReportsPage />} />
              <Route path="/reports/summary" element={<SummaryReportsPage />} />
              
              {/* Count & Loom Detail Reports - Placeholders */}
              <Route path="/reports/weft-count-wise" element={<PlaceholderReport title="Weft Count Wise Report" />} />
              <Route path="/reports/weft-loom-number" element={<PlaceholderReport title="Weft Count Wise Loom Number" />} />
              <Route path="/reports/loom-program" element={<PlaceholderReport title="Loom Program" />} />
              <Route path="/reports/sort-summary" element={<PlaceholderReport title="Sort Wise Summary" />} />
              <Route path="/reports/loom-type" element={<PlaceholderReport title="Loom Type Wise Details" />} />
              <Route path="/reports/weave-wise" element={<PlaceholderReport title="Weave Wise Loom Details" />} />
              <Route path="/reports/frame-wise" element={<PlaceholderReport title="Frame Wise Loom Details" />} />
              <Route path="/reports/ags-details" element={<PlaceholderReport title="AGS Loom Details" />} />
              <Route path="/reports/name-selvedge" element={<PlaceholderReport title="Name Selvedge Loom Details" />} />
              <Route path="/reports/avg-epi" element={<PlaceholderReport title="Average EPI" />} />
              <Route path="/reports/avg-ppi" element={<PlaceholderReport title="Average PPI" />} />
              <Route path="/reports/avg-reed-count" element={<PlaceholderReport title="Average Reed Count" />} />
              
              {/* Import */}
              <Route path="/import" element={<ImportPage />} />
              
              {/* 404 */}
              <Route path="*" element={<NotFound />} />
            </Routes>
          </MainLayout>
        </BrowserRouter>
      </PinnedReportsProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
