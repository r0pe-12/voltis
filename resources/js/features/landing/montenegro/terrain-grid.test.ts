import { describe, expect, it } from 'vite-plus/test';
import { heightUnits } from '../lib/terrain';
import type { HeightGrid } from './terrain-grid';
import { buildGridMesh, smoothHeightAt } from './terrain-grid';

/** A 4 × 4 height map: inside the border everywhere, heights by column. */
function grid(inside: 0 | 1 = 1): HeightGrid {
    const width = 4;
    const heights = new Float32Array(width * width);

    for (let i = 0; i < heights.length; i++) {
        heights[i] = (i % width) * 100;
    }

    return {
        width,
        heights,
        inside: new Uint8Array(width * width).fill(inside),
    };
}

describe('terrain grid', () => {
    it('mixes heights between pixels', () => {
        // Pixel centres of a 4 px map sit at 159.5, 479.5 … of the 1,280 px frame.
        expect(smoothHeightAt(grid(), 159.5, 159.5)).toBeCloseTo(0);
        expect(smoothHeightAt(grid(), 319.5, 159.5)).toBeCloseTo(50);
        expect(smoothHeightAt(grid(), 2000, 159.5)).toBeCloseTo(300);
    });

    it('builds a flat-laid plane lifted to the heights', () => {
        const { positions, uvs, index } = buildGridMesh(grid(), 2);

        expect(positions).toHaveLength(9 * 3);
        expect(index).toHaveLength(2 * 2 * 6);
        // The north-west corner: x −50, z −50, uv (0, 1).
        expect([positions[0], positions[2]]).toEqual([-50, -50]);
        expect([uvs[0], uvs[1]]).toEqual([0, 1]);
        // The south-east corner: x 50, z 50, uv (1, 0), the highest column.
        expect([positions[24], positions[26]]).toEqual([50, 50]);
        expect([uvs[16], uvs[17]]).toEqual([1, 0]);
        expect(positions[25]).toBeCloseTo(heightUnits(300));
    });

    it('flattens land outside the border far from the middle', () => {
        const { positions } = buildGridMesh(grid(0), 2);

        // The corner is 70 units out: past the 49 unit fade, so flat.
        expect(positions[25]).toBe(0);
        // The middle stays at its height.
        expect(positions[13]).toBeCloseTo(heightUnits(150));
    });
});
