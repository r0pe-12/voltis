import { describe, expect, it } from 'vite-plus/test';
import type { Vec3 } from './camera';
import { energyDrawn, panelFlight } from './panel-flight';

const expectVec = (a: Vec3, e: Vec3) =>
    a.forEach((v, i) => expect(v).toBeCloseTo(e[i]));

describe('panel flight', () => {
    const home = {
        position: [1, 2, 3] as Vec3,
        rotation: [Math.PI / 6, 0, 0] as Vec3,
    };

    it('starts above the house, turned, at its own size', () => {
        const start = panelFlight(0, 0, home);

        expectVec(start.position, [-0.8, 9, -1]);
        expectVec(start.rotation, [0.6, 0, 0.3]);
        expect(start.scale).toBe(1);
    });

    it('lands on its place on the roof', () => {
        const landed = panelFlight(0, 0.3, home);

        expectVec(landed.position, [1, 2, 3]);
        expectVec(landed.rotation, [Math.PI / 6, 0, 0]);
        expect(landed.scale).toBeCloseTo(1);
    });

    it('starts the last panel later and higher', () => {
        expectVec(panelFlight(9, 0.3, home).position, [2.8, 14.4, -1]);
    });

    it('draws the energy line from t 0.5 to 0.85', () => {
        expect(energyDrawn(0.5)).toBe(0);
        expect(energyDrawn(0.675)).toBeCloseTo(0.5);
        expect(energyDrawn(0.9)).toBe(1);
    });
});
