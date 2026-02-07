import type { Shift } from '@/types';

// Sort Production Types & Data
export interface SortProduction {
  sortNo: string;
  description: string;
  totalMeters: number;
  loomCount: number;
  averageEfficiency: number;
  pick: number;
}

export function getSortProductionReport(): SortProduction[] {
  const sorts = [
    { sortNo: 'S-101', description: 'Plain Cotton 40s', pick: 68 },
    { sortNo: 'S-102', description: 'Twill Polyester', pick: 72 },
    { sortNo: 'S-103', description: 'Satin Blend 60s', pick: 65 },
    { sortNo: 'S-104', description: 'Dobby Pattern A', pick: 75 },
    { sortNo: 'S-105', description: 'Plain Cotton 30s', pick: 62 },
    { sortNo: 'S-106', description: 'Herringbone Wool', pick: 70 },
    { sortNo: 'S-107', description: 'Oxford Weave', pick: 66 },
    { sortNo: 'S-108', description: 'Chambray Light', pick: 64 },
    { sortNo: 'S-109', description: 'Denim Heavy', pick: 58 },
    { sortNo: 'S-110', description: 'Jacquard Premium', pick: 80 },
  ];

  return sorts.map((sort) => ({
    ...sort,
    totalMeters: 2000 + Math.floor(Math.random() * 3000),
    loomCount: 2 + Math.floor(Math.random() * 6),
    averageEfficiency: 0.78 + Math.random() * 0.15,
  }));
}

// Machine-wise Production Types & Data
export interface MachineProduction {
  id: string;
  machineName: string;
  shiftA: number;
  shiftB: number;
  shiftC: number;
  total: number;
  isManualEntry: boolean;
}

export function getMachineWiseProduction(): MachineProduction[] {
  const machines = [
    'Warping M1',
    'Warping M2',
    'Sizing Unit',
    'Drawing-In',
    'Knotting M1',
    'Inspection',
    'Folding M1',
    'Folding M2',
  ];

  return machines.map((name, idx) => {
    const shiftA = 80 + Math.floor(Math.random() * 40);
    const shiftB = 75 + Math.floor(Math.random() * 45);
    const shiftC = 70 + Math.floor(Math.random() * 35);
    return {
      id: `machine-${idx + 1}`,
      machineName: name,
      shiftA,
      shiftB,
      shiftC,
      total: shiftA + shiftB + shiftC,
      isManualEntry: Math.random() > 0.7,
    };
  });
}

// Knotting & Gaitting Types & Data
export interface KnottingGaittingEntry {
  id: string;
  loomNo: number;
  date: string;
  shift: Shift;
  activityType: 'Knotting' | 'Gaitting';
  timeHours: number;
  remarks: string;
}

export function getKnottingGaittingReport(): KnottingGaittingEntry[] {
  const entries: KnottingGaittingEntry[] = [];
  const today = new Date();
  const shifts: Shift[] = ['A', 'B', 'C'];
  const activities: ('Knotting' | 'Gaitting')[] = ['Knotting', 'Gaitting'];
  const remarks = [
    'Beam change complete',
    'New warp loaded',
    'Regular maintenance',
    'Quality check passed',
    'Minor adjustments',
  ];

  for (let d = 0; d < 7; d++) {
    const date = new Date(today);
    date.setDate(date.getDate() - d);
    const dateStr = date.toISOString().split('T')[0];

    // Generate 3-6 entries per day
    const entriesPerDay = 3 + Math.floor(Math.random() * 4);
    for (let i = 0; i < entriesPerDay; i++) {
      entries.push({
        id: `kg-${dateStr}-${i}`,
        loomNo: 1 + Math.floor(Math.random() * 24),
        date: dateStr,
        shift: shifts[Math.floor(Math.random() * 3)],
        activityType: activities[Math.floor(Math.random() * 2)],
        timeHours: 0.5 + Math.random() * 3.5,
        remarks: remarks[Math.floor(Math.random() * remarks.length)],
      });
    }
  }

  return entries.sort((a, b) => b.date.localeCompare(a.date));
}

// Group-wise Production Types & Data
export interface GroupProduction {
  groupId: string;
  groupName: string;
  loomCount: number;
  totalProduction: number;
  averageEfficiency: number;
  looms: {
    loomNo: number;
    production: number;
    efficiency: number;
  }[];
}

export function getGroupWiseProduction(): GroupProduction[] {
  const groups = [
    { id: 'group-1', name: 'Group A - Plain' },
    { id: 'group-2', name: 'Group B - Twill' },
    { id: 'group-3', name: 'Group C - Dobby' },
    { id: 'group-4', name: 'Group D - Special' },
  ];

  return groups.map((group, gIdx) => {
    const loomCount = 5 + Math.floor(Math.random() * 3);
    const looms = Array.from({ length: loomCount }, (_, i) => ({
      loomNo: gIdx * 6 + i + 1,
      production: 300 + Math.floor(Math.random() * 200),
      efficiency: 0.75 + Math.random() * 0.2,
    }));

    const totalProduction = looms.reduce((sum, l) => sum + l.production, 0);
    const averageEfficiency =
      looms.reduce((sum, l) => sum + l.efficiency, 0) / looms.length;

    return {
      groupId: group.id,
      groupName: group.name,
      loomCount,
      totalProduction,
      averageEfficiency,
      looms,
    };
  });
}

// Sort-wise RPM Types & Data
export interface SortRPM {
  sortNo: string;
  description: string;
  pick: number;
  targetRPM: number;
  actualRPM: number;
  variance: number;
  loomCount: number;
  totalMeters: number;
  efficiency: number;
}

export function getSortWiseRPMReport(): SortRPM[] {
  const sorts = [
    { sortNo: 'S-101', description: 'Plain Cotton 40s', pick: 68, targetRPM: 180 },
    { sortNo: 'S-102', description: 'Twill Polyester', pick: 72, targetRPM: 175 },
    { sortNo: 'S-103', description: 'Satin Blend 60s', pick: 65, targetRPM: 165 },
    { sortNo: 'S-104', description: 'Dobby Pattern A', pick: 75, targetRPM: 160 },
    { sortNo: 'S-105', description: 'Plain Cotton 30s', pick: 62, targetRPM: 190 },
    { sortNo: 'S-106', description: 'Herringbone Wool', pick: 70, targetRPM: 155 },
    { sortNo: 'S-107', description: 'Oxford Weave', pick: 66, targetRPM: 170 },
    { sortNo: 'S-108', description: 'Chambray Light', pick: 64, targetRPM: 185 },
    { sortNo: 'S-109', description: 'Denim Heavy', pick: 58, targetRPM: 145 },
    { sortNo: 'S-110', description: 'Jacquard Premium', pick: 80, targetRPM: 140 },
  ];

  return sorts.map((sort) => {
    const efficiency = 0.78 + Math.random() * 0.17;
    const totalMeters = 1500 + Math.floor(Math.random() * 2500);
    const timeHours = 7 + Math.random();
    // RPM = (Pick × Meter × Efficiency) ÷ Time
    const actualRPM = (sort.pick * totalMeters * efficiency) / timeHours / 1000;
    const roundedRPM = Math.round(actualRPM * 10) / 10;

    return {
      ...sort,
      actualRPM: sort.targetRPM * (0.85 + Math.random() * 0.2),
      variance: 0,
      loomCount: 2 + Math.floor(Math.random() * 5),
      totalMeters,
      efficiency,
    };
  }).map((s) => ({
    ...s,
    actualRPM: Math.round(s.actualRPM * 10) / 10,
    variance: Math.round((s.actualRPM - s.targetRPM) * 10) / 10,
  }));
}
