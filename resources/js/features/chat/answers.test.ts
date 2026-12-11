import { describe, expect, it } from 'vite-plus/test';
import { parseMeterNumber, parseMonths, parsePositive } from './answers';

describe('answers', () => {
    it.each([
        ['5.000', 5000],
        ['11', 11],
        ['11,5', 11.5],
        ['45,50', 45.5],
    ])('reads %s', (text, value) => expect(parsePositive(text)).toBe(value));

    it.each(['0', '-3', 'abc', '', '5.000 kWh'])('rejects %s', (text) =>
        expect(parsePositive(text)).toBeNull(),
    );

    it('reads twelve months', () => {
        expect(
            parseMonths('246 273 409 468 533 569 620 578 460 374 244 219'),
        ).toEqual([246, 273, 409, 468, 533, 569, 620, 578, 460, 374, 244, 219]);
        expect(
            parseMonths(
                '1.234,5;300;300;300;300;300;300;300;300;300;300;300',
            )?.[0],
        ).toBe(1234.5);
    });

    it.each([
        '246 273 409 468 533 569 620 578 460 374 244',
        '0 0 0 0 0 0 0 0 0 0 0 0',
        '1 2 3 4 5 6 7 8 9 10 11 x',
    ])('rejects months %s', (text) => expect(parseMonths(text)).toBeNull());

    it('reads a meter number', () => {
        expect(parseMeterNumber(' 12345678 ')).toBe('12345678');
        expect(parseMeterNumber('')).toBeNull();
        expect(parseMeterNumber('x'.repeat(41))).toBeNull();
    });
});
