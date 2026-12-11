import { describe, expect, it } from 'vite-plus/test';
import {
    addDays,
    aspectLabel,
    formatDecimal,
    instantHour,
    instantTime,
    kwhText,
    localDate,
    plural,
    roofFactParts,
} from './format';
import { roofFixture, roofsFixture } from './test-utils';

describe('format', () => {
    it('formats decimals the Montenegrin way', () => {
        expect(formatDecimal(9.947, 0, 2)).toBe('9,95');
        expect(formatDecimal(11.8, 0, 2)).toBe('11,8');
        expect(formatDecimal(3, 1, 1)).toBe('3,0');
        expect(formatDecimal(0.92, 2, 2)).toBe('0,92');
        expect(kwhText(10.721)).toBe('10,72 kWh');
        expect(kwhText(null)).toBe('—');
    });
    it('uses the Podgorica day, not the browser day', () => {
        expect(localDate(new Date('2026-12-04T09:45:49Z'))).toBe('2026-12-04');
        expect(localDate(new Date('2026-12-04T23:30:00Z'))).toBe('2026-12-05');
        expect(addDays('2026-12-05', -13)).toBe('2026-11-22');
        expect(addDays('2026-11-30', 1)).toBe('2026-12-01');
    });
    it('labels instants like the design', () => {
        expect(instantTime('2026-12-04T09:45:49Z')).toBe('10:45');
        expect(instantTime('2026-12-04T09:00:00Z')).toBe('10:00');
    });
    it('labels hours across daylight saving changes', () => {
        expect(instantHour('2026-12-04T10:00:00Z')).toBe('11');
        expect(instantHour('2026-10-25T10:00:00Z')).toBe('11');
        expect(instantHour('2026-03-29T10:00:00Z')).toBe('12');
    });
    it('picks Montenegrin plural forms', () => {
        const dan = { one: 'dan', few: 'dana', other: 'dana' };
        const greska = { one: 'greška', few: 'greške', other: 'grešaka' };
        expect([1, 21, 3, 12].map((n) => plural(n, dan))).toEqual([
            'dan',
            'dan',
            'dana',
            'dana',
        ]);
        expect([1, 2, 5, 11].map((n) => plural(n, greska))).toEqual([
            'greška',
            'greške',
            'grešaka',
            'grešaka',
        ]);
    });
    it('names the side a roof faces', () => {
        expect(aspectLabel(54)).toBe('jugozapad');
        expect(aspectLabel(-2)).toBe('jug');
        expect(aspectLabel(-90)).toBe('istok');
        expect(aspectLabel(180)).toBe('sjever');
        expect(aspectLabel(-180)).toBe('sjever');
    });
    it('describes the roof in parts that each carry a source', () => {
        expect(roofFactParts(roofFixture)).toEqual({
            kwp: '3,9 kWp',
            shape: 'dvovodni krov, nagib 30°',
            aspect: 'gleda na jugozapad',
        });
        expect(roofFactParts(roofsFixture.roofs[1])).toEqual({
            kwp: '10 kWp',
            shape: 'ravan krov, nagib 0°',
            aspect: null,
        });
    });
});
