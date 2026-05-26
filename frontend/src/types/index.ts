// User & Auth Types
export type UserRole = 'admin' | 'manager' | 'supervisor' | 'viewer';

export interface User {
  id: string;
  username: string;
  email: string;
  role: UserRole;
  isActive: boolean;
}

// Loom & Production Types
export interface Loom {
  id: string;
  loomNo: string;
  groupId: string;
  variety: string;
  targetRPM: number;
  status: 'running' | 'stopped' | 'maintenance';
}

export interface Sort {
  id: string;
  sortNo: string;
  description: string;
  pick: number;
  epi: number;
  standardRPM: number;
}

export interface Group {
  id: string;
  groupName: string;
  averageTargetPick: number;
  averageEPI: number;
}

export type Shift = 'A' | 'B' | 'C';

export interface ProductionLog {
  id: string;
  date: string;
  shift: Shift;
  loomId: string;
  loomNo: string | number;
  sortId: string;
  sortNo: string;
  meter: number;
  efficiency: number;
  pick: number;
  rpmCalculated: number;
  timeRunningHours: number;
  // Additional fields for CSV import
  beamNo?: string;
  runMinutes?: number;
  stopMinutes?: number;
  warpCmpx?: number;
  weftCmpx?: number;
  totalCmpx?: number;
}

export interface DailyProduction {
  productionId?: number;
  productionDate: string; // ISO Date
  shiftName: string;
  loomNo: string;
  sortNo?: string;
  beamNo?: string;
  rpm?: number;
  efficiency?: number;
  runMinutes?: number;
  stopMinutes?: number;
  productionPick?: number;
  productionMeters?: number;
  epi?: number;
  ppi?: number;
  warpCmpx?: number;
  weftCmpx?: number;
  totalCmpx?: number;
  createdAt?: string;
}

export interface MachineProduction {
  id: string;
  date: string;
  machineName: string;
  shiftAProd: number;
  shiftBProd: number;
  shiftCProd: number;
  total: number;
  isManualEntry: boolean;
}

export type DetentionType =
  | 'BeamKnotting'
  | 'BeamGaitting'
  | 'Electrical'
  | 'General'
  | 'PowerFailure'
  | 'Compressor'
  | 'LabourShort'
  | 'Other';

export interface Detention {
  id: string;
  date: string;
  loomId: string;
  loomNo: string;
  shift: Shift;
  type: DetentionType;
  durationMinutes: number;
  remarks: string;
}

export interface KnottingGaittingLog {
  id: string;
  loomId: string;
  loomNo: string;
  date: string;
  shift: Shift;
  timeHours: number;
  remarks: string;
  activityType: 'Knotting' | 'Gaitting';
}

// Dashboard Types
export interface PinnedReport {
  id: string;
  userId: string;
  reportType: ReportType;
  gridPositionX: number;
  gridPositionY: number;
  widgetSizeW: number;
  widgetSizeH: number;
}

export interface DashboardShortcut {
  id: string;
  userId: string;
  title: string;
  icon: string;
  route: string;
  colorCode: string;
}

// Report Types
export type ReportType =
  | 'monthly-loom'
  | 'sort-production'
  | 'machine-wise'
  | 'knotting-gaitting'
  | 'detention-monthly'
  | 'shift-efficiency'
  | 'group-production'
  | 'major-detentions'
  | 'sort-rpm';

export interface MonthlyLoomReport {
  loomNo: string;
  dailyProduction: { date: string; production: number; efficiency: number }[];
  totalProduction: number;
  averageEfficiency: number;
  isHighest?: boolean;
  isLowest?: boolean;
}

export interface ShiftEfficiencyReport {
  shift: Shift;
  todayProduction: number;
  todayEfficiency: number;
  mtdProduction: number;
  mtdEfficiency: number;
  trend: 'up' | 'down' | 'stable';
}

export interface DetentionSummary {
  loomNo: string;
  beamKnotting: number;
  beamGaitting: number;
  electrical: number;
  general: number;
  powerFailure: number;
  compressor: number;
  labourShort: number;
  other: number;
  total: number;
}

export interface MajorDetention {
  type: DetentionType;
  today: number;
  upToDate: number;
  affectedLooms: number;
}

// Stats Types
export interface DashboardStats {
  totalProduction: number;
  averageEfficiency: number;
  activeLoons: number;
  totalLooms: number;
  detentionHours: number;
  comparedToYesterday: {
    production: number;
    efficiency: number;
  };
}

// Excel Import Types
export interface ExcelImportResult {
  success: boolean;
  filename: string;
  parsedDate: string;
  parsedShift: Shift;
  rowsImported: number;
  errors: { row: number; message: string }[];
  preview: ProductionLog[];
}

// Dashboard Summary Types
export interface DashboardFilters {
  dateFrom: string;
  dateTo: string;
  shifts: string[];
}

export interface DashboardKPI {
  avgGLM: number;
  avgGSM: number;
  avgCount: number;
  avgEPI: number;
  avgPPI: number;
  rpm: number;
  warpWaste: number;
  weftWaste: number;
  noOfSorts: number;
  noOfWefts: number;
  avgReedSpace: number;
  trends?: Record<string, { value: number; direction: 'up' | 'down' | 'stable' }>;
}

export interface ShiftSummary {
  shift: string;
  glm: number;
  efficiency: number;
  rpm: number;
  warpWaste: number;
  weftWaste: number;
}

export interface DateSummary {
  date: string;
  glm: number;
  efficiency: number;
  rpm: number;
  warpWaste: number;
  weftWaste: number;
}

export interface MonthSummary {
  month: string;
  glm: number;
  efficiency: number;
  rpm: number;
  warpWaste: number;
  weftWaste: number;
}
