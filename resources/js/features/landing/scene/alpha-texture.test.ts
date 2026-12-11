import { describe, expect, it } from 'vite-plus/test';
import { alphaTexture, gradientAt } from './alpha-texture';

describe('gradientAt', () => {
    const stops = [
        [0, 1],
        [0.3, 0.55],
        [1, 0],
    ] as const;

    it('interpolates between the stops and holds past the ends', () => {
        expect(gradientAt(stops, 0)).toBe(1);
        expect(gradientAt(stops, 0.15)).toBeCloseTo(0.775);
        expect(gradientAt(stops, 0.65)).toBeCloseTo(0.275);
        expect(gradientAt(stops, 1.2)).toBe(0);
    });
});

describe('alphaTexture', () => {
    it('writes white texels with the computed alpha, bottom row first', () => {
        const texture = alphaTexture(2, 2, (_, v) => (v < 0.5 ? 1 : 0.5));
        const data = texture.image.data as Uint8Array;

        expect(data.slice(0, 4)).toEqual(new Uint8Array([255, 255, 255, 255]));
        expect(data.slice(8, 12)).toEqual(new Uint8Array([255, 255, 255, 128]));
        expect(texture.generateMipmaps).toBe(true);
    });
});
