import { parseLocaleNumber } from '@/features/assess';

const MONTHS = 12;

const METER_NUMBER_MAX = 40;

/** A number above zero as Montenegrins write it (`5.000`, `11,5`), or null. */
export function parsePositive(text: string): number | null {
    const value = parseLocaleNumber(text.trim());

    return value !== null && value > 0 ? value : null;
}

/** Twelve numbers (January first) apart by spaces or `;`, with a sum above 0. */
export function parseMonths(text: string): number[] | null {
    const parts = text.trim().split(/[\s;]+/);

    if (parts.length !== MONTHS) {
        return null;
    }

    const values = parts.map(parseLocaleNumber);

    if (values.some((value) => value === null || value < 0)) {
        return null;
    }

    const months = values as number[];

    return months.reduce((sum, value) => sum + value, 0) > 0 ? months : null;
}

/** The meter number from the bill: 1–40 characters after trimming. */
export function parseMeterNumber(text: string): string | null {
    const meter = text.trim();

    return meter.length >= 1 && meter.length <= METER_NUMBER_MAX ? meter : null;
}
