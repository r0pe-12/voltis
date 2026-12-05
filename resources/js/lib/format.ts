/**
 * Number and date formatting for the UI: Montenegrin (`sr-Latn-ME`)
 * numbers (1.280; 3,9) and dates without spaces (4.12.2026.; 3.12.),
 * as in the design, always in Europe/Podgorica.
 */

const LOCALE = 'sr-Latn-ME';

const TIME_ZONE = 'Europe/Podgorica';

const CALENDAR_DAY = /^(\d{4})-(\d{2})-(\d{2})$/;

const numberFormats = new Map<number, Intl.NumberFormat>();

const dateParts = new Intl.DateTimeFormat(LOCALE, {
    timeZone: TIME_ZONE,
    day: 'numeric',
    month: 'numeric',
    year: 'numeric',
    numberingSystem: 'latn',
});

function numberFormat(decimals: number): Intl.NumberFormat {
    let format = numberFormats.get(decimals);

    if (format === undefined) {
        format = new Intl.NumberFormat(LOCALE, {
            minimumFractionDigits: decimals,
            maximumFractionDigits: decimals,
            useGrouping: 'always',
            numberingSystem: 'latn',
        });
        numberFormats.set(decimals, format);
    }

    return format;
}

/**
 * `1280.4` → `1.280`, `(3.9, 1)` → `3,9`. The separators are set here
 * rather than taken from the runtime's locale data, so every browser
 * prints the same text. A value that rounds to zero has no minus sign.
 */
export function formatNumber(value: number, decimals = 0): string {
    const parts = numberFormat(decimals).formatToParts(value);
    const roundsToZero = parts.every(
        (part) =>
            (part.type !== 'integer' && part.type !== 'fraction') ||
            /^0+$/.test(part.value),
    );

    return parts
        .map((part) => {
            switch (part.type) {
                case 'group':
                    return '.';
                case 'decimal':
                    return ',';
                case 'minusSign':
                    return roundsToZero ? '' : '-';
                default:
                    return part.value;
            }
        })
        .join('');
}

/** `4994` → `4.994 kWh`. */
export function formatKwh(value: number, decimals = 0): string {
    return `${formatNumber(value, decimals)} kWh`;
}

/** `3900` → `3.900 €`. */
export function formatEur(value: number, decimals = 0): string {
    return `${formatNumber(value, decimals)} €`;
}

/**
 * The local day of an instant (`2026-12-04T09:45:49Z`) in Europe/Podgorica,
 * or a calendar day (`2026-12-03`) as it is; null for text that is no date.
 */
function localDay(
    iso: string,
): { day: number; month: number; year: number } | null {
    const calendarDay = CALENDAR_DAY.exec(iso);

    if (calendarDay !== null) {
        return {
            year: Number(calendarDay[1]),
            month: Number(calendarDay[2]),
            day: Number(calendarDay[3]),
        };
    }

    const instant = new Date(iso);

    if (Number.isNaN(instant.getTime())) {
        return null;
    }

    const parts = dateParts.formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes): number =>
        Number(parts.find((candidate) => candidate.type === type)?.value);

    return { day: part('day'), month: part('month'), year: part('year') };
}

/**
 * `2026-12-04T09:45:49Z` → `4.12.2026.`; text that is no date comes back
 * unchanged, so a bad value never breaks the page.
 */
export function formatDate(iso: string): string {
    const date = localDay(iso);

    return date === null ? iso : `${date.day}.${date.month}.${date.year}.`;
}

/** `2026-12-03` → `3.12.`; text that is no date comes back unchanged. */
export function formatDayMonth(iso: string): string {
    const date = localDay(iso);

    return date === null ? iso : `${date.day}.${date.month}.`;
}
