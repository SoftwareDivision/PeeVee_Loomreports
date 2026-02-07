import { useState } from 'react';
import { NavLink, useLocation } from 'react-router-dom';
import { motion, AnimatePresence } from 'framer-motion';
import {
  LayoutDashboard,
  Factory,
  Timer,
  Upload,
  ChevronLeft,
  ChevronRight,
  ChevronDown,
  Menu,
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
  Pin,
  Layers,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';
import {
  CORE_REPORTS,
  AVERAGE_REPORTS,
  REED_SPACE_REPORTS,
  COUNT_LOOM_REPORTS,
  SUMMARY_REPORTS,
  CATEGORY_LABELS,
  type ReportCategory,
  type ReportDefinition,
} from '@/types/reports';

// Icon mapping
const iconMap: Record<string, React.ElementType> = {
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
};

const getIcon = (iconName: string): React.ElementType => {
  return iconMap[iconName] || Package;
};

interface CategoryGroupProps {
  category: ReportCategory;
  reports: ReportDefinition[];
  collapsed: boolean;
  onNavigate?: () => void;
}

function CategoryGroup({ category, reports, collapsed, onNavigate }: CategoryGroupProps) {
  const [isOpen, setIsOpen] = useState(category === 'core');
  const location = useLocation();

  // Unique parent href for combined report pages
  const getParentHref = (report: ReportDefinition) => {
    return report.href.split('?')[0];
  };

  const isActiveCategory = reports.some(r => 
    location.pathname === getParentHref(r)
  );

  if (collapsed) {
    // In collapsed mode, show only icons in a row for first 3 reports
    return (
      <div className="flex flex-col gap-1 px-2">
        {reports.slice(0, 3).map((report) => {
          const Icon = getIcon(report.icon);
          const isActive = location.pathname === getParentHref(report);
          return (
            <NavLink
              key={report.id}
              to={report.href}
              onClick={onNavigate}
              className={cn(
                'flex items-center justify-center p-2 rounded-lg transition-colors',
                isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
              )}
              title={report.title}
            >
              <Icon className="h-4 w-4" />
            </NavLink>
          );
        })}
      </div>
    );
  }

  return (
    <div className="mb-2">
      <button
        onClick={() => setIsOpen(!isOpen)}
        className={cn(
          'w-full flex items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wider',
          'text-muted-foreground hover:text-foreground transition-colors',
          isActiveCategory && 'text-primary'
        )}
      >
        <span>{CATEGORY_LABELS[category]}</span>
        <ChevronDown className={cn('h-3 w-3 transition-transform', isOpen && 'rotate-180')} />
      </button>
      
      <AnimatePresence initial={false}>
        {isOpen && (
          <motion.div
            initial={{ height: 0, opacity: 0 }}
            animate={{ height: 'auto', opacity: 1 }}
            exit={{ height: 0, opacity: 0 }}
            transition={{ duration: 0.2 }}
            className="overflow-hidden"
          >
            <div className="space-y-0.5 px-2">
              {reports.map((report) => {
                const Icon = getIcon(report.icon);
                const isActive = location.pathname === getParentHref(report);
                
                return (
                  <NavLink
                    key={report.id}
                    to={report.href}
                    onClick={onNavigate}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors',
                      isActive 
                        ? 'bg-primary text-primary-foreground' 
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate">{report.shortTitle}</span>
                  </NavLink>
                );
              })}
            </div>
          </motion.div>
        )}
      </AnimatePresence>
    </div>
  );
}

interface SidebarProps {
  className?: string;
}

export function Sidebar({ className }: SidebarProps) {
  const [collapsed, setCollapsed] = useState(false);
  const [mobileOpen, setMobileOpen] = useState(false);
  const location = useLocation();
  const { pinnedReportDefinitions } = usePinnedReportsContext();

  const sidebarContent = (
    <nav className="flex flex-col gap-1 py-2 overflow-y-auto flex-1">
      {/* Dashboard Link */}
      <div className="px-2 mb-2">
        <NavLink
          to="/"
          onClick={() => setMobileOpen(false)}
          className={cn(
            'nav-link',
            location.pathname === '/' && 'active'
          )}
        >
          <LayoutDashboard className="h-5 w-5 flex-shrink-0" />
          {!collapsed && <span>Dashboard</span>}
        </NavLink>
      </div>

      {/* Pinned Reports - Only show if there are pinned items */}
      {pinnedReportDefinitions.length > 0 && (
        <div className="mb-2">
          {!collapsed && (
            <div className="px-4 py-2 text-xs font-semibold uppercase tracking-wider text-primary flex items-center gap-1">
              <Pin className="h-3 w-3" />
              <span>Pinned</span>
            </div>
          )}
          <div className="px-2 space-y-0.5">
            {pinnedReportDefinitions.map((report) => {
              const Icon = getIcon(report.icon);
              const parentHref = report.href.split('?')[0];
              const isActive = location.pathname === parentHref;
              
              return (
                <NavLink
                  key={report.id}
                  to={report.href}
                  onClick={() => setMobileOpen(false)}
                  className={cn(
                    'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors',
                    isActive 
                      ? 'bg-primary text-primary-foreground' 
                      : 'text-foreground hover:bg-accent'
                  )}
                >
                  <Icon className="h-4 w-4 flex-shrink-0" />
                  {!collapsed && <span className="truncate">{report.shortTitle}</span>}
                </NavLink>
              );
            })}
          </div>
          {!collapsed && <div className="mx-4 my-2 border-t border-border/50" />}
        </div>
      )}

      {/* Report Categories */}
      <CategoryGroup 
        category="core" 
        reports={CORE_REPORTS} 
        collapsed={collapsed}
        onNavigate={() => setMobileOpen(false)}
      />
      <CategoryGroup 
        category="averages" 
        reports={[{ 
          id: 'averages-all', 
          title: 'Average Reports', 
          shortTitle: 'Averages', 
          href: '/reports/averages', 
          icon: 'Calculator', 
          category: 'averages' 
        }]} 
        collapsed={collapsed}
        onNavigate={() => setMobileOpen(false)}
      />
      <CategoryGroup 
        category="reed-space" 
        reports={[{ 
          id: 'reed-space-all', 
          title: 'Reed Space Reports', 
          shortTitle: 'Reed Space', 
          href: '/reports/reed-space', 
          icon: 'Maximize2', 
          category: 'reed-space' 
        }]} 
        collapsed={collapsed}
        onNavigate={() => setMobileOpen(false)}
      />
      <CategoryGroup 
        category="count-loom" 
        reports={COUNT_LOOM_REPORTS} 
        collapsed={collapsed}
        onNavigate={() => setMobileOpen(false)}
      />
      <CategoryGroup 
        category="summary" 
        reports={[{ 
          id: 'summary-all', 
          title: 'Summary Reports', 
          shortTitle: 'Summary', 
          href: '/reports/summary', 
          icon: 'TrendingUp', 
          category: 'summary' 
        }]} 
        collapsed={collapsed}
        onNavigate={() => setMobileOpen(false)}
      />

      {/* Import Data */}
      <div className="px-2 mt-2 pt-2 border-t border-border/50">
        <NavLink
          to="/import"
          onClick={() => setMobileOpen(false)}
          className={cn(
            'nav-link',
            location.pathname === '/import' && 'active'
          )}
        >
          <Upload className="h-5 w-5 flex-shrink-0" />
          {!collapsed && <span>Import Data</span>}
        </NavLink>
      </div>
    </nav>
  );

  return (
    <>
      {/* Mobile Menu Button */}
      <Button
        variant="ghost"
        size="icon"
        className="fixed top-4 left-4 z-50 lg:hidden"
        onClick={() => setMobileOpen(!mobileOpen)}
      >
        <Menu className="h-6 w-6" />
      </Button>

      {/* Mobile Overlay */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.div
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            exit={{ opacity: 0 }}
            className="fixed inset-0 bg-black/20 backdrop-blur-sm z-40 lg:hidden"
            onClick={() => setMobileOpen(false)}
          />
        )}
      </AnimatePresence>

      {/* Mobile Sidebar */}
      <AnimatePresence>
        {mobileOpen && (
          <motion.aside
            initial={{ x: -300 }}
            animate={{ x: 0 }}
            exit={{ x: -300 }}
            transition={{ type: 'spring', damping: 25, stiffness: 300 }}
            className="fixed left-0 top-0 h-full w-[300px] z-50 glass-sidebar lg:hidden flex flex-col"
          >
            <div className="flex items-center gap-3 p-6 border-b border-border/50">
              <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center">
                <Factory className="h-6 w-6 text-primary-foreground" />
              </div>
              <div>
                <h1 className="font-bold text-foreground">TextileMES</h1>
                <p className="text-xs text-muted-foreground">Manufacturing Execution</p>
              </div>
            </div>
            {sidebarContent}
          </motion.aside>
        )}
      </AnimatePresence>

      {/* Desktop Sidebar */}
      <motion.aside
        initial={false}
        animate={{ width: collapsed ? 80 : 280 }}
        transition={{ type: 'spring', damping: 25, stiffness: 300 }}
        className={cn(
          'hidden lg:flex flex-col h-screen glass-sidebar sticky top-0',
          className
        )}
      >
        {/* Logo */}
        <div className="flex items-center gap-3 p-4 border-b border-border/50">
          <div className="h-10 w-10 rounded-xl bg-primary flex items-center justify-center flex-shrink-0">
            <Factory className="h-6 w-6 text-primary-foreground" />
          </div>
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <h1 className="font-bold text-foreground whitespace-nowrap">TextileMES</h1>
                <p className="text-xs text-muted-foreground whitespace-nowrap">Manufacturing Execution</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto">
          {sidebarContent}
        </div>

        {/* Collapse Toggle */}
        <div className="p-4 border-t border-border/50">
          <Button
            variant="ghost"
            size="sm"
            className="w-full justify-center"
            onClick={() => setCollapsed(!collapsed)}
          >
            {collapsed ? (
              <ChevronRight className="h-4 w-4" />
            ) : (
              <>
                <ChevronLeft className="h-4 w-4 mr-2" />
                <span>Collapse</span>
              </>
            )}
          </Button>
        </div>
      </motion.aside>
    </>
  );
}
