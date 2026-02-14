// Report Type Definitions for all 39 reports

export type ReportCategory =
  | 'pinned'
  | 'core'
  | 'averages'
  | 'reed-space'
  | 'count-loom'
  | 'summary';

export interface ReportDefinition {
  id: string;
  title: string;
  shortTitle: string;
  href: string;
  icon: string;
  category: ReportCategory;
  description?: string;
  requiredPermission?: string;
}

// Core Reports (1-7)
export const CORE_REPORTS: ReportDefinition[] = [
  { id: 'group-wise', title: 'Group-wise Report', shortTitle: 'Group-wise', href: '/reports/group-wise', icon: 'Users', category: 'core', requiredPermission: 'view:group-wise' },
  { id: 'e-shed-jacquard', title: 'E-Shed & Jacquard', shortTitle: 'E-Shed', href: '/reports/e-shed-jacquard', icon: 'Layers', category: 'core', requiredPermission: 'view:e-shed-jacquard' },
  { id: 'knotting-gaitting', title: 'Knotting and Gaitting', shortTitle: 'Knotting', href: '/reports/knotting-gaitting', icon: 'Link2', category: 'core', requiredPermission: 'view:knotting-gaitting' },
  { id: 'machine-wise', title: 'Machine-wise Production', shortTitle: 'Machine-wise', href: '/reports/machine-wise', icon: 'Cpu', category: 'core', requiredPermission: 'view:machine-wise' },
  { id: 'detentions', title: 'Detention Report', shortTitle: 'Detentions', href: '/reports/detentions', icon: 'Timer', category: 'core', requiredPermission: 'view:detentions' },
  { id: 'monthly-loom', title: 'Monthly Loom Production', shortTitle: 'Monthly Loom', href: '/reports/monthly-loom', icon: 'Factory', category: 'core', requiredPermission: 'view:monthly-loom' },
  { id: 'sort-production', title: 'Sort Production Report', shortTitle: 'Sort Prod', href: '/reports/sort-production', icon: 'Package', category: 'core', requiredPermission: 'view:sort-production' },
  { id: 'shift-wise', title: 'Shift Wise Production', shortTitle: 'Shift Wise', href: '/reports/shift-wise', icon: 'Clock', category: 'core', requiredPermission: 'view:shift-wise' },
];

// Average Reports (8-16) - Combined into one page with tabs
export const AVERAGE_REPORTS: ReportDefinition[] = [
  { id: 'avg-warp-count', title: 'Average Warp Count', shortTitle: 'Warp Count', href: '/reports/averages?tab=warp-count', icon: 'Calculator', category: 'averages' },
  { id: 'avg-weft-count', title: 'Average Weft Count', shortTitle: 'Weft Count', href: '/reports/averages?tab=weft-count', icon: 'Calculator', category: 'averages' },
  { id: 'avg-count', title: 'Average Count', shortTitle: 'Avg Count', href: '/reports/averages?tab=count', icon: 'Calculator', category: 'averages' },
  { id: 'avg-warp-glm', title: 'Average Warp GLM', shortTitle: 'Warp GLM', href: '/reports/averages?tab=warp-glm', icon: 'Ruler', category: 'averages' },
  { id: 'avg-weft-glm', title: 'Average Weft GLM', shortTitle: 'Weft GLM', href: '/reports/averages?tab=weft-glm', icon: 'Ruler', category: 'averages' },
  { id: 'avg-glm', title: 'Average GLM', shortTitle: 'Avg GLM', href: '/reports/averages?tab=glm', icon: 'Ruler', category: 'averages' },
  { id: 'avg-warp-gsm', title: 'Average Warp GSM', shortTitle: 'Warp GSM', href: '/reports/averages?tab=warp-gsm', icon: 'Scale', category: 'averages' },
  { id: 'avg-weft-gsm', title: 'Average Weft GSM', shortTitle: 'Weft GSM', href: '/reports/averages?tab=weft-gsm', icon: 'Scale', category: 'averages' },
  { id: 'avg-gsm', title: 'Average GSM', shortTitle: 'Avg GSM', href: '/reports/averages?tab=gsm', icon: 'Scale', category: 'averages' },
];

// Reed Space Reports (17-21) - Combined into one page
export const REED_SPACE_REPORTS: ReportDefinition[] = [
  { id: 'reed-190', title: 'Reed Space (190 cm)', shortTitle: 'Reed 190', href: '/reports/reed-space?tab=190cm', icon: 'Maximize2', category: 'reed-space' },
  { id: 'reed-210', title: 'Reed Space (210 cm)', shortTitle: 'Reed 210', href: '/reports/reed-space?tab=210cm', icon: 'Maximize2', category: 'reed-space' },
  { id: 'reed-overall', title: 'Overall Reed Space', shortTitle: 'Reed Overall', href: '/reports/reed-space?tab=overall', icon: 'Maximize2', category: 'reed-space' },
  { id: 'reed-below-74', title: 'Reed Space (Below 74.5")', shortTitle: 'Reed <74.5', href: '/reports/reed-space?tab=below-74', icon: 'Minimize2', category: 'reed-space' },
  { id: 'reed-ranges', title: 'Reed Space (Width Ranges)', shortTitle: 'Reed Ranges', href: '/reports/reed-space?tab=ranges', icon: 'AlignHorizontalDistributeCenter', category: 'reed-space' },
];

// Count & Loom Reports (22-33)
export const COUNT_LOOM_REPORTS: ReportDefinition[] = [
  { id: 'weft-count-wise', title: 'Weft Count Wise Report', shortTitle: 'Weft Count', href: '/reports/weft-count-wise', icon: 'ListOrdered', category: 'count-loom' },
  { id: 'weft-loom-number', title: 'Weft Count Wise Loom Number', shortTitle: 'Weft Looms', href: '/reports/weft-loom-number', icon: 'Hash', category: 'count-loom' },
  { id: 'loom-program', title: 'Loom Program', shortTitle: 'Program', href: '/reports/loom-program', icon: 'FileCode', category: 'count-loom' },
  { id: 'sort-summary', title: 'Sort Wise Summary', shortTitle: 'Sort Summary', href: '/reports/sort-summary', icon: 'FileSpreadsheet', category: 'count-loom' },
  { id: 'loom-type', title: 'Loom Type Wise Details', shortTitle: 'Loom Type', href: '/reports/loom-type', icon: 'Settings2', category: 'count-loom' },
  { id: 'weave-wise', title: 'Weave Wise Loom Details', shortTitle: 'Weave Wise', href: '/reports/weave-wise', icon: 'Grid3x3', category: 'count-loom' },
  { id: 'frame-wise', title: 'Frame Wise Loom Details', shortTitle: 'Frame Wise', href: '/reports/frame-wise', icon: 'Frame', category: 'count-loom' },
  { id: 'ags-details', title: 'AGS Loom Details', shortTitle: 'AGS', href: '/reports/ags-details', icon: 'ToggleLeft', category: 'count-loom' },
  { id: 'name-selvedge', title: 'Name Selvedge Loom Details', shortTitle: 'Selvedge', href: '/reports/name-selvedge', icon: 'Tag', category: 'count-loom' },
  { id: 'avg-epi', title: 'Average EPI', shortTitle: 'Avg EPI', href: '/reports/avg-epi', icon: 'BarChart2', category: 'count-loom' },
  { id: 'avg-ppi', title: 'Average PPI', shortTitle: 'Avg PPI', href: '/reports/avg-ppi', icon: 'BarChart2', category: 'count-loom' },
  { id: 'avg-reed-count', title: 'Average Reed Count', shortTitle: 'Avg Reed', href: '/reports/avg-reed-count', icon: 'BarChart2', category: 'count-loom' },
];

// Summary Reports (34-39) - Combined into one page
export const SUMMARY_REPORTS: ReportDefinition[] = [
  { id: 'shed-rpm', title: 'Shed Wise RPM', shortTitle: 'Shed RPM', href: '/reports/summary?tab=rpm', icon: 'Gauge', category: 'summary' },
  { id: 'shed-production', title: 'Shed Wise Production', shortTitle: 'Shed Prod', href: '/reports/summary?tab=production', icon: 'TrendingUp', category: 'summary' },
  { id: 'shed-epi-ppi', title: 'Shed Wise EPI/PPI/Reed Count', shortTitle: 'Shed EPI/PPI', href: '/reports/summary?tab=epi-ppi', icon: 'BarChart3', category: 'summary' },
  { id: 'shed-efficiency', title: 'Shed Wise Efficiency', shortTitle: 'Shed Eff', href: '/reports/summary?tab=efficiency', icon: 'Activity', category: 'summary' },
  { id: 'shed-ktg-gtg', title: 'Shed Wise Ktg/Gtg/Reed Change', shortTitle: 'Shed Ktg', href: '/reports/summary?tab=ktg-gtg', icon: 'RefreshCw', category: 'summary' },
  { id: 'overall', title: 'Overall Report', shortTitle: 'Overall', href: '/reports/summary?tab=overall', icon: 'LayoutDashboard', category: 'summary' },
];

// All reports combined
export const ALL_REPORTS: ReportDefinition[] = [
  ...CORE_REPORTS,
  ...AVERAGE_REPORTS,
  ...REED_SPACE_REPORTS,
  ...COUNT_LOOM_REPORTS,
  ...SUMMARY_REPORTS,
];

// Helper to get report by ID
export function getReportById(id: string): ReportDefinition | undefined {
  return ALL_REPORTS.find(r => r.id === id);
}

// Report category labels
export const CATEGORY_LABELS: Record<ReportCategory, string> = {
  pinned: 'Pinned Reports',
  core: 'Core Reports',
  averages: 'Average Reports',
  'reed-space': 'Reed Space Reports',
  'count-loom': 'Count & Loom Details',
  summary: 'Summary Reports',
};
