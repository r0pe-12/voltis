import { expect, it } from 'vite-plus/test';
import { measure } from '../test/pdf';
import { fitText } from './text';

it('wraps text inside the given width', () => {
    expect(fitText('Ulica Slobode 12', 400, 10, 'regular', measure)).toEqual([
        'Ulica Slobode 12',
    ]);
    const lines = fitText(
        'Bulevar '.repeat(30).trim(),
        200,
        10,
        'regular',
        measure,
    );
    expect(lines.length).toBeGreaterThan(1);
    lines.forEach((l) =>
        expect(measure(l, 10, 'regular')).toBeLessThanOrEqual(200),
    );
    expect(fitText('x'.repeat(100), 100, 10, 'regular', measure).join('')).toBe(
        'x'.repeat(100),
    );
    expect(fitText('', 100, 10, 'regular', measure)).toEqual(['']);
});
