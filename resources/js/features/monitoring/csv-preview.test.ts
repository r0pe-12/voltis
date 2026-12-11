import { expect, it } from 'vite-plus/test';
import {
    previewSummaryText,
    toWrite,
    visiblePreviewRows,
    writeButtonLabel,
} from './csv-preview';
import { previewFixture } from './test-utils';

it('keeps errors and replacements visible', () => {
    const { visible, hiddenCount } = visiblePreviewRows(previewFixture.rows);
    expect(visible.map((r) => r.day)).toEqual([
        '2026-11-21',
        '2026-11-22',
        '2026-11-23',
        '2026-11-24',
        '2026-11-27',
    ]);
    expect(hiddenCount).toBe(8);
});

it('summarises the preview', () => {
    expect(toWrite(previewFixture.summary)).toBe(12);
    expect(previewSummaryText(previewFixture.summary)).toBe(
        '11 novih · 1 izmjena · 1 greška',
    );
    expect(
        previewSummaryText({ new: 1, replace: 0, unchanged: 2, error: 2 }),
    ).toBe('1 novi · 2 bez promjene · 2 greške');
    expect(writeButtonLabel(12)).toBe('Upiši 12 dana');
    expect(writeButtonLabel(1)).toBe('Upiši 1 dan');
});
