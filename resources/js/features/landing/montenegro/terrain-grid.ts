import { heightUnits, SEA_LEVEL_M, TERRAIN } from '../lib/terrain';

/**
 * The grid of the relief without `three` or the DOM, shared by the page and
 * the worker that builds it (terrain-worker.ts).
 */

export type HeightGrid = {
    /** Width and height of the height map in pixels (2048 or 1024). */
    width: number;
    /** Metres above sea level, row by row from the north-west. */
    heights: Float32Array;
    /** 1 where the pixel is inside the border of Montenegro. */
    inside: Uint8Array;
};

/** Rows of the relief in one strip: one strip goes to the GPU per frame. */
export const STRIP_ROWS = 256;

/** The vertices of the mesh, ready for a `BufferGeometry`. */
export type GridMesh = {
    positions: Float32Array;
    uvs: Float32Array;
    index: Uint32Array;
};

/** Pixel of the height map nearest to a position of the 1,280 px frame. */
export function pixelIndex(grid: HeightGrid, px: number, py: number): number {
    const k = grid.width / TERRAIN.size;
    const at = (v: number) =>
        Math.min(grid.width - 1, Math.max(0, Math.round((v + 0.5) * k - 0.5)));

    return at(py) * grid.width + at(px);
}

/** Height in metres between the pixels, mixed from the four around. */
export function smoothHeightAt(
    grid: HeightGrid,
    px: number,
    py: number,
): number {
    const k = grid.width / TERRAIN.size;
    const last = grid.width - 1;
    const u = Math.min(last, Math.max(0, (px + 0.5) * k - 0.5));
    const v = Math.min(last, Math.max(0, (py + 0.5) * k - 0.5));
    const u0 = Math.floor(u);
    const v0 = Math.floor(v);
    const u1 = Math.min(last, u0 + 1);
    const v1 = Math.min(last, v0 + 1);
    const fu = u - u0;
    const fv = v - v0;
    const { heights: h, width: w } = grid;
    const top = h[v0 * w + u0] * (1 - fu) + h[v0 * w + u1] * fu;
    const bottom = h[v1 * w + u0] * (1 - fu) + h[v1 * w + u1] * fu;

    return top * (1 - fv) + bottom * fv;
}

/**
 * Land outside the border fades out and flattens from 34 to 49 units from
 * the middle, into the dark ground under it (the relief fades the same).
 */
export function edgeFade(x: number, z: number): number {
    return Math.min(1, Math.max(0, (Math.hypot(x, z) - 34) / 15));
}

/**
 * The mesh of `PlaneGeometry(world, world, segments, segments)` turned flat
 * (`rotateX(−π/2)`), each vertex lifted to its height: three times as high,
 * flattened far outside the border.
 */
export function buildGridMesh(grid: HeightGrid, segments: number): GridMesh {
    const { world, size } = TERRAIN;
    const row = segments + 1;
    const positions = new Float32Array(row * row * 3);
    const uvs = new Float32Array(row * row * 2);
    const index = new Uint32Array(segments * segments * 6);

    for (let iy = 0; iy < row; iy++) {
        const z = (iy / segments - 0.5) * world;

        for (let ix = 0; ix < row; ix++) {
            const x = (ix / segments - 0.5) * world;
            const px = (x / world + 0.5) * size;
            const py = (z / world + 0.5) * size;
            const metres = smoothHeightAt(grid, px, py);
            const land =
                metres > SEA_LEVEL_M &&
                grid.inside[pixelIndex(grid, px, py)] === 1;
            const i = iy * row + ix;
            positions[i * 3] = x;
            positions[i * 3 + 1] =
                heightUnits(Math.max(0, metres)) *
                (land ? 1 : 1 - edgeFade(x, z));
            positions[i * 3 + 2] = z;
            uvs[i * 2] = ix / segments;
            uvs[i * 2 + 1] = 1 - iy / segments;
        }
    }

    let k = 0;

    for (let iy = 0; iy < segments; iy++) {
        for (let ix = 0; ix < segments; ix++) {
            const a = iy * row + ix;
            const b = a + row;
            index[k++] = a;
            index[k++] = b;
            index[k++] = a + 1;
            index[k++] = b;
            index[k++] = b + 1;
            index[k++] = a + 1;
        }
    }

    return { positions, uvs, index };
}
