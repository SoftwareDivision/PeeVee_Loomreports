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
  isoNumber?: string;
}

/**
 * Standardized print header for Pee Vee Textiles reports.
 * Format:
 * - Company: "Pee Vee Textiles Ltd. JAMB"
 * - Division: "Weaving Division"
 * - Report Title
 * - Date
 */
export function handlePrintReport({ title, dateLabel, filters, isoNumber }: PrintOptions): void {
  // Create temporary print header
  const header = document.createElement('div');
  header.className = 'print-header relative';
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
    ${isoNumber ? `<div style="position: absolute; right: 0; top: 0; font-size: 9pt; font-weight: bold; border: 1px solid #000; padding: 1px 6px; z-index: 10;">${isoNumber}</div>` : ''}
    <div class="print-company-header" style="text-align: center; width: 100%; border-bottom: 1px solid #000; padding: 2px 4px; margin: 0;">
      <div class="print-company-name" style="font-size: 14pt; font-weight: bold; margin-bottom: 1px; line-height: 1.15;">Pee Vee Textiles Ltd. JAMB</div>
      <div class="print-division" style="font-size: 11.5pt; font-weight: bold; margin-bottom: 1px; line-height: 1.15;">Weaving Division</div>
      <div class="print-report-title" style="font-size: 11pt; font-weight: bold; margin-bottom: 2px; line-height: 1.15;">${title}</div>
      <div class="print-date-line" style="font-size: 9.5pt; display: flex; justify-content: center; gap: 6px; border-top: 1px solid #000; padding: 2px 0; line-height: 1.15;">
        <span style="font-weight: bold;">Date: ${dateLabel}</span>
        ${filterText ? `<span style="font-weight: normal; color: #000;">${filterText}</span>` : ''}
      </div>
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
