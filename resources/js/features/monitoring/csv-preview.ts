import type { ProductionPreviewResponse } from '@/types/contracts';
import { plural } from './format';
import type { PreviewRow } from './types';

type Summary = ProductionPreviewResponse['summary'];

/**
 * The rows a short preview shows: every error and replacement, then the
 * first other rows up to `limit`, in file order.
 */
export function visiblePreviewRows(
    rows: PreviewRow[],
    limit = 5,
): { visible: PreviewRow[]; hiddenCount: number } {
    const flagged = new Set(
        rows.filter(
            (row) => row.status === 'error' || row.status === 'replace',
        ),
    );
    let room = Math.max(limit - flagged.size, 0);
    const visible = rows.filter((row) => {
        if (flagged.has(row)) {
            return true;
        }

        if (room > 0) {
            room--;

            return true;
        }

        return false;
    });
    const byLine = (row: PreviewRow) => row.line ?? 0;

    return {
        visible: [...visible].sort((a, b) => byLine(a) - byLine(b)),
        hiddenCount: rows.length - visible.length,
    };
}

/** How many days a write would store. */
export function toWrite(summary: Summary): number {
    return summary.new + summary.replace;
}

/** „11 novih · 1 izmjena · 1 greška"; parts with 0 are left out. */
export function previewSummaryText(summary: Summary): string {
    const parts: string[] = [];

    if (summary.new > 0) {
        parts.push(
            `${summary.new} ${plural(summary.new, { one: 'novi', few: 'nova', other: 'novih' })}`,
        );
    }

    if (summary.replace > 0) {
        parts.push(
            `${summary.replace} ${plural(summary.replace, { one: 'izmjena', few: 'izmjene', other: 'izmjena' })}`,
        );
    }

    if (summary.unchanged > 0) {
        parts.push(`${summary.unchanged} bez promjene`);
    }

    if (summary.error > 0) {
        parts.push(
            `${summary.error} ${plural(summary.error, { one: 'greška', few: 'greške', other: 'grešaka' })}`,
        );
    }

    return parts.join(' · ');
}

/** „Upiši 12 dana", „Upiši 1 dan". */
export function writeButtonLabel(count: number): string {
    return `Upiši ${count} ${plural(count, { one: 'dan', few: 'dana', other: 'dana' })}`;
}

export function readFileText(file: File): Promise<string> {
    return new Promise((resolve, reject) => {
        const reader = new FileReader();
        reader.onload = () =>
            resolve(typeof reader.result === 'string' ? reader.result : '');
        reader.onerror = () => reject(reader.error ?? new Error('read'));
        reader.readAsText(file);
    });
}
