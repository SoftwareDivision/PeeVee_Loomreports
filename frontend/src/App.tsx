import { Toaster } from "@/components/ui/toaster";
import { Toaster as Sonner } from "@/components/ui/sonner";
import { TooltipProvider } from "@/components/ui/tooltip";
import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { BrowserRouter, Routes, Route, Navigate } from "react-router-dom";
import { MainLayout } from "@/components/layout/MainLayout";
import { ProtectedRoute } from "@/components/auth/ProtectedRoute";
import { PinnedReportsProvider } from "@/contexts/PinnedReportsContext";

// Pages
import Dashboard from "./pages/Dashboard";
import ImportPage from "./pages/ImportPage";
import NotFound from "./pages/NotFound";
import Reports from "./pages/Reports";
import UserManagement from "./pages/UserManagement";
import RoleManagement from "./pages/RoleManagement";
import SignIn from "./pages/auth/SignIn";

// Core Reports
import MonthlyLoomReport from "./pages/reports/MonthlyLoomReport";
import GroupWiseReport from "./pages/reports/GroupWiseReport";
import EShedJacquardReport from "./pages/reports/EShedJacquardReport";
import KnottingGaittingReport from "./pages/reports/KnottingGaittingReport";
import MachineWiseReport from "./pages/reports/MachineWiseReport";
import DetentionReport from "./pages/reports/DetentionReport";
import SortProductionReport from "./pages/reports/SortProductionReport";
import SortWiseProductionReport from "./pages/reports/SortWiseProductionReport";
import ShiftWiseRPMReport from "./pages/reports/ShiftWiseRPMReport";
import ShiftWiseReport from "./pages/reports/ShiftWiseReport";
import TestingGroupWiseReport from "./pages/reports/TestingGroupWiseReport";
import TestingEShedJacquardReport from "./pages/reports/TestingEShedJacquardReport";

// Combined Report Pages
import AverageReportsPage from "./pages/reports/AverageReportsPage";
import ReedSpaceReportsPage from "./pages/reports/ReedSpaceReportsPage";
import SummaryReportsPage from "./pages/reports/SummaryReportsPage";
import ShedWiseSummaryReport from "./pages/reports/ShedWiseSummaryReport";

// Count & Loom, Technical, Loom Details
import CountReportsPage from "./pages/reports/CountReportsPage";
import TechnicalReports from "./pages/reports/TechnicalReports";
import TechnicalAverageReportsPage from "./pages/reports/TechnicalAverageReportsPage";
import LoomDetailsReportPage from "./pages/reports/LoomDetailsReportPage";

// Individual Report Pages
import SortRPMReport from "./pages/reports/SortRPMReport";
import MajorDetentionsReport from "./pages/reports/MajorDetentionsReport";
import ShiftEfficiencyReport from "./pages/reports/ShiftEfficiencyReport";
import PrintReportsPage from "./pages/reports/PrintReportsPage";

// Placeholder for routes with no dedicated page yet
import PlaceholderReport from "./pages/reports/PlaceholderReport";

// PPC Data Pages
import PpcReedMasterPage    from "./pages/reports/PpcReedMasterPage";
import PpcYarnMasterPage    from "./pages/reports/PpcYarnMasterPage";
import PpcDailyReportPage   from "./pages/reports/PpcDailyReportPage";
import PpcLoomStatusPage    from "./pages/reports/PpcLoomStatusPage";
import PpcAvgReedSpacePage from "./pages/reports/PpcAvgReedSpacePage";
import PpcAdvicesPage from "./pages/reports/PpcAdvicesPage";
import PpcYarnRequirementPage from "./pages/reports/PpcYarnRequirementPage";
import PpcWeftRequirementPage from "./pages/reports/PpcWeftRequirementPage";
import PpcManufacturingAdvicePage from "./pages/reports/PpcManufacturingAdvicePage";

// Master Pages
import LoomMasterPage from "./pages/masters/LoomMasterPage";
import SortMasterPage from "./pages/masters/SortMasterPage";
import ShiftMasterPage from "./pages/masters/ShiftMasterPage";
import FormulaMasterPage from "./pages/FormulaMaster";
import LoomStatusReport from "./pages/reports/LoomStatusReport";
import IsoNumberMasterPage from "./pages/masters/IsoNumberMasterPage";
import Profile from "./pages/Profile";
import Settings from "./pages/Settings";
import UserLogsPage from "./pages/UserLogsPage";

const queryClient = new QueryClient();

const App = () => (
  <QueryClientProvider client={queryClient}>
    <TooltipProvider>
      <PinnedReportsProvider>
        <Toaster />
        <Sonner position="top-right" />
        <BrowserRouter>
          <Routes>
            {/* Public Auth Routes */}
            <Route path="/signin" element={<SignIn />} />

            {/* Protected Routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route path="/" element={<Dashboard />} />
                <Route path="/reports" element={<Reports />} />
                <Route path="/reports/print" element={<PrintReportsPage />} />
                <Route path="/users" element={<UserManagement />} />
                <Route path="/roles" element={<RoleManagement />} />
                <Route path="/profile" element={<Profile />} />
                <Route path="/settings" element={<Settings />} />
                <Route path="/user-logs" element={<UserLogsPage />} />

                {/* Core Reports */}
                <Route path="/reports/monthly-loom" element={<MonthlyLoomReport />} />
                <Route path="/reports/group-wise" element={<GroupWiseReport />} />
                <Route path="/reports/testing-group-wise" element={<TestingGroupWiseReport />} />
                <Route path="/reports/testing-eshed-jacquard" element={<TestingEShedJacquardReport />} />
                <Route path="/reports/shift-wise" element={<ShiftWiseReport />} />
                <Route path="/reports/e-shed-jacquard" element={<EShedJacquardReport />} />
                <Route path="/reports/knotting-gaitting" element={<KnottingGaittingReport />} />
                <Route path="/reports/machine-wise" element={<MachineWiseReport />} />
                <Route path="/reports/detentions" element={<DetentionReport />} />
                <Route path="/reports/sort-production" element={<SortProductionReport />} />
                <Route path="/reports/sort-wise-production" element={<SortWiseProductionReport />} />
                <Route path="/reports/shift-wise-rpm" element={<ShiftWiseRPMReport />} />
                <Route path="/reports/sort-rpm" element={<SortRPMReport />} />
                <Route path="/reports/major-detentions" element={<MajorDetentionsReport />} />
                <Route path="/reports/shift-efficiency" element={<ShiftEfficiencyReport />} />

                {/* Average Reports */}
                <Route path="/reports/averages" element={<AverageReportsPage />} />

                {/* Reed Space Reports */}
                <Route path="/reports/reed-space" element={<ReedSpaceReportsPage />} />

                {/* Summary Reports */}
                <Route path="/reports/summary" element={<SummaryReportsPage />} />

                {/* Count & Loom Reports */}
                <Route path="/reports/weft-count-wise" element={<CountReportsPage />} />
                <Route path="/reports/weft-loom-number" element={<CountReportsPage />} />
                <Route path="/reports/loom-program" element={<LoomDetailsReportPage />} />

                {/* Technical Reports */}
                <Route path="/reports/technical" element={<TechnicalReports />} />
                <Route path="/reports/sort-summary" element={<TechnicalReports />} />
                <Route path="/reports/loom-type" element={<TechnicalReports />} />
                <Route path="/reports/weave-wise" element={<TechnicalReports />} />
                <Route path="/reports/frame-wise" element={<TechnicalReports />} />
                <Route path="/reports/ags-details" element={<TechnicalReports />} />
                <Route path="/reports/name-selvedge" element={<TechnicalReports />} />

                {/* Technical Average Reports */}
                <Route path="/reports/avg-epi" element={<TechnicalAverageReportsPage />} />
                <Route path="/reports/avg-ppi" element={<TechnicalAverageReportsPage />} />
                <Route path="/reports/avg-reed-count" element={<TechnicalAverageReportsPage />} />

                {/* Shed-wise Summary Report */}
                <Route path="/reports/shed-wise-summary" element={<ShedWiseSummaryReport />} />

                {/* PPC Data Routes */}
                <Route path="/reports/ppc-advices" element={<PpcAdvicesPage />} />
                <Route path="/reports/ppc-yarn-requirement" element={<PpcYarnRequirementPage />} />
                <Route path="/reports/ppc-weft-requirement" element={<PpcWeftRequirementPage />} />
                <Route path="/reports/ppc-manufacturing-advice" element={<PpcManufacturingAdvicePage />} />
                <Route path="/reports/ppc-daily-report"  element={<PpcDailyReportPage />} />
                <Route path="/reports/ppc-reed-master"   element={<PpcReedMasterPage />} />
                <Route path="/reports/ppc-yarn-master"   element={<PpcYarnMasterPage />} />
                <Route path="/reports/ppc-loom-status"   element={<PpcLoomStatusPage />} />
                <Route path="/reports/ppc-avg-reed-space" element={<PpcAvgReedSpacePage />} />

                {/* Import & Masters */}
                <Route path="/import" element={<ImportPage />} />
                <Route path="/masters/loom" element={<LoomMasterPage />} />
                <Route path="/masters/sort" element={<SortMasterPage />} />
                <Route path="/masters/shift" element={<ShiftMasterPage />} />
                <Route path="/masters/formula" element={<FormulaMasterPage />} />
                <Route path="/masters/loomstatus" element={<LoomStatusReport />} />
                <Route path="/masters/iso-number" element={<IsoNumberMasterPage />} />
                <Route path="*" element={<NotFound />} />
              </Route>
            </Route>
            <Route path="*" element={<Navigate to="/signin" replace />} />
          </Routes>
        </BrowserRouter>
      </PinnedReportsProvider>
    </TooltipProvider>
  </QueryClientProvider>
);

export default App;
