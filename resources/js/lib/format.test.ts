import { describe, expect, it } from 'vite-plus/test';
import {
    formatDate,
    formatDayMonth,
    formatEur,
    formatKwh,
    formatNumber,
} from './format';

describe('formatNumber', () => {
    it('formats numbers the Montenegrin way', () => {
        expect(formatNumber(1280.4)).toBe('1.280');
        expect(formatNumber(3.9, 1)).toBe('3,9');
        expect(formatNumber(4994)).toBe('4.994');
    });

    it('groups thousands and keeps the requested decimals', () => {
        expect(formatNumber(1234567.891, 2)).toBe('1.234.567,89');
        expect(formatNumber(159.93, 2)).toBe('159,93');
        expect(formatNumber(11, 1)).toBe('11,0');
        expect(formatNumber(-1280.4)).toBe('-1.280');
        expect(formatNumber(-0.2)).toBe('0');
        expect(formatNumber(-0.004, 2)).toBe('0,00');
        expect(formatNumber(-0.05, 1)).toBe('-0,1');
    });
});

describe('formatKwh and formatEur', () => {
    it('adds the unit after the number', () => {
        expect(formatKwh(4994)).toBe('4.994 kWh');
        expect(formatKwh(3.94, 1)).toBe('3,9 kWh');
        expect(formatEur(3900)).toBe('3.900 €');
        expect(formatEur(12.5, 2)).toBe('12,50 €');
    });
});

describe('formatDate and formatDayMonth', () => {
    it('formats an instant in Europe/Podgorica without spaces', () => {
        expect(formatDate('2026-12-04T09:45:49Z')).toBe('4.12.2026.');
        expect(formatDayMonth('2026-12-03T09:25:00Z')).toBe('3.12.');
    });

    it('uses the local day, not the UTC day', () => {
        expect(formatDate('2026-12-31T23:30:00Z')).toBe('1.1.2027.');
        expect(formatDayMonth('2026-06-30T22:30:00Z')).toBe('1.7.');
    });

    it('keeps a calendar day as it is', () => {
        expect(formatDate('2026-11-26')).toBe('26.11.2026.');
        expect(formatDayMonth('2026-12-03')).toBe('3.12.');
    });

    it('returns text that is no date unchanged instead of throwing', () => {
        expect(formatDate('12.2024.')).toBe('12.2024.');
        expect(formatDayMonth('nepoznato')).toBe('nepoznato');
    });
});
