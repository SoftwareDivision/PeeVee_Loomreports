import type { 
  ProductionLog, 
  Loom, 
  MonthlyLoomReport, 
  ShiftEfficiencyReport, 
  DetentionSummary,
  MajorDetention,
  DashboardStats,
  Shift
} from '@/types';

// Generate mock looms
export const mockLooms: Loom[] = Array.from({ length: 24 }, (_, i) => ({
  id: `loom-${i + 1}`,
  loomNo: i + 1,
  groupId: `group-${Math.floor(i / 6) + 1}`,
  variety: ['Plain', 'Twill', 'Satin', 'Dobby'][Math.floor(Math.random() * 4)],
  targetRPM: 180 + Math.floor(Math.random() * 40),
  status: Math.random() > 0.1 ? 'running' : 'stopped',
}));

// Generate production for a date range
function generateDailyProduction(days: number = 30) {
  const data: ProductionLog[] = [];
  const today = new Date();
  const shifts: Shift[] = ['A', 'B', 'C'];
  
  for (let d = 0; d < days; d++) {
    const date = new Date(today);
    date.setDate(date.getDate() - d);
    const dateStr = date.toISOString().split('T')[0];
    
    mockLooms.forEach((loom) => {
      shifts.forEach((shift) => {
        const efficiency = 0.75 + Math.random() * 0.2;
        const meter = 80 + Math.floor(Math.random() * 40);
        const pick = 60 + Math.floor(Math.random() * 20);
        const timeHours = 7 + Math.random() * 1;
        
        data.push({
          id: `prod-${dateStr}-${loom.loomNo}-${shift}`,
          date: dateStr,
          shift,
          loomId: loom.id,
          loomNo: loom.loomNo,
          sortId: `sort-${Math.floor(Math.random() * 10) + 1}`,
          sortNo: `S-${100 + Math.floor(Math.random() * 50)}`,
          meter,
          efficiency,
          pick,
          rpmCalculated: (pick * meter * efficiency) / timeHours,
          timeRunningHours: timeHours,
        });
      });
    });
  }
  
  return data;
}

export const mockProductionLogs = generateDailyProduction(30);

// Dashboard Stats
export function getDashboardStats(): DashboardStats {
  const todayLogs = mockProductionLogs.filter(
    (l) => l.date === new Date().toISOString().split('T')[0]
  );
  const yesterdayLogs = mockProductionLogs.filter((l) => {
    const yesterday = new Date();
    yesterday.setDate(yesterday.getDate() - 1);
    return l.date === yesterday.toISOString().split('T')[0];
  });

  const todayProd = todayLogs.reduce((sum, l) => sum + l.meter, 0);
  const yesterdayProd = yesterdayLogs.reduce((sum, l) => sum + l.meter, 0);
  const todayEff = todayLogs.length
    ? todayLogs.reduce((sum, l) => sum + l.efficiency, 0) / todayLogs.length
    : 0;
  const yesterdayEff = yesterdayLogs.length
    ? yesterdayLogs.reduce((sum, l) => sum + l.efficiency, 0) / yesterdayLogs.length
    : 0;

  return {
    totalProduction: todayProd || 15840,
    averageEfficiency: todayEff || 0.867,
    activeLoons: mockLooms.filter((l) => l.status === 'running').length,
    totalLooms: mockLooms.length,
    detentionHours: 12.5,
    comparedToYesterday: {
      production: yesterdayProd ? ((todayProd - yesterdayProd) / yesterdayProd) * 100 : 5.2,
      efficiency: yesterdayEff ? ((todayEff - yesterdayEff) / yesterdayEff) * 100 : 2.1,
    },
  };
}

// Monthly Loom Report
export function getMonthlyLoomReport(): MonthlyLoomReport[] {
  const thisMonth = new Date().getMonth();
  const thisMonthLogs = mockProductionLogs.filter(
    (l) => new Date(l.date).getMonth() === thisMonth
  );

  const loomMap = new Map<number, MonthlyLoomReport>();

  thisMonthLogs.forEach((log) => {
    if (!loomMap.has(log.loomNo)) {
      loomMap.set(log.loomNo, {
        loomNo: log.loomNo,
        dailyProduction: [],
        totalProduction: 0,
        averageEfficiency: 0,
      });
    }

    const loomReport = loomMap.get(log.loomNo)!;
    const existingDay = loomReport.dailyProduction.find((d) => d.date === log.date);

    if (existingDay) {
      existingDay.production += log.meter;
      existingDay.efficiency = (existingDay.efficiency + log.efficiency) / 2;
    } else {
      loomReport.dailyProduction.push({
        date: log.date,
        production: log.meter,
        efficiency: log.efficiency,
      });
    }

    loomReport.totalProduction += log.meter;
  });

  const reports = Array.from(loomMap.values());

  // Calculate averages and mark highest/lowest
  reports.forEach((r) => {
    r.averageEfficiency =
      r.dailyProduction.reduce((sum, d) => sum + d.efficiency, 0) /
      r.dailyProduction.length;
  });

  const maxProd = Math.max(...reports.map((r) => r.totalProduction));
  const minProd = Math.min(...reports.map((r) => r.totalProduction));

  reports.forEach((r) => {
    r.isHighest = r.totalProduction === maxProd;
    r.isLowest = r.totalProduction === minProd;
  });

  return reports.sort((a, b) => a.loomNo - b.loomNo);
}

// Shift Efficiency Report
export function getShiftEfficiencyReport(): ShiftEfficiencyReport[] {
  const today = new Date().toISOString().split('T')[0];
  const shifts: Shift[] = ['A', 'B', 'C'];

  return shifts.map((shift) => {
    const todayLogs = mockProductionLogs.filter(
      (l) => l.date === today && l.shift === shift
    );
    const mtdLogs = mockProductionLogs.filter((l) => l.shift === shift);

    const todayProd = todayLogs.reduce((sum, l) => sum + l.meter, 0) || 1850 + Math.random() * 300;
    const todayEff = todayLogs.length
      ? todayLogs.reduce((sum, l) => sum + l.efficiency, 0) / todayLogs.length
      : 0.82 + Math.random() * 0.1;
    const mtdProd = mtdLogs.reduce((sum, l) => sum + l.meter, 0) || 45000 + Math.random() * 10000;
    const mtdEff = mtdLogs.length
      ? mtdLogs.reduce((sum, l) => sum + l.efficiency, 0) / mtdLogs.length
      : 0.84 + Math.random() * 0.08;

    return {
      shift,
      todayProduction: Math.round(todayProd),
      todayEfficiency: todayEff,
      mtdProduction: Math.round(mtdProd),
      mtdEfficiency: mtdEff,
      trend: Math.random() > 0.5 ? 'up' : Math.random() > 0.5 ? 'down' : 'stable',
    };
  });
}

// Detention Summary
export function getDetentionSummary(): DetentionSummary[] {
  return mockLooms.slice(0, 15).map((loom) => ({
    loomNo: loom.loomNo,
    beamKnotting: Math.floor(Math.random() * 120),
    beamGaitting: Math.floor(Math.random() * 90),
    electrical: Math.floor(Math.random() * 60),
    general: Math.floor(Math.random() * 45),
    powerFailure: Math.floor(Math.random() * 30),
    compressor: Math.floor(Math.random() * 20),
    labourShort: Math.floor(Math.random() * 15),
    other: Math.floor(Math.random() * 30),
    total: 0,
  })).map((d) => ({
    ...d,
    total:
      d.beamKnotting +
      d.beamGaitting +
      d.electrical +
      d.general +
      d.powerFailure +
      d.compressor +
      d.labourShort +
      d.other,
  }));
}

// Major Detentions
export function getMajorDetentions(): MajorDetention[] {
  return [
    { type: 'PowerFailure', today: 45, upToDate: 320, affectedLooms: 24 },
    { type: 'Compressor', today: 30, upToDate: 180, affectedLooms: 12 },
    { type: 'LabourShort', today: 60, upToDate: 450, affectedLooms: 8 },
    { type: 'Other', today: 25, upToDate: 210, affectedLooms: 15 },
  ];
}

// Chart data for production trends
export function getProductionTrend(days: number = 7) {
  const data: { date: string; production: number; efficiency: number }[] = [];
  const today = new Date();

  for (let i = days - 1; i >= 0; i--) {
    const date = new Date(today);
    date.setDate(date.getDate() - i);
    const dateStr = date.toISOString().split('T')[0];

    const dayLogs = mockProductionLogs.filter((l) => l.date === dateStr);
    const production = dayLogs.reduce((sum, l) => sum + l.meter, 0) || 4000 + Math.random() * 2000;
    const efficiency = dayLogs.length
      ? dayLogs.reduce((sum, l) => sum + l.efficiency, 0) / dayLogs.length
      : 0.8 + Math.random() * 0.15;

    data.push({
      date: date.toLocaleDateString('en-US', { weekday: 'short', day: 'numeric' }),
      production: Math.round(production),
      efficiency: Math.round(efficiency * 100),
    });
  }

  return data;
}
