/// <reference lib="webworker" />
import { TERRAIN, terrainPixel, terrariumHeight } from '../lib/terrain';
import type { GridMesh, HeightGrid } from './terrain-grid';
import { buildGridMesh, STRIP_ROWS } from './terrain-grid';

/**
 * Loads chapter 7 off the main thread, so the scroll never waits on it
 * (MOTION §2.4, §7): decodes the height map and the baked relief, fills the
 * border into a mask and builds the grid of the mesh. Everything comes back
 * as transferables.
 */

export type TerrainRequest = {
    heights: string;
    relief: string;
    border: [number, number][];
    segments: number;
};

export type TerrainResponse =
    | {
          ok: true;
          grid: HeightGrid;
          mesh: GridMesh;
          /** The relief, flipped for WebGL, in strips from the bottom row. */
          strips: ImageBitmap[];
          reliefWidth: number;
      }
    | { ok: false; error: string };

async function bitmap(url: string, flip: boolean): Promise<ImageBitmap> {
    const blob = await fetch(url).then((r) => {
        if (!r.ok) {
            throw new Error(`${url}: ${r.status}`);
        }

        return r.blob();
    });

    return createImageBitmap(blob, {
        imageOrientation: flip ? 'flipY' : 'from-image',
        premultiplyAlpha: 'none',
        colorSpaceConversion: 'none',
    });
}

function context(width: number): OffscreenCanvasRenderingContext2D {
    const canvas = new OffscreenCanvas(width, width);
    const context2d = canvas.getContext('2d', { willReadFrequently: true });

    if (context2d === null) {
        throw new Error('No 2D canvas in the worker.');
    }

    return context2d;
}

function readHeights(image: ImageBitmap): Float32Array {
    const width = image.width;
    const context2d = context(width);
    context2d.drawImage(image, 0, 0);
    const pixels = context2d.getImageData(0, 0, width, width).data;
    const heights = new Float32Array(width * width);

    for (let i = 0; i < heights.length; i++) {
        heights[i] = terrariumHeight(
            pixels[i * 4],
            pixels[i * 4 + 1],
            pixels[i * 4 + 2],
        );
    }

    return heights;
}

/** The border filled into a mask of the height map's size. */
function borderMask(ring: [number, number][], width: number): Uint8Array {
    const context2d = context(width);
    const k = width / TERRAIN.size;
    context2d.beginPath();
    ring.forEach(([lng, lat], i) => {
        const [px, py] = terrainPixel(lng, lat);
        const x = (px + 0.5) * k;
        const y = (py + 0.5) * k;

        if (i === 0) {
            context2d.moveTo(x, y);
        } else {
            context2d.lineTo(x, y);
        }
    });
    context2d.closePath();
    context2d.fillStyle = '#fff';
    context2d.fill();
    const pixels = context2d.getImageData(0, 0, width, width).data;
    const inside = new Uint8Array(width * width);

    for (let i = 0; i < inside.length; i++) {
        inside[i] = pixels[i * 4 + 3] > 127 ? 1 : 0;
    }

    return inside;
}

self.onmessage = async (event: MessageEvent<TerrainRequest>) => {
    const { heights, relief, border, segments } = event.data;

    try {
        const [heightImage, reliefImage] = await Promise.all([
            bitmap(heights, false),
            // WebGL wants the first row at the bottom.
            bitmap(relief, true),
        ]);
        const width = heightImage.width;
        const grid: HeightGrid = {
            width,
            heights: readHeights(heightImage),
            inside: borderMask(border, width),
        };
        heightImage.close();
        const mesh = buildGridMesh(grid, segments);
        const reliefWidth = reliefImage.width;
        const strips = await Promise.all(
            Array.from(
                { length: Math.ceil(reliefImage.height / STRIP_ROWS) },
                (_, i) =>
                    createImageBitmap(
                        reliefImage,
                        0,
                        i * STRIP_ROWS,
                        reliefWidth,
                        Math.min(
                            STRIP_ROWS,
                            reliefImage.height - i * STRIP_ROWS,
                        ),
                    ),
            ),
        );
        reliefImage.close();
        const response: TerrainResponse = {
            ok: true,
            grid,
            mesh,
            strips,
            reliefWidth,
        };
        self.postMessage(response, [
            grid.heights.buffer,
            grid.inside.buffer,
            mesh.positions.buffer,
            mesh.uvs.buffer,
            mesh.index.buffer,
            ...strips,
        ]);
    } catch (error) {
        const response: TerrainResponse = {
            ok: false,
            error: error instanceof Error ? error.message : String(error),
        };
        self.postMessage(response);
    }
};
