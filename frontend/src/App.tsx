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
import RoleManagement from "./pages/RoleManagement"; // Import RoleManagement
import SignIn from "./pages/auth/SignIn";
import SignUp from "./pages/auth/SignUp";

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

// Master Pages
import LoomMasterPage from "./pages/masters/LoomMasterPage";
import SortMasterPage from "./pages/masters/SortMasterPage";
import ShiftMasterPage from "./pages/masters/ShiftMasterPage";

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
            <Route path="/signup" element={<SignUp />} />

            {/* Protected Routes */}
            <Route element={<ProtectedRoute />}>
              <Route element={<MainLayout />}>
                <Route path="/reports" element={<Reports />} />
                <Route path="/users" element={<UserManagement />} />
                <Route path="/roles" element={<RoleManagement />} />
                <Route path="/" element={<Dashboard />} />
                <Route path="/reports/monthly-loom" element={<MonthlyLoomReport />} />
                <Route path="/reports/group-wise" element={<GroupWiseReport />} />
                <Route path="/reports/e-shed-jacquard" element={<EShedJacquardReport />} />
                <Route path="/reports/knotting-gaitting" element={<KnottingGaittingReport />} />
                <Route path="/reports/machine-wise" element={<MachineWiseReport />} />
                <Route path="/reports/detentions" element={<DetentionReport />} />
                <Route path="/reports/sort-production" element={<SortProductionReport />} />
                <Route path="/reports/averages" element={<AverageReportsPage />} />
                <Route path="/reports/reed-space" element={<ReedSpaceReportsPage />} />
                <Route path="/reports/summary" element={<SummaryReportsPage />} />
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
                <Route path="/import" element={<ImportPage />} />
                <Route path="/masters/loom" element={<LoomMasterPage />} />
                <Route path="/masters/sort" element={<SortMasterPage />} />
                <Route path="/masters/shift" element={<ShiftMasterPage />} />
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
