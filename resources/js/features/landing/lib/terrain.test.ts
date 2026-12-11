import { describe, expect, it } from 'vite-plus/test';
import type { Vec3 } from './camera';
import {
    cityLabelOpacity,
    heightUnits,
    montenegroCamera,
    settlementSize,
    terrariumHeight,
} from './terrain';

describe('terrain', () => {
    it('reads terrarium heights and exaggerates them', () => {
        expect(terrariumHeight(128, 0, 0)).toBe(0);
        expect(terrariumHeight(130, 10, 0)).toBe(522);
        expect(heightUnits(2870)).toBe(3);
    });

    it('sizes the lights of settlements by population', () => {
        expect(settlementSize(150799, 'city')).toBeCloseTo(8.99, 2);
        expect(settlementSize(1_000_000, 'city')).toBe(9);
        expect(settlementSize(null, 'village')).toBe(0.7);
        expect(settlementSize(null, 'town')).toBe(1.2);
    });

    it('shows city names at the top of the flight', () => {
        expect(cityLabelOpacity(0)).toBe(0);
        expect(cityLabelOpacity(1)).toBe(1);
    });

    it('flies up to the whole country', () => {
        const p: Vec3 = [-1.5, 0.4, 3.2];

        expect(montenegroCamera(0, false, p).position).toEqual([-1.5, 9, 19.2]);
        expect(montenegroCamera(1, false, p).position).toEqual([4, 82, 74]);
        expect(montenegroCamera(1, true, p).position).toEqual([4, 118, 84]);
        expect(montenegroCamera(1, true, p).fov).toBe(44);
        expect(montenegroCamera(1, false, p).fov).toBe(30);
    });
});
