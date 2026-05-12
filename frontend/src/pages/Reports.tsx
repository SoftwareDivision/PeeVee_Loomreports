import { useNavigate } from "react-router-dom";
import { motion } from "framer-motion";
import {
    LayoutDashboard,
    Factory,
    Timer,
    Upload,
    Package,
    Cpu,
    Link2,
    Users,
    Gauge,
    Calculator,
    Ruler,
    Scale,
    Maximize2,
    ListOrdered,
    TrendingUp,
    Layers,
    Settings2,
    Minimize2,
    AlignHorizontalDistributeCenter,
    Hash,
    FileCode,
    FileSpreadsheet,
    Grid3x3,
    Frame,
    ToggleLeft,
    Tag,
    BarChart2,
    BarChart3,
    Activity,
    RefreshCw,
    Pin,
    PinOff,
    Lock,
    ArrowLeft,
    Trash2,
} from "lucide-react";

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import { Button } from "@/components/ui/button";
import { usePinnedReportsContext } from "@/contexts/PinnedReportsContext";
import {
    CORE_REPORTS,
    AVERAGE_REPORTS,
    REED_SPACE_REPORTS,
    COUNT_LOOM_REPORTS,
    SUMMARY_REPORTS,
    CATEGORY_LABELS,
    ReportDefinition,
} from "@/types/reports";
import { toast } from "sonner";
import { useAuth } from "@/hooks/useAuth";

// Icon mapping
const iconMap: Record<string, any> = {
    LayoutDashboard, Factory, Timer, Upload, Package, Cpu, Link2, Users, Gauge,
    Calculator, Ruler, Scale, Maximize2, ListOrdered, TrendingUp, Layers,
    Settings2, Minimize2, AlignHorizontalDistributeCenter, Hash, FileCode,
    FileSpreadsheet, Grid3x3, Frame, ToggleLeft, Tag, BarChart2, BarChart3,
    Activity, RefreshCw, Trash2
};

const getIcon = (iconName: string) => iconMap[iconName] || Package;

export default function Reports() {
    const navigate = useNavigate();
    const { isPinned, togglePin, pinnedReportDefinitions } = usePinnedReportsContext();
    const { canAccessReport } = useAuth();

    const handlePinClick = async (e: React.MouseEvent, reportId: string) => {
        e.stopPropagation(); // Prevent card navigation
        try {
            await togglePin(reportId);
            toast.success(isPinned(reportId) ? "Report unpinned" : "Report pinned");
        } catch (error) {
            toast.error("Failed to update pin status");
        }
    };

    const renderReportCard = (report: ReportDefinition) => {
        const Icon = getIcon(report.icon);
        const pinned = isPinned(report.id);
        const allowed = canAccessReport(report.requiredPermission);

        return (
            <motion.div
                key={report.id}
                whileHover={allowed ? { y: -5 } : undefined}
                transition={{ type: "spring", stiffness: 300 }}
            >
                <Card
                    className={`h-full transition-all border-border/50 bg-card/50 backdrop-blur-sm group relative ${pinned ? 'ring-2 ring-primary/20' : ''
                        } ${allowed
                            ? 'cursor-pointer hover:shadow-lg'
                            : 'opacity-60 cursor-not-allowed'
                        }`}
                    onClick={() => {
                        if (allowed) navigate(report.href);
                    }}
                >
                    {/* Lock badge for unauthorized cards */}
                    {!allowed && (
                        <div className="absolute top-2 right-2 z-10 flex items-center gap-1 bg-muted/80 backdrop-blur-sm rounded-full px-2 py-1">
                            <Lock className="h-3 w-3 text-muted-foreground" />
                            <span className="text-[10px] font-medium text-muted-foreground">Locked</span>
                        </div>
                    )}
                    {/* Pin button - only show for allowed cards */}
                    {allowed && (
                        <Button
                            variant="ghost"
                            size="icon"
                            className={`absolute top-2 right-2 h-8 w-8 z-10 opacity-0 group-hover:opacity-100 transition-opacity ${pinned ? 'opacity-100 text-primary' : 'text-muted-foreground'
                                }`}
                            onClick={(e) => handlePinClick(e, report.id)}
                        >
                            {pinned ? (
                                <Pin className="h-4 w-4 fill-current" />
                            ) : (
                                <PinOff className="h-4 w-4" />
                            )}
                        </Button>
                    )}
                    <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-2">
                        <div className={`h-10 w-10 rounded-lg flex items-center justify-center transition-colors ${!allowed
                            ? 'bg-muted text-muted-foreground'
                            : pinned
                                ? 'bg-primary/20 text-primary'
                                : 'bg-primary/10 text-primary group-hover:bg-primary group-hover:text-primary-foreground'
                            }`}>
                            <Icon className="h-6 w-6" />
                        </div>
                        <CardTitle className="text-base font-medium leading-normal">
                            {report.shortTitle}
                        </CardTitle>
                    </CardHeader>
                    <CardContent>
                        <CardDescription className="text-sm line-clamp-2">
                            {report.title}
                        </CardDescription>
                    </CardContent>
                </Card>
            </motion.div>
        );
    };

    const renderCategory = (title: string, reports: ReportDefinition[]) => (
        <div className="mb-8 last:mb-0">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-foreground/80">
                {title}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {reports.map(renderReportCard)}
            </div>
        </div>
    );

    return (
        <div className="container mx-auto p-6 space-y-8 animate-in fade-in duration-500">
            <div className="flex items-center gap-4">
                <Button variant="ghost" size="icon" onClick={() => window.history.back()}>
                    <ArrowLeft className="h-6 w-6" />
                </Button>
                <div className="flex flex-col gap-2">
                    <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
                    <p className="text-muted-foreground">
                        Access all production, performance, and summary reports. Pin your frequently used reports for quick access.
                    </p>
                </div>
            </div>

            {/* Pinned Reports Section */}
            {pinnedReportDefinitions.length > 0 && (
                <div className="mb-8">
                    <div className="flex items-center gap-2 mb-4">
                        <Pin className="h-5 w-5 text-primary fill-current" />
                        <h2 className="text-xl font-bold text-foreground/80">
                            Pinned Reports
                        </h2>
                        <span className="text-sm text-muted-foreground">
                            ({pinnedReportDefinitions.length})
                        </span>
                    </div>
                    <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                        {pinnedReportDefinitions.map(renderReportCard)}
                    </div>
                </div>
            )}

            {/* All Reports by Category */}
            {renderCategory(CATEGORY_LABELS['core'], CORE_REPORTS)}
            {renderCategory(CATEGORY_LABELS['averages'], AVERAGE_REPORTS)}
            {renderCategory(CATEGORY_LABELS['reed-space'], REED_SPACE_REPORTS)}
            {renderCategory(CATEGORY_LABELS['count-loom'], COUNT_LOOM_REPORTS)}
            {renderCategory(CATEGORY_LABELS['summary'], SUMMARY_REPORTS)}
        </div>
    );
}
