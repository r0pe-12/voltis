import { expect } from 'vite-plus/test';
import type { Measure, PdfDoc } from '../pdf/types';

/** Fake measure: half the font size per character. */
export const measure: Measure = (text, size) => text.length * size * 0.5;

/** Text of every body op (no header, no footer), joined by spaces. */
export function bodyText(doc: PdfDoc): string {
    return doc.ops
        .filter((op) => op.kind === 'text' && op.chrome !== true)
        .map((op) => (op.kind === 'text' ? op.text : ''))
        .join(' ');
}

/** Each needle appears after the previous one. */
export function expectInOrder(haystack: string, needles: string[]): void {
    let from = 0;

    for (const needle of needles) {
        const index = haystack.indexOf(needle, from);
        expect(
            index,
            `"${needle}" after position ${from} in: ${haystack.slice(from, from + 200)}`,
        ).toBeGreaterThanOrEqual(0);
        from = index + needle.length;
    }
}

/** States of the check boxes, in order. */
export function marks(doc: PdfDoc): boolean[] {
    return doc.ops.flatMap((op) => (op.kind === 'mark' ? [op.checked] : []));
}
