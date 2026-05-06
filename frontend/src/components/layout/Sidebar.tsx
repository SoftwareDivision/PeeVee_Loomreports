import { useState, useEffect } from 'react';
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
  Shield,
  Gauge,
  Calculator,
  Ruler,
  Scale,
  Maximize2,
  ListOrdered,
  TrendingUp,
  Pin,
  Layers,
  FileSpreadsheet,
  LogOut,
  Lock,
  ClipboardList,
  Printer,
  Database,
  BookOpen,
  Activity,
  Settings,
} from 'lucide-react';
import { cn } from '@/lib/utils';
import { Button } from '@/components/ui/button';
import { usePinnedReportsContext } from '@/contexts/PinnedReportsContext';
import { useAuth } from '@/hooks/useAuth';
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
  const { canAccessReport } = useAuth();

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
          const isAllowed = canAccessReport(report.requiredPermission);

          return (
            <div key={report.id} className="relative group">
              <NavLink
                to={isAllowed ? report.href : '#'}
                onClick={(e) => {
                  if (!isAllowed) {
                    e.preventDefault();
                    return;
                  }
                  onNavigate?.();
                }}
                className={cn(
                  'flex items-center justify-center p-2 rounded-lg transition-colors',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent',
                  !isAllowed && 'opacity-50 cursor-not-allowed hover:bg-transparent'
                )}
                title={report.title}
              >
                <Icon className="h-4 w-4" />
                {!isAllowed && (
                  <div className="absolute -top-1 -right-1 bg-background rounded-full p-0.5 shadow-sm border">
                    <Lock className="h-2.5 w-2.5 text-muted-foreground" />
                  </div>
                )}
              </NavLink>
            </div>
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
                const isAllowed = canAccessReport(report.requiredPermission);

                return (
                  <NavLink
                    key={report.id}
                    to={isAllowed ? report.href : '#'}
                    onClick={(e) => {
                      if (!isAllowed) {
                        e.preventDefault();
                        return;
                      }
                      onNavigate?.();
                    }}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors group relative',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                      !isAllowed && 'opacity-60 cursor-not-allowed hover:bg-transparent hover:text-muted-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate flex-1">{report.shortTitle}</span>
                    {!isAllowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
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

const PPC_LINKS = [
  { to: '/reports/ppc-advices', label: 'Advices', icon: FileSpreadsheet },
  { to: '/reports/ppc-yarn-requirement', label: 'Yarn Requirement', icon: Layers },
  { to: '/reports/ppc-weft-requirement', label: 'Weft Requirement', icon: Activity },
  { to: '/reports/ppc-loom-status',  label: 'Loom Status',  icon: Activity },
  { to: '/reports/ppc-avg-reed-space', label: 'Reed Space %', icon: Ruler },
  { to: '/reports/ppc-daily-report', label: 'Daily Report', icon: FileSpreadsheet },
  { to: '/reports/ppc-reed-master',  label: 'Reed Master',  icon: BookOpen },
  { to: '/reports/ppc-yarn-master',  label: 'Yarn Master',  icon: Layers },
];

function PpcDataGroup({ collapsed, onNavigate }: { collapsed: boolean; onNavigate?: () => void }) {
  const [isOpen, setIsOpen] = useState(false);
  const location = useLocation();

  const isActiveSection = PPC_LINKS.some(l => location.pathname === l.to);

  useEffect(() => {
    if (isActiveSection) setIsOpen(true);
  }, [isActiveSection]);

  if (collapsed) {
    return (
      <div className="flex flex-col gap-1 px-2">
        {PPC_LINKS.map(item => {
          const Icon = item.icon;
          const isActive = location.pathname === item.to;
          return (
            <div key={item.to} className="relative group">
              <NavLink
                to={item.to}
                onClick={() => onNavigate?.()}
                className={cn(
                  'flex items-center justify-center p-2 rounded-lg transition-colors',
                  isActive ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent'
                )}
                title={item.label}
              >
                <Icon className="h-4 w-4" />
              </NavLink>
            </div>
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
          isActiveSection && 'text-primary'
        )}
      >
        <span className="flex items-center gap-2">
          <Database className="h-3 w-3" />
          PPC Data
        </span>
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
              {PPC_LINKS.map(item => {
                const Icon = item.icon;
                const isActive = location.pathname === item.to;
                return (
                  <NavLink
                    key={item.to}
                    to={item.to}
                    onClick={() => onNavigate?.()}
                    className={cn(
                      'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors',
                      isActive
                        ? 'bg-primary text-primary-foreground'
                        : 'text-muted-foreground hover:bg-accent hover:text-foreground'
                    )}
                  >
                    <Icon className="h-4 w-4 flex-shrink-0" />
                    <span className="truncate flex-1">{item.label}</span>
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
  const [mastersOpen, setMastersOpen] = useState(false);
  const location = useLocation();
  const { pinnedReportDefinitions } = usePinnedReportsContext();
  const { canViewPage, isAdmin } = useAuth();

  // Auto-expand masters menu if active
  useEffect(() => {
    if (location.pathname.startsWith('/masters')) {
      setMastersOpen(true);
    }
  }, [location.pathname]);

  const sidebarContent = (
    <nav className="flex flex-col gap-1 py-2 overflow-y-auto flex-1">
      {/* Dashboard Link */}
      <div className="px-2 mb-2">
        <NavLink
          to="/"
          end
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

      {/* Admin Dashboard Link */}
      <div className="px-2 mb-2">
        <NavLink
          to="/admin-dashboard"
          end
          onClick={() => setMobileOpen(false)}
          className={cn(
            'nav-link',
            location.pathname === '/admin-dashboard' && 'active'
          )}
        >
          <LayoutDashboard className="h-5 w-5 flex-shrink-0" />
          {!collapsed && <span>Admin Dashboard</span>}
        </NavLink>
      </div>

      {/* Reports Link */}
      <div className="px-2 mb-2">
        {(() => {
          const allowed = canViewPage('/reports');
          return (
            <NavLink
              to={allowed ? '/reports' : '#'}
              end
              onClick={(e) => {
                if (!allowed) { e.preventDefault(); return; }
                setMobileOpen(false);
              }}
              aria-disabled={!allowed}
              title={!allowed ? 'Access restricted' : undefined}
              className={({ isActive }) => cn(
                'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors relative',
                isActive && allowed
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent hover:text-muted-foreground'
              )}
            >
              <FileSpreadsheet className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1">Reports</span>}
              {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            </NavLink>
          );
        })()}
      </div>

      {/* Print Reports Link */}
      <div className="px-2 mb-2">
        {(() => {
          const allowed = canViewPage('/reports/print');
          return (
            <NavLink
              to={allowed ? '/reports/print' : '#'}
              end
              onClick={(e) => {
                if (!allowed) { e.preventDefault(); return; }
                setMobileOpen(false);
              }}
              aria-disabled={!allowed}
              title={!allowed ? 'Access restricted' : 'Print Reports'}
              className={({ isActive }) => cn(
                'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors relative',
                isActive && allowed
                  ? 'bg-primary text-primary-foreground'
                  : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent hover:text-muted-foreground'
              )}
            >
              <Printer className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1">Print Reports</span>}
              {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            </NavLink>
          );
        })()}
      </div>

      {/* Masters */}
      <div className="mb-2">
        {!collapsed ? (
          <>
            <button
              onClick={() => setMastersOpen(!mastersOpen)}
              className={cn(
                'w-full flex items-center justify-between px-4 py-2 text-xs font-semibold uppercase tracking-wider',
                'text-muted-foreground hover:text-foreground transition-colors',
                location.pathname.startsWith('/masters') && 'text-primary'
              )}
            >
              <span>Masters</span>
              <ChevronDown className={cn('h-3 w-3 transition-transform', mastersOpen && 'rotate-180')} />
            </button>
            <AnimatePresence initial={false}>
              {mastersOpen && (
                <motion.div
                  initial={{ height: 0, opacity: 0 }}
                  animate={{ height: 'auto', opacity: 1 }}
                  exit={{ height: 0, opacity: 0 }}
                  className="overflow-hidden"
                >
                  <div className="space-y-0.5 px-2">
                    {[{
                      to: '/masters/loom', label: 'Loom Master', icon: Cpu },
                      { to: '/masters/sort', label: 'Sort Master', icon: Layers },
                      { to: '/masters/shift', label: 'Shift Master', icon: Timer },
                      { to: '/masters/formula', label: 'Formula Master', icon: Calculator },
                      { to: '/masters/loomstatus', label: 'Loom Status', icon: ClipboardList },
                      { to: '/masters/iso-number', label: 'ISO Number Master', icon: ClipboardList }
                    ].map(item => {
                      const allowed = canViewPage(item.to);
                      const ItemIcon = item.icon;
                      return (
                        <NavLink
                          key={item.to}
                          to={allowed ? item.to : '#'}
                          end
                          onClick={(e) => {
                            if (!allowed) { e.preventDefault(); return; }
                            setMobileOpen(false);
                          }}
                          aria-disabled={!allowed}
                          title={!allowed ? 'Access restricted' : undefined}
                          className={({ isActive }) => cn(
                            'flex items-center gap-2 px-3 py-2 rounded-lg text-sm transition-colors relative',
                            isActive && allowed
                              ? 'bg-primary text-primary-foreground'
                              : 'text-muted-foreground hover:bg-accent hover:text-foreground',
                            !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent hover:text-muted-foreground'
                          )}
                        >
                          <ItemIcon className="h-4 w-4 flex-shrink-0" />
                          <span className="flex-1">{item.label}</span>
                          {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
                        </NavLink>
                      );
                    })}
                  </div>
                </motion.div>
              )}
            </AnimatePresence>
          </>
        ) : (
          <div className="flex flex-col gap-1 px-2">
            {[
              { to: '/masters/loom', label: 'Loom Master', icon: Cpu },
              { to: '/masters/sort', label: 'Sort Master', icon: Layers },
              { to: '/masters/shift', label: 'Shift Master', icon: Timer },
              { to: '/masters/formula', label: 'Formula Master', icon: Calculator },
              { to: '/masters/loomstatus', label: 'Loom Status', icon: ClipboardList },
              { to: '/masters/iso-number', label: 'ISO Number Master', icon: ClipboardList }
            ].map(item => {
              const allowed = canViewPage(item.to);
              const ItemIcon = item.icon;
              return (
                <div key={item.to} className="relative group">
                  <NavLink
                    to={allowed ? item.to : '#'}
                    onClick={(e) => {
                      if (!allowed) { e.preventDefault(); return; }
                      setMobileOpen(false);
                    }}
                    aria-disabled={!allowed}
                    title={!allowed ? 'Access restricted' : item.label}
                    className={({ isActive }) => cn(
                      'flex items-center justify-center p-2 rounded-lg transition-colors',
                      isActive && allowed ? 'bg-primary text-primary-foreground' : 'text-muted-foreground hover:bg-accent',
                      !allowed && 'opacity-50 cursor-not-allowed hover:bg-transparent'
                    )}
                  >
                    <ItemIcon className="h-4 w-4" />
                    {!allowed && (
                      <div className="absolute -top-1 -right-1 bg-background rounded-full p-0.5 shadow-sm border">
                        <Lock className="h-2.5 w-2.5 text-muted-foreground" />
                      </div>
                    )}
                  </NavLink>
                </div>
              );
            })}
          </div>
        )}
      </div>

      {/* PPC Data */}
      <PpcDataGroup collapsed={collapsed} onNavigate={() => setMobileOpen(false)} />

      {/* User Management */}
      <div className="px-2 mb-2">
        {(() => {
          const allowed = canViewPage('/users');
          return (
            <NavLink
              to={allowed ? '/users' : '#'}
              end
              onClick={(e) => {
                if (!allowed) { e.preventDefault(); return; }
                setMobileOpen(false);
              }}
              aria-disabled={!allowed}
              title={!allowed ? 'Access restricted' : undefined}
              className={({ isActive }) => cn(
                'nav-link relative',
                isActive && allowed && 'active',
                !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent'
              )}
            >
              <Users className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1">User Management</span>}
              {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            </NavLink>
          );
        })()}
      </div>

      {/* Role Management */}
      <div className="px-2 mb-2">
        {(() => {
          const allowed = canViewPage('/roles');
          return (
            <NavLink
              to={allowed ? '/roles' : '#'}
              end
              onClick={(e) => {
                if (!allowed) { e.preventDefault(); return; }
                setMobileOpen(false);
              }}
              aria-disabled={!allowed}
              title={!allowed ? 'Access restricted' : undefined}
              className={({ isActive }) => cn(
                'nav-link relative',
                isActive && allowed && 'active',
                !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent'
              )}
            >
              <Shield className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1">Role Management</span>}
              {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            </NavLink>
          );
        })()}
      </div>

      {/* User Logs */}
      <div className="px-2 mb-2">
        {(() => {
          const allowed = canViewPage('/user-logs');
          return (
            <NavLink
              to={allowed ? '/user-logs' : '#'}
              end
              onClick={(e) => {
                if (!allowed) { e.preventDefault(); return; }
                setMobileOpen(false);
              }}
              aria-disabled={!allowed}
              title={!allowed ? 'Access restricted' : undefined}
              className={({ isActive }) => cn(
                'nav-link relative',
                isActive && allowed && 'active',
                !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent'
              )}
            >
              <ClipboardList className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1">User Logs</span>}
              {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            </NavLink>
          );
        })()}
      </div>

      {/* Import Data */}
      <div className="px-2 mt-2 pt-2 border-t border-border/50">
        {(() => {
          const allowed = canViewPage('/import');
          return (
            <NavLink
              to={allowed ? '/import' : '#'}
              onClick={(e) => {
                if (!allowed) { e.preventDefault(); return; }
                setMobileOpen(false);
              }}
              aria-disabled={!allowed}
              title={!allowed ? 'Access restricted' : undefined}
              className={cn(
                'nav-link relative',
                location.pathname === '/import' && allowed && 'active',
                !allowed && 'opacity-60 cursor-not-allowed hover:bg-transparent'
              )}
            >
              <Upload className="h-5 w-5 flex-shrink-0" />
              {!collapsed && <span className="flex-1">Import Data</span>}
              {!allowed && <Lock className="h-3 w-3 text-muted-foreground flex-shrink-0" />}
            </NavLink>
          );
        })()}
      </div>

      {/* Logout */}
      <div className="px-2 mt-auto pt-2">
        <Button
          variant="ghost"
          className={cn(
            'w-full justify-start text-muted-foreground hover:text-destructive hover:bg-destructive/10',
            collapsed && 'justify-center px-2'
          )}
          onClick={async () => {
            try {
              const userString = localStorage.getItem('user');
              if (userString) {
                const user = JSON.parse(userString);
                if (user.token) {
                  await fetch(`${import.meta.env.VITE_API_BASE_URL}/api/Auth/logout`, {
                    method: 'POST',
                    headers: { 'Authorization': `Bearer ${user.token}` },
                  });
                }
              }
            } catch { /* ignore */ }
            localStorage.removeItem("user");
            window.location.href = "/signin";
          }}
        >
          <LogOut className="h-5 w-5 flex-shrink-0" />
          {!collapsed && <span className="ml-2">Logout</span>}
        </Button>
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
              <img src="/peeveelogo.jpg" alt="PeeVee Logo" className="h-10 w-10 rounded-xl object-contain bg-white shadow-sm" />
              <div>
                <h1 className="font-bold text-foreground">PeeVee Reports</h1>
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
          <img src="/peeveelogo.jpg" alt="PeeVee Logo" className="h-10 w-10 rounded-xl object-contain bg-white shadow-sm flex-shrink-0" />
          <AnimatePresence>
            {!collapsed && (
              <motion.div
                initial={{ opacity: 0 }}
                animate={{ opacity: 1 }}
                exit={{ opacity: 0 }}
              >
                <h1 className="font-bold text-foreground whitespace-nowrap">PeeVee Reports</h1>
                <p className="text-xs text-muted-foreground whitespace-nowrap">Manufacturing Execution</p>
              </motion.div>
            )}
          </AnimatePresence>
        </div>

        {/* Collapse Toggle */}
        <div className="px-2 py-2 border-b border-border/50">
          <Button
            variant="ghost"
            size="sm"
            className={cn("w-full", collapsed ? "justify-center px-0" : "justify-start")}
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

        {/* Navigation */}
        <div className="flex-1 overflow-y-auto">
          {sidebarContent}
        </div>

        {/* Collapse Toggle */}

      </motion.aside>
    </>
  );
}
