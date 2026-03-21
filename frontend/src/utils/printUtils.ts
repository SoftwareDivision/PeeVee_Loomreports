/**
 * Print utility for reports.
 *
 * Triggers browser print dialog with a clean report layout.
 * The print CSS rules (in index.css) handle hiding sidebar, buttons, and non-report elements.
 * This utility adds a temporary header showing report title and active filters.
 */

export type ReportTitle =
  | 'Sort Production Report'
  | 'Monthly Loom Production Report'
  | 'Loom Production Report (Group-wise)'
  | 'Monthly Detention Report'
  | 'Knotting & Gaitting Report'
  | 'Shift Wise Production Report'
  | 'E-Shed Jacquard Report'
  | 'Machine Wise Report'
  | 'Major Detentions Report'
  | 'Summary Report'
  | 'Technical Report'
  | 'Average Report'
  | 'Count Report'
  | 'Reed Space Report'
  | 'Loom Details Report'
  | 'Shed Wise Summary Report'
  | 'Shift-wise Report'
  | 'Shift Production Report'
  | 'Shift Efficiency Report'
  | 'Sort RPM Report'
  | string;

interface PrintOptions {
  title: ReportTitle;
  dateLabel: string;
  filters?: Record<string, string>; // e.g. { Shift: 'A', Shed: 'Shed-1' }
}

/**
 * Standardized print header for Pee Vee Textiles reports.
 * Format:
 * - Company: "Pee Vee Textiles Ltd. JAMB"
 * - Division: "Weaving Division"
 * - Report Title
 * - Date
 */
export function handlePrintReport({ title, dateLabel, filters }: PrintOptions): void {
  // Create temporary print header
  const header = document.createElement('div');
  header.className = 'print-header';
  header.id = '__print-header__';

  // Build filter display string
  let filterText = '';
  if (filters && Object.keys(filters).length > 0) {
    const filterEntries = Object.entries(filters)
      .filter(([, val]) => val && val !== 'All')
      .map(([key, val]) => `${key}: ${val}`);
    if (filterEntries.length > 0) {
      filterText = ' | ' + filterEntries.join(' | ');
    }
  }

  // Standardized header format matching the legacy report style
  header.innerHTML = `
    <div class="print-company-header">
      <div class="print-company-name">Pee Vee Textiles Ltd. JAMB</div>
      <div class="print-division">Weaving Division</div>
      <div class="print-report-title">${title}</div>
      <div class="print-date-line">Date: ${dateLabel}${filterText}</div>
    </div>
  `;
  document.body.prepend(header);

  // Use afterprint event to clean up
  const cleanup = () => {
    const el = document.getElementById('__print-header__');
    if (el) el.remove();
    window.removeEventListener('afterprint', cleanup);
  };
  window.addEventListener('afterprint', cleanup);

  window.print();
}
