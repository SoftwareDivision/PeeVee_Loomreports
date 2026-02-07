/**
 * Calculate RPM using the formula: (Pick × Meter × Efficiency) ÷ Time
 * 
 * @param pick - Number of picks
 * @param meter - Meters produced
 * @param efficiency - Efficiency as decimal (0.85 for 85%)
 * @param timeRunningHours - Actual running hours (not 24)
 * @returns Calculated RPM value
 */
export function calculateRPM(
  pick: number,
  meter: number,
  efficiency: number,
  timeRunningHours: number
): number {
  if (timeRunningHours <= 0) {
    return 0;
  }
  
  return (pick * meter * efficiency) / timeRunningHours;
}

/**
 * Calculate efficiency percentage
 * 
 * @param actualProduction - Actual production amount
 * @param targetProduction - Target production amount
 * @returns Efficiency as a percentage (0-100)
 */
export function calculateEfficiency(
  actualProduction: number,
  targetProduction: number
): number {
  if (targetProduction <= 0) {
    return 0;
  }
  
  const efficiency = (actualProduction / targetProduction) * 100;
  return Math.min(100, Math.max(0, efficiency));
}

/**
 * Format RPM value for display
 */
export function formatRPM(rpm: number): string {
  return rpm.toFixed(1);
}

/**
 * Format efficiency for display
 */
export function formatEfficiency(efficiency: number): string {
  // If already a percentage (0-100), format directly
  if (efficiency > 1) {
    return `${efficiency.toFixed(1)}%`;
  }
  // If decimal (0-1), convert to percentage
  return `${(efficiency * 100).toFixed(1)}%`;
}

/**
 * Get efficiency color based on value
 */
export function getEfficiencyColor(efficiency: number): 'success' | 'warning' | 'destructive' {
  const percent = efficiency > 1 ? efficiency : efficiency * 100;
  
  if (percent >= 85) return 'success';
  if (percent >= 70) return 'warning';
  return 'destructive';
}

/**
 * Get trend indicator
 */
export function getTrendIndicator(current: number, previous: number): 'up' | 'down' | 'stable' {
  const diff = current - previous;
  const threshold = previous * 0.01; // 1% threshold
  
  if (diff > threshold) return 'up';
  if (diff < -threshold) return 'down';
  return 'stable';
}
