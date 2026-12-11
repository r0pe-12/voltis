import { describe, expect, it } from 'vite-plus/test';
import type { Vec3 } from './camera';
import { houseCameraAt, mouseYawPitch, viewOffset } from './camera';

const expectVec = (a: Vec3, e: Vec3) =>
    a.forEach((v, i) => expect(v).toBeCloseTo(e[i]));

describe('house camera', () => {
    it('starts every chapter at its key shot', () => {
        expectVec(houseCameraAt(0).position, [22, 9, 25]);
        expectVec(houseCameraAt(0).target, [0, 2, 0]);
        expectVec(houseCameraAt(0.12).position, [20, 11, 24]);
        expectVec(houseCameraAt(0.28).position, [14, 15, 19]);
        expectVec(houseCameraAt(0.6).target, [0, 2.6, 0]);
    });

    it('shifts the view so the house sits right of the text', () => {
        expect(viewOffset(false, 1440, 900)).toEqual([
            1440, 900, -288, 18, 1440, 900,
        ]);
    });

    it('shifts the view on a phone so the house meets the text below it', () => {
        expect(viewOffset(true, 390, 840)).toEqual([
            390, 840, 0, 140, 390, 840,
        ]);
    });

    it('follows the mouse only at the top of the story', () => {
        expect(mouseYawPitch({ x: 1, y: 1 }, 0)).toEqual({
            yawDeg: 4,
            pitchDeg: 2,
        });
        expect(mouseYawPitch({ x: 1, y: 1 }, 0.09).yawDeg).toBeCloseTo(2);
        expect(mouseYawPitch({ x: 1, y: 1 }, 0.12).yawDeg).toBe(0);
    });
});
