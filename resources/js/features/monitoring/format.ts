/**
 * Hours, numbers, range days and plurals for the monitoring screens, always
 * in Europe/Podgorica and with Montenegrin numbers. Dates come from
 * `@/lib/format` (`formatDayMonth`, `formatDate`).
 */
import type { RoofFacts } from './types';

const LOCALE = 'sr-Latn-ME';

const TIME_ZONE = 'Europe/Podgorica';

const timeParts = new Intl.DateTimeFormat('en-GB', {
    timeZone: TIME_ZONE,
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
});

const dayParts = new Intl.DateTimeFormat('en-CA', {
    timeZone: TIME_ZONE,
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
});

const pluralRules = new Intl.PluralRules(LOCALE);

function part(
    parts: Intl.DateTimeFormatPart[],
    type: Intl.DateTimeFormatPartTypes,
): string {
    return parts.find((candidate) => candidate.type === type)?.value ?? '';
}

/** `(9.947, 0, 2)` → `9,95`; groups with a dot (`1.280`). */
export function formatDecimal(
    value: number,
    minFractionDigits: number,
    maxFractionDigits: number,
): string {
    return new Intl.NumberFormat('en-US', {
        minimumFractionDigits: minFractionDigits,
        maximumFractionDigits: maxFractionDigits,
        useGrouping: 'always',
    })
        .formatToParts(value)
        .map((piece) => {
            switch (piece.type) {
                case 'group':
                    return '.';
                case 'decimal':
                    return ',';
                default:
                    return piece.value;
            }
        })
        .join('');
}

/** `10.721` → `10,72 kWh`; no value → `—`. */
export function kwhText(value: number | null): string {
    return value === null ? '—' : `${formatDecimal(value, 0, 2)} kWh`;
}

/** The Podgorica calendar day of an instant, `YYYY-MM-DD`. */
export function localDate(at: Date): string {
    const parts = dayParts.formatToParts(at);

    return `${part(parts, 'year')}-${part(parts, 'month')}-${part(parts, 'day')}`;
}

/** A calendar day moved by whole days. */
export function addDays(date: string, days: number): string {
    const [year, month, day] = date.split('-').map(Number);

    return new Date(Date.UTC(year, month - 1, day + days))
        .toISOString()
        .slice(0, 10);
}

/** `2026-12-04T09:45:49Z` → `10:45`. */
export function instantTime(iso: string): string {
    const parts = timeParts.formatToParts(new Date(iso));

    return `${part(parts, 'hour')}:${part(parts, 'minute')}`;
}

/** `2026-12-04T10:00:00Z` → `11` (the local hour, no leading zero). */
export function instantHour(iso: string): string {
    return String(Number(part(timeParts.formatToParts(new Date(iso)), 'hour')));
}

/** The Montenegrin form of a word for a count (`1 dan`, `3 dana`). */
export function plural(
    n: number,
    forms: { one: string; few: string; other: string },
): string {
    const category = pluralRules.select(n);

    if (category === 'one') {
        return forms.one;
    }

    return category === 'few' ? forms.few : forms.other;
}

const SIDES = [
    'jug',
    'jugozapad',
    'zapad',
    'sjeverozapad',
    'sjever',
    'sjeveroistok',
    'istok',
    'jugoistok',
];

/** The side a roof faces; 0° is south, positive towards west. */
export function aspectLabel(aspectDeg: number): string {
    const sector = Math.floor((aspectDeg + 22.5) / 45);

    return SIDES[((sector % 8) + 8) % 8];
}

const ROOF_TYPES: Record<RoofFacts['roof_type'], string> = {
    flat: 'ravan',
    mono: 'jednovodni',
    gable: 'dvovodni',
};

/** The parts of a roof's subtitle; each is shown with its own source. */
export function roofFactParts(roof: RoofFacts): {
    kwp: string;
    shape: string;
    aspect: string | null;
} {
    const tilt = Math.round(roof.tilt_deg.value);

    return {
        kwp: `${formatDecimal(roof.kwp.value, 0, 1)} kWp`,
        shape: `${ROOF_TYPES[roof.roof_type]} krov, nagib ${tilt}°`,
        aspect:
            tilt === 0
                ? null
                : `gleda na ${aspectLabel(roof.aspect_deg.value)}`,
    };
}
