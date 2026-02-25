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
    <div style="text-align: center; border-bottom: 2px solid #333; padding-bottom: 12px; margin-bottom: 20px; font-family: 'Times New Roman', serif;">
      <h2 style="margin: 0; font-size: 20px; font-weight: 700; text-transform: uppercase;">Pee Vee Textiles Ltd. JAMB</h2>
      <h3 style="margin: 4px 0; font-size: 16px; font-weight: 600; text-transform: uppercase;">Weaving Division</h3>
      <h1 style="margin: 8px 0; font-size: 22px; font-weight: 800; text-decoration: underline;">${title}</h1>
      <div style="display: flex; justify-content: space-between; align-items: flex-end; margin-top: 10px;">
        <p style="margin: 0; font-size: 14px; font-weight: 600;">Date: ${dateLabel}</p>
        ${filterHtml ? `<div style="text-align: right;">${filterHtml}</div>` : ''}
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
