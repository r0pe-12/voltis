import { describe, expect, it } from 'vite-plus/test';
import { formatCompact, formatInputNumber, parseLocaleNumber } from './numbers';

describe('parseLocaleNumber', () => {
    it.each([
        ['5.000', 5000],
        ['5000', 5000],
        ['3,9', 3.9],
        ['1.234,5', 1234.5],
        [' 11 ', 11],
        ['3.9', 3.9],
        ['1.234.567', 1234567],
        ['45,50', 45.5],
    ])('parses %s', (input, expected) => {
        expect(parseLocaleNumber(input)).toBe(expected);
    });

    it.each(['', 'abc', '5.000 kWh', '1,2,3', '12.34.5'])(
        'rejects %s',
        (input) => {
            expect(parseLocaleNumber(input)).toBeNull();
        },
    );

    it('reads the dot after a leading zero as the decimal sign', () => {
        expect(parseLocaleNumber('0.500')).toBe(0.5);
        expect(parseLocaleNumber('0.250')).toBe(0.25);
        expect(parseLocaleNumber('-0.500')).toBe(-0.5);
        expect(parseLocaleNumber('00.500')).toBe(0.5);
        expect(parseLocaleNumber('0.5')).toBe(0.5);
        expect(parseLocaleNumber('1.500')).toBe(1500);
        expect(parseLocaleNumber('10.500')).toBe(10500);
        expect(parseLocaleNumber('0.500.000')).toBeNull();
        expect(parseLocaleNumber('0.500,5')).toBeNull();
    });

    it('reads a dot before exactly three digits as thousands', () => {
        expect(parseLocaleNumber('1.234')).toBe(1234);
        expect(parseLocaleNumber('11.000')).toBe(11000);
        expect(parseLocaleNumber('999.999')).toBe(999999);
        expect(parseLocaleNumber('1.234.567,89')).toBe(1234567.89);
    });

    it('reads a dot before any other number of digits as the decimal sign', () => {
        expect(parseLocaleNumber('1.23')).toBe(1.23);
        expect(parseLocaleNumber('1.2345')).toBe(1.2345);
        expect(parseLocaleNumber('1234.5')).toBe(1234.5);
        expect(parseLocaleNumber('0.5')).toBe(0.5);
    });

    it('reads a comma as the decimal sign', () => {
        expect(parseLocaleNumber('0,5')).toBe(0.5);
        expect(parseLocaleNumber('1000,5')).toBe(1000.5);
        expect(parseLocaleNumber('1234,567')).toBe(1234.567);
    });

    it('parses zero', () => {
        expect(parseLocaleNumber('0')).toBe(0);
        expect(parseLocaleNumber('0,0')).toBe(0);
        expect(parseLocaleNumber('0,00')).toBe(0);
        expect(parseLocaleNumber('000')).toBe(0);
    });

    it('parses negative numbers, so the form can refuse them itself', () => {
        expect(parseLocaleNumber('-5')).toBe(-5);
        expect(parseLocaleNumber('-3,9')).toBe(-3.9);
        expect(parseLocaleNumber('-1.234,5')).toBe(-1234.5);
        expect(parseLocaleNumber('-3.9')).toBe(-3.9);
    });

    it('never returns negative zero', () => {
        expect(parseLocaleNumber('-0')).toBe(0);
        expect(parseLocaleNumber('-0,0')).toBe(0);
    });

    it('ignores regular and non-breaking spaces', () => {
        expect(parseLocaleNumber('5 000')).toBe(5000);
        expect(parseLocaleNumber(' 5.000 ')).toBe(5000);
        expect(parseLocaleNumber('1 234,5')).toBe(1234.5);
        expect(parseLocaleNumber('5 000')).toBe(5000);
        expect(parseLocaleNumber(' 3,9 ')).toBe(3.9);
    });

    it.each([
        ' ',
        ' ',
        '-',
        ',',
        '.',
        ',5',
        '.5',
        '5,',
        '5.',
        '1.234.',
        '1..234',
        '1,234.5',
        '1.234,5,6',
        '1.23.456',
        '1234.567.890',
        '+5',
        '--5',
        '5-',
        '1e3',
        '0x10',
        'Infinity',
        'NaN',
        '5 kW',
        '€5',
        '٣',
    ])('rejects %j', (input) => {
        expect(parseLocaleNumber(input)).toBeNull();
    });

    it('rejects digits too long to be a finite number', () => {
        expect(parseLocaleNumber('9'.repeat(400))).toBeNull();
    });
});

describe('formatCompact and formatInputNumber', () => {
    it('formats input numbers', () => {
        expect(formatCompact(11, 1)).toBe('11');
        expect(formatCompact(3.905, 1)).toBe('3,9');
        expect(formatCompact(0.739, 3)).toBe('0,739');
        expect(formatInputNumber(5000)).toBe('5.000');
        expect(formatInputNumber(3.9)).toBe('3,9');
        expect(parseLocaleNumber(formatInputNumber(45.5))).toBe(45.5);
    });

    it('groups thousands with a dot from four digits on', () => {
        expect(formatCompact(5000, 0)).toBe('5.000');
        expect(formatCompact(1000, 1)).toBe('1.000');
        expect(formatCompact(9999, 2)).toBe('9.999');
        expect(formatCompact(999, 2)).toBe('999');
        expect(formatCompact(12345.6, 1)).toBe('12.345,6');
        expect(formatCompact(1234567.891, 2)).toBe('1.234.567,89');
        expect(formatInputNumber(1300)).toBe('1.300');
        expect(formatInputNumber(1234.5)).toBe('1.234,5');
    });

    it('prints only "." and "," as separators, never a space', () => {
        expect(formatCompact(1234567.891, 3)).toMatch(/^[\d.]+,\d+$/);
        expect(formatInputNumber(98765.43)).toMatch(/^[\d.]+,\d+$/);
    });

    it('drops trailing zeros and never pads decimals', () => {
        expect(formatCompact(3, 1)).toBe('3');
        expect(formatCompact(3.0, 3)).toBe('3');
        expect(formatCompact(3.5, 3)).toBe('3,5');
        expect(formatCompact(25.2, 1)).toBe('25,2');
        expect(formatInputNumber(45.5)).toBe('45,5');
        expect(formatInputNumber(45.123)).toBe('45,12');
    });

    it('rounds to the allowed decimals', () => {
        expect(formatCompact(3.96, 1)).toBe('4');
        expect(formatCompact(0.7394, 3)).toBe('0,739');
        expect(formatCompact(0.7396, 3)).toBe('0,74');
        expect(formatCompact(1280.4, 0)).toBe('1.280');
    });

    it('formats zero and negative numbers', () => {
        expect(formatCompact(0, 1)).toBe('0');
        expect(formatInputNumber(0)).toBe('0');
        expect(formatCompact(-3.9, 1)).toBe('-3,9');
        expect(formatCompact(-1234.5, 1)).toBe('-1.234,5');
        expect(formatInputNumber(-5000)).toBe('-5.000');
    });

    it('prints no minus sign for a value that rounds to zero', () => {
        expect(formatCompact(-0, 1)).toBe('0');
        expect(formatCompact(-0.04, 1)).toBe('0');
        expect(formatInputNumber(-0.004)).toBe('0');
        expect(formatCompact(-0.05, 1)).toBe('-0,1');
    });

    it.each([
        0, 0.5, 3.9, 11, 45.5, 999, 1000, 1234, 1234.5, 5000, 1234567.89,
        -1234.5,
    ])('reads back %s from the text it prints', (value) => {
        expect(parseLocaleNumber(formatInputNumber(value))).toBe(value);
    });
});
