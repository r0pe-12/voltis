/**
 * The time of day of an assessment, always in Europe/Podgorica, next to
 * the date that `formatDate` prints.
 */

import { formatDate } from '@/lib/format';

const LOCALE = 'sr-Latn-ME';

const TIME_ZONE = 'Europe/Podgorica';

const timeParts = new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    numberingSystem: 'latn',
});

/**
 * The hour and minute of an instant in Europe/Podgorica as `HH:mm`, or null
 * for text that is no date. The digits are put together here rather than
 * taken from the runtime's locale data, so every browser prints the same.
 */
function localTime(iso: string): string | null {
    const instant = new Date(iso);

    if (Number.isNaN(instant.getTime())) {
        return null;
    }

    const parts = timeParts.formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
        (
            parts.find((candidate) => candidate.type === type)?.value ?? ''
        ).padStart(2, '0');

    return `${part('hour')}:${part('minute')}`;
}

/**
 * `2026-12-04T09:45:49Z` → `10:45`; text that is no date comes back
 * unchanged, so a bad value never breaks the page.
 */
export function formatTime(iso: string): string {
    return localTime(iso) ?? iso;
}

/**
 * `2026-12-04T09:45:49Z` → `4.12.2026. u 10:45`; text that is no date
 * comes back unchanged.
 */
export function formatDateTime(iso: string): string {
    const time = localTime(iso);

    return time === null ? iso : `${formatDate(iso)} u ${time}`;
}
