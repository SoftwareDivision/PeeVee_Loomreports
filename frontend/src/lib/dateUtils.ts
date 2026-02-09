/**
 * Format a Date object to ISO string format for API calls (YYYY-MM-DD)
 */
export function formatDateForApi(date: Date): string {
    const year = date.getFullYear();
    const month = String(date.getMonth() + 1).padStart(2, '0');
    const day = String(date.getDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
}

/**
 * Parse a date string from the API
 */
export function parseDateFromApi(dateString: string): Date {
    return new Date(dateString);
}
