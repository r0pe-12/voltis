import { describe, expect, it } from 'vite-plus/test';
import { sunAt, sunDirection, timeOfDayLabel } from './sun-path';

describe('sun path', () => {
    it('points at the sun from its azimuth and elevation', () => {
        const s = sunDirection(180, 45);

        expect(s[0]).toBeCloseTo(0);
        expect(s[1]).toBeCloseTo(0.7071);
        expect(s[2]).toBeCloseTo(0.7071);
    });

    it('follows the chapters', () => {
        expect(sunAt(0.2).azimuthDeg).toBeCloseTo(180);
        expect(sunAt(0.2).elevationDeg).toBeCloseTo(57);
        expect(sunAt(0.2).intensity).toBeCloseTo(3.2);
        expect(sunAt(0)).toMatchObject({
            azimuthDeg: 95,
            elevationDeg: -6,
            intensity: 0.05,
        });
        expect(sunAt(0.36)).toMatchObject({
            azimuthDeg: 180,
            elevationDeg: 45,
            intensity: 3.2,
            color: '#FFF4E0',
        });
    });

    it('carries the sun over a chapter boundary without a jump', () => {
        const before = sunAt(0.2799999);
        const after = sunAt(0.28);

        expect(after.azimuthDeg).toBeCloseTo(before.azimuthDeg, 2);
        expect(after.elevationDeg).toBeCloseTo(before.elevationDeg, 2);
        expect(after.intensity).toBeCloseTo(before.intensity, 2);
        expect(sunAt(0.28 + 0.16 * 0.35).elevationDeg).toBeCloseTo(45);
    });

    it('labels the time bar of chapter 2', () => {
        expect(timeOfDayLabel(0)).toBe('06:00');
        expect(timeOfDayLabel(1)).toBe('18:00');
        expect(timeOfDayLabel(0.3125)).toBe('09:45');
        expect(timeOfDayLabel(0.5)).toBe('12:00');
    });
});
