/**
 * Print utility for reports.
 * 
 * Triggers browser print dialog with a clean report layout.
 * The print CSS rules (in index.css) handle hiding sidebar, buttons, and non-report elements.
 * This utility adds a temporary header showing report title and active filters.
 */

interface PrintOptions {
    title: string;
    dateLabel: string;
    filters?: Record<string, string>; // e.g. { Shift: 'A', Shed: 'Shed-1' }
}

export function handlePrintReport({ title, dateLabel, filters }: PrintOptions): void {
    // Create temporary print header
    const header = document.createElement('div');
    header.className = 'print-header';
    header.id = '__print-header__';

    let filterHtml = '';
    if (filters && Object.keys(filters).length > 0) {
        const filterEntries = Object.entries(filters)
            .filter(([, val]) => val && val !== 'All')
            .map(([key, val]) => `<span style="margin-right:16px"><strong>${key}:</strong> ${val}</span>`);
        if (filterEntries.length > 0) {
            filterHtml = `<p style="margin:4px 0;font-size:12px;color:#666">${filterEntries.join('')}</p>`;
        }
    }

    header.innerHTML = `
    <div style="border-bottom:2px solid #333;padding-bottom:8px;margin-bottom:16px">
      <h1 style="margin:0;font-size:18px;font-weight:700">${title}</h1>
      <p style="margin:4px 0 0;font-size:13px;color:#555">${dateLabel}</p>
      ${filterHtml}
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
