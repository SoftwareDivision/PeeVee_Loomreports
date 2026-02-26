import { format, parseISO } from 'date-fns';

/**
 * Returns the current date and time in UTC as a Javascript Date object.
 * Note that JS Date objects fundamentally represent a specific moment in time (UTC),
 * but most methods return local time components.
 */
export const getUtcNow = () => new Date();

/**
 * Parses an ISO string (from the backend) or a Date object into a UTC string.
 * This ensures consistent formatting across the application, ignoring local timezone.
 */
export const formatUtcDateString = (dateInput: Date | string, formatString: string = 'yyyy-MM-dd') => {
    // If it's a string, we expect it to be an ISO string (e.g. 2026-02-25T00:00:00Z)
    const date = typeof dateInput === 'string' ? parseISO(dateInput) : dateInput;

    return format(
        new Date(date.getTime() + date.getTimezoneOffset() * 60000),
        formatString
    );
};

/**
 * Formats a Date payload to be sent to the backend, strictly retaining the UTC representation.
 */
export const getUtcPayloadDateString = (dateInput: Date | string) => {
    const d = typeof dateInput === 'string' ? new Date(dateInput) : dateInput;
    // Format to yyyy-MM-dd using UTC methods
    const year = d.getUTCFullYear();
    const month = String(d.getUTCMonth() + 1).padStart(2, '0');
    const day = String(d.getUTCDate()).padStart(2, '0');
    return `${year}-${month}-${day}`;
};
