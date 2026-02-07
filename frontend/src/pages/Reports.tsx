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
} from "lucide-react";

import { Card, CardHeader, CardTitle, CardDescription, CardContent } from "@/components/ui/card";
import {
    CORE_REPORTS,
    AVERAGE_REPORTS,
    REED_SPACE_REPORTS,
    COUNT_LOOM_REPORTS,
    SUMMARY_REPORTS,
    CATEGORY_LABELS,
    ReportDefinition,
} from "@/types/reports";

// Icon mapping
const iconMap: Record<string, any> = {
    LayoutDashboard, Factory, Timer, Upload, Package, Cpu, Link2, Users, Gauge,
    Calculator, Ruler, Scale, Maximize2, ListOrdered, TrendingUp, Layers,
    Settings2, Minimize2, AlignHorizontalDistributeCenter, Hash, FileCode,
    FileSpreadsheet, Grid3x3, Frame, ToggleLeft, Tag, BarChart2, BarChart3,
    Activity, RefreshCw
};

const getIcon = (iconName: string) => iconMap[iconName] || Package;

export default function Reports() {
    const navigate = useNavigate();

    const renderCategory = (title: string, reports: ReportDefinition[]) => (
        <div className="mb-8 last:mb-0">
            <h2 className="text-xl font-bold mb-4 flex items-center gap-2 text-foreground/80">
                {title}
            </h2>
            <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 xl:grid-cols-4 gap-4">
                {reports.map((report) => {
                    const Icon = getIcon(report.icon);
                    return (
                        <motion.div
                            key={report.id}
                            whileHover={{ y: -5 }}
                            transition={{ type: "spring", stiffness: 300 }}
                        >
                            <Card
                                className="h-full cursor-pointer hover:shadow-lg transition-all border-border/50 bg-card/50 backdrop-blur-sm group"
                                onClick={() => navigate(report.href)}
                            >
                                <CardHeader className="flex flex-row items-center gap-4 space-y-0 pb-2">
                                    <div className="h-10 w-10 rounded-lg bg-primary/10 flex items-center justify-center text-primary group-hover:bg-primary group-hover:text-primary-foreground transition-colors">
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
                })}
            </div>
        </div>
    );

    return (
        <div className="container mx-auto p-6 space-y-8 animate-in fade-in duration-500">
            <div className="flex flex-col gap-2">
                <h1 className="text-3xl font-bold tracking-tight">Reports</h1>
                <p className="text-muted-foreground">
                    Access all production, performance, and summary reports.
                </p>
            </div>

            {renderCategory(CATEGORY_LABELS['core'], CORE_REPORTS)}
            {renderCategory(CATEGORY_LABELS['averages'], AVERAGE_REPORTS)}
            {renderCategory(CATEGORY_LABELS['reed-space'], REED_SPACE_REPORTS)}
            {renderCategory(CATEGORY_LABELS['count-loom'], COUNT_LOOM_REPORTS)}
            {renderCategory(CATEGORY_LABELS['summary'], SUMMARY_REPORTS)}
        </div>
    );
}
