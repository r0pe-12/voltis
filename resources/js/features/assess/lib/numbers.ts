/**
 * Numbers the way the form reads and prints them: Montenegrin (`sr-Latn-ME`)
 * text such as `5.000` or `3,9`, with `.` for thousands and `,` for decimals.
 */

const LOCALE = 'sr-Latn-ME';

const SPACES = /[  ]/g;

const GROUPED = /^-?\d{1,3}(\.\d{3})+(,\d+)?$/;

const DECIMAL_COMMA = /^-?\d+(,\d+)?$/;

const DECIMAL_DOT = /^-?\d+\.\d+$/;

/** A first group of zeros (`0.500`) groups no thousands. */
const LEADING_ZERO_GROUP = /^-?0+\./;

const compactFormats = new Map<number, Intl.NumberFormat>();

function compactFormat(maxDecimals: number): Intl.NumberFormat {
    let format = compactFormats.get(maxDecimals);

    if (format === undefined) {
        format = new Intl.NumberFormat(LOCALE, {
            maximumFractionDigits: maxDecimals,
            useGrouping: 'always',
            numberingSystem: 'latn',
        });
        compactFormats.set(maxDecimals, format);
    }

    return format;
}

/**
 * The plain decimal text (`1234.5`) of what the user typed, or null when it
 * is no number: `5.000` and `1.234,5` have thousands dots, `3,9` a decimal
 * comma, and a dot that groups no thousands (`3.9`) is the decimal sign.
 * After a leading zero the dot is always the decimal sign (`0.500` is 0,5).
 */
function normalizeLocaleNumber(text: string): string | null {
    if (LEADING_ZERO_GROUP.test(text)) {
        return DECIMAL_DOT.test(text) ? text : null;
    }

    if (GROUPED.test(text)) {
        return text.replaceAll('.', '').replace(',', '.');
    }

    if (DECIMAL_COMMA.test(text)) {
        return text.replace(',', '.');
    }

    if (DECIMAL_DOT.test(text)) {
        return text;
    }

    return null;
}

/**
 * `5.000` → `5000`, `3,9` → `3.9`, `1.234,5` → `1234.5`; null for text that
 * is not a number. Regular and non-breaking spaces are ignored, and the
 * result is never negative zero or infinite.
 */
export function parseLocaleNumber(input: string): number | null {
    const normalized = normalizeLocaleNumber(input.replace(SPACES, ''));

    if (normalized === null) {
        return null;
    }

    const value = Number(normalized);

    if (!Number.isFinite(value)) {
        return null;
    }

    return value === 0 ? 0 : value;
}

/**
 * `(3.905, 1)` → `3,9`, `(11, 1)` → `11`, `(5000, 2)` → `5.000`: at most
 * `maxDecimals` decimals and no trailing zeros. As in `formatNumber`, the
 * separators are set here rather than taken from the runtime's locale data,
 * and a value that rounds to zero has no minus sign.
 */
export function formatCompact(value: number, maxDecimals: number): string {
    const parts = compactFormat(maxDecimals).formatToParts(value);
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

/** `5000` → `5.000`, `45.5` → `45,5`: the text a form field starts with. */
export function formatInputNumber(value: number): string {
    return formatCompact(value, 2);
}
