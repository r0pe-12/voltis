import type { ProductionError } from '@/types/contracts';
import { addDays, formatDecimal, localDate } from './format';
import type { PreviewRow } from './types';

type KwhInputError = 'empty' | 'not_a_number' | 'negative';

/**
 * kWh as people in Montenegro write it: `3,2` or `3.2`. A number with both
 * separators (`1.234,5`) or an exponent is refused, not guessed.
 */
export function parseKwh(
    input: string,
): { ok: true; value: number } | { ok: false; error: KwhInputError } {
    const text = input.trim();

    if (text === '') {
        return { ok: false, error: 'empty' };
    }

    if (!/^-?\d+([.,]\d+)?$/.test(text)) {
        return { ok: false, error: 'not_a_number' };
    }

    const value = Number(text.replace(',', '.'));

    return value < 0 ? { ok: false, error: 'negative' } : { ok: true, value };
}

export const KWH_INPUT_MESSAGES: Record<KwhInputError | 'future', string> = {
    empty: 'Upiši proizvodnju za taj dan.',
    not_a_number: 'Upiši broj, npr. 9,1.',
    negative: 'Proizvodnja ne može biti negativna.',
    future: 'Datum ne može biti u budućnosti.',
};

/** The server's verdict on a single day, said under the field. */
export const SINGLE_DAY_ROW_MESSAGES: Partial<Record<ProductionError, string>> =
    {
        negative_value: KWH_INPUT_MESSAGES.negative,
        future_day: KWH_INPUT_MESSAGES.future,
        exceeds_capacity:
            'To je više nego što sistem može proizvesti za jedan dan. Provjeri da li je vrijednost u kWh, a ne u Wh.',
        invalid_date: 'Datum nije ispravan.',
        invalid_number: KWH_INPUT_MESSAGES.not_a_number,
        empty_value: KWH_INPUT_MESSAGES.empty,
    };

const ROW_ERRORS: Record<ProductionError, string> = {
    invalid_format: 'red nije u obliku datum,kWh',
    invalid_date: 'neispravan datum',
    empty_value: 'prazna vrijednost',
    invalid_number: 'neispravan broj',
    negative_value: 'negativna vrijednost',
    future_day: 'dan u budućnosti',
    exceeds_capacity: 'više nego što sistem može dati za dan (Wh umjesto kWh?)',
    duplicate_day: 'dan se ponavlja u fajlu',
};

/** The state of a preview row; the same text for one day and for a CSV. */
export function rowStatusText(row: PreviewRow): string {
    switch (row.status) {
        case 'new':
            return 'novo';
        case 'replace':
            return row.previous_kwh === null
                ? 'zamjenjuje raniji unos'
                : `zamjenjuje raniji unos (${formatDecimal(row.previous_kwh, 1, 2)} kWh)`;
        case 'unchanged':
            return 'isto kao raniji unos';
        default:
            return `greška: ${row.error === null ? 'neispravan red' : ROW_ERRORS[row.error]}, red se preskače`;
    }
}

const DAY_PARAM = /^\d{4}-\d{2}-\d{2}$/;

/** `?dan=YYYY-MM-DD` when it is a real day up to today, else yesterday. */
export function initialEntryDay(search: string, now: Date): string {
    const today = localDate(now);
    const requested = new URLSearchParams(search).get('dan');

    if (
        requested !== null &&
        DAY_PARAM.test(requested) &&
        addDays(requested, 0) === requested &&
        requested <= today
    ) {
        return requested;
    }

    return addDays(today, -1);
}
