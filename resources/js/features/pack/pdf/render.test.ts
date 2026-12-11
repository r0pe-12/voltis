import fontkit from '@pdf-lib/fontkit';
import { PDFDocument } from 'pdf-lib';
import { expect, it } from 'vite-plus/test';
import { testFonts } from '../test/fonts';
import { createMeasure } from './fonts';
import { renderPdf } from './render';
import type { PdfDoc } from './types';

it('embeds a font with Montenegrin letters', async () => {
    const doc: PdfDoc = {
        title: 'Zahtjev 153-DEV-001',
        pageCount: 2,
        ops: [
            {
                kind: 'text',
                page: 0,
                x: 56,
                y: 700,
                text: 'Đurović Šćepan Čedo, „navodnici", cos φ, ≤ 16 kW',
                size: 10,
                weight: 'regular',
            },
            {
                kind: 'text',
                page: 1,
                x: 56,
                y: 700,
                text: 'Podaci o elektrani: đ ž',
                size: 11,
                weight: 'bold',
            },
            {
                kind: 'rect',
                page: 0,
                x: 56,
                y: 600,
                width: 100,
                height: 20,
                thickness: 0.5,
            },
            {
                kind: 'line',
                page: 1,
                x1: 56,
                y1: 650,
                x2: 200,
                y2: 650,
                thickness: 0.5,
            },
            { kind: 'mark', page: 0, x: 56, y: 550, size: 8, checked: true },
        ],
    };

    const bytes = await renderPdf(doc, testFonts(), '2026-12-04');
    const loaded = await PDFDocument.load(bytes);

    expect(new TextDecoder().decode(bytes.slice(0, 5))).toBe('%PDF-');
    expect(loaded.getPageCount()).toBe(2);
    expect(loaded.getTitle()).toBe(doc.title);
    expect(loaded.getAuthor()).toBeUndefined();
    expect(bytes.length).toBeLessThan(400_000);
});

it('measures real glyph widths', () => {
    const measure = createMeasure(testFonts());

    expect(measure('Đ', 10, 'regular')).toBeGreaterThan(0);
    expect(measure('Đurović', 10, 'regular')).toBeGreaterThan(
        measure('Đ', 10, 'regular'),
    );
});

it('covers every letter the forms use', () => {
    const fonts = testFonts();

    for (const bytes of [fonts.regular, fonts.bold]) {
        const face = fontkit.create(bytes);

        for (const character of 'čćđšžČĆĐŠŽφ„“”–·≤°•') {
            expect(
                face.hasGlyphForCodePoint(character.codePointAt(0)!),
                character,
            ).toBe(true);
        }
    }
});
