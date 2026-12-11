import { expect, it } from 'vite-plus/test';
import { measure } from '../test/pdf';
import { FlowWriter } from './flow';
import { PAGE } from './types';

function writer(): FlowWriter {
    return new FlowWriter({
        title: 'T',
        measure,
        header: {
            kind: 'form',
            left: 'CEDIS',
            heading: 'Naslov',
            code: '153-DEV-001',
        },
    });
}

it('breaks pages and numbers them in the form header', () => {
    const w = writer();
    for (let i = 0; i < 80; i++) {
        w.field(`Polje ${i}:`, i % 2 ? `vrijednost ${i}` : '');
    }
    const doc = w.finish();
    const texts = doc.ops.filter((o) => o.kind === 'text');

    expect(doc.pageCount).toBeGreaterThanOrEqual(2);
    expect(texts.map((t) => t.text)).toContain(`Strana 2 od ${doc.pageCount}`);
    texts.forEach((t) => {
        expect(t.y).toBeGreaterThanOrEqual(30);
        expect(t.x + measure(t.text, t.size, t.weight)).toBeLessThanOrEqual(
            PAGE.width - PAGE.marginX + 0.01,
        );
    });
    expect(
        texts.filter((t) =>
            t.text.startsWith('Pripremljeno po obrascu 153-DEV v1'),
        ).length,
    ).toBe(doc.pageCount);
    expect(texts.some((t) => t.text === 'vrijednost 0')).toBe(false);
});

it('draws a line for an empty field', () => {
    const doc = writer().field('Broj:', '').finish();
    const body = doc.ops.filter(
        (o) => !(o.kind === 'text' && o.chrome) && o.kind !== 'rect',
    );

    expect(body.filter((o) => o.kind === 'line')).toHaveLength(1);
    expect(
        body
            .filter((o) => o.kind === 'text')
            .map((o) => (o.kind === 'text' ? o.text : '')),
    ).toEqual(['Broj:']);
});

it('wraps a long cell inside its column', () => {
    const doc = writer()
        .table([['Kratko', 'a'.repeat(40) + ' ' + 'b '.repeat(80)]], [150, 200])
        .finish();
    const cellTexts = doc.ops.filter(
        (o) => o.kind === 'text' && !o.chrome && o.text !== 'Kratko',
    );

    expect(cellTexts.length).toBeGreaterThan(1);
    cellTexts.forEach((o) => {
        if (o.kind === 'text') {
            expect(o.x).toBeGreaterThanOrEqual(PAGE.marginX + 150);
            expect(o.x + measure(o.text, o.size, o.weight)).toBeLessThanOrEqual(
                PAGE.marginX + 350,
            );
        }
    });
});

it('keeps the order and state of choices', () => {
    const doc = writer()
        .choices([
            { label: 'a) prvi', checked: false },
            { label: 'b) drugi', checked: true },
            { label: 'v) treći', checked: false },
        ])
        .finish();

    expect(
        doc.ops.flatMap((o) => (o.kind === 'mark' ? [o.checked] : [])),
    ).toEqual([false, true, false]);
});
