import { addMonths, parseISO } from 'date-fns';
import { MONTHS } from '../copy';

const kwFormat = new Intl.NumberFormat('sr-Latn-ME', {
    maximumFractionDigits: 1,
});

const podgoricaDay = new Intl.DateTimeFormat('en-CA', {
    timeZone: 'Europe/Podgorica',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

const ROMAN_NUMERAL = /^[IVXLC]+$/;

/** `3.9` → `3,9`, `11` → `11`. */
export function formatKw(value: number): string {
    return kwFormat.format(value);
}

/** `2026-12-04` → `4.12.2026.` */
export function formatDotDate(isoDate: string): string {
    const [year, month, day] = isoDate.slice(0, 10).split('-').map(Number);

    return `${day}.${month}.${year}.`;
}

/** Today in Podgorica as `YYYY-MM-DD`. */
export function todayIso(now: Date): string {
    return podgoricaDay.format(now);
}

/** `('2026-12-04', 2)` → `februar 2027.` */
export function monthYearAfter(isoDate: string, months: number): string {
    const date = addMonths(parseISO(isoDate), months);

    return `${MONTHS[date.getMonth()]} ${date.getFullYear()}.`;
}

/**
 * eMapa writes places in capitals (`PODGORICA III`): such a name gets a capital
 * first letter per word, Roman numerals stay. Any other name is unchanged.
 */
export function formatPlaceName(text: string): string {
    const allCapitals =
        text === text.toLocaleUpperCase('sr-Latn-ME') &&
        text !== text.toLocaleLowerCase('sr-Latn-ME');

    if (!allCapitals) {
        return text;
    }

    return text
        .split(' ')
        .map((word) =>
            ROMAN_NUMERAL.test(word)
                ? word
                : word.charAt(0) +
                  word.slice(1).toLocaleLowerCase('sr-Latn-ME'),
        )
        .join(' ');
}
