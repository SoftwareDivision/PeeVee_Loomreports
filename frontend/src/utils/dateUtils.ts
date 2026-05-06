import { format } from 'date-fns';

/**
 * Returns the current local date as a Date object.
 */
export const getUtcNow = () => new Date();

/**
 * Converts a JS Date (or ISO string) to a local-time YYYY-MM-DD string.
 * Use this when building API query params or form default dates.
 * Uses local date components — NOT UTC — to avoid off-by-one day for IST users.
 */
export const formatDateParam = (d: Date | string): string => {
    const date = typeof d === 'string'
        ? (d.includes('T') ? new Date(d) : new Date(`${d}T00:00:00`))
        : d;
    const y = date.getFullYear();
    const m = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
};

/**
 * Parses a DateOnly string from the backend ("2026-02-26" or "2026-02-26T00:00:00")
 * into a local Date object at midnight. Use this before calling date-fns format().
 * Avoids UTC parse shift: new Date("2026-02-26") = UTC midnight = previous day in IST.
 */
export const parseDateOnly = (dateStr: string): Date =>
    new Date(dateStr.includes('T') ? dateStr : `${dateStr}T00:00:00`);

/**
 * Parses a yyyy-MM-dd string from an <input type="date"> as LOCAL midnight.
 * new Date('2024-04-10') parses as UTC → shows Apr 11 in IST. This fixes it.
 */
export const parseInputDate = (value: string): Date => {
    const [y, m, d] = value.split('-').map(Number);
    return new Date(y, m - 1, d);
};

/**
 * @deprecated Use formatDateParam instead.
 * Formats a Date payload to be sent to the backend using UTC methods.
 */
// payload formatting.
export const getUtcPayloadDateString = (dateInput: Date | string) => {
    const d = typeof dateInput === 'string' 
        ? (dateInput.includes('T') ? new Date(dateInput) : new Date(`${dateInput}T00:00:00`)) 
        : dateInput;
    const year = d.getFullYear();
    const month = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};

/**
 * @deprecated Use parseDateOnly() + date-fns format() instead.
 */
export const formatUtcDateString = (dateInput: Date | string, formatString: string = 'yyyy-MM-dd') => {
    const date = typeof dateInput === 'string' ? new Date(`${dateInput.split('T')[0]}T00:00:00`) : dateInput;
    return format(date, formatString);
};
