/**
 * Builds the data of chapter 7 once (docs/design/MOTION.md §2.4): fetches the
 * 25 AWS terrarium tiles (z 9, x 281–285, y 186–190) into a fresh temporary
 * folder, stitches them into one 1280 × 1280 PNG height map and copies the
 * OpenStreetMap border and settlements from docs/design/data/ into
 * public/landing/. The browser never calls AWS.
 *
 *     node resources/js/features/landing/scripts/build-montenegro.ts
 *
 * One file without relative imports, run by Node 24 directly; the pure
 * functions are exported for the tests. PNG reading and writing is just
 * what the tiles need (8-bit RGB/RGBA, no interlace), on `node:zlib`.
 */
import {
    copyFileSync,
    mkdirSync,
    mkdtempSync,
    readFileSync,
    writeFileSync,
} from 'node:fs';
import { tmpdir } from 'node:os';
import { dirname, join, resolve } from 'node:path';
import { fileURLToPath } from 'node:url';
import { crc32, deflateSync, inflateSync } from 'node:zlib';

export type PngImage = {
    width: number;
    height: number;
    channels: 3 | 4;
    data: Uint8Array;
};

const SIGNATURE = Uint8Array.from([137, 80, 78, 71, 13, 10, 26, 10]);

/** The Paeth predictor of the PNG specification. */
function paeth(a: number, b: number, c: number): number {
    const p = a + b - c;
    const pa = Math.abs(p - a);
    const pb = Math.abs(p - b);
    const pc = Math.abs(p - c);

    if (pa <= pb && pa <= pc) {
        return a;
    }

    return pb <= pc ? b : c;
}

/**
 * One scanline without its filter: `line` is the filtered bytes (without
 * the filter type byte), `prev` the line above, already unfiltered.
 */
export function unfilterLine(
    type: 0 | 1 | 2 | 3 | 4,
    line: Uint8Array,
    prev: Uint8Array,
    bpp: number,
): Uint8Array {
    const out = new Uint8Array(line.length);

    for (let i = 0; i < line.length; i++) {
        const a = i >= bpp ? out[i - bpp] : 0;
        const b = prev[i] ?? 0;
        const c = i >= bpp ? (prev[i - bpp] ?? 0) : 0;
        let predictor = 0;

        switch (type) {
            case 1:
                predictor = a;
                break;
            case 2:
                predictor = b;
                break;
            case 3:
                predictor = Math.floor((a + b) / 2);
                break;
            case 4:
                predictor = paeth(a, b, c);
                break;
        }

        out[i] = (line[i] + predictor) & 255;
    }

    return out;
}

/** An 8-bit RGB or RGBA PNG without interlace, as the terrain tiles are. */
export function decodePng(buf: Uint8Array): PngImage {
    if (!SIGNATURE.every((byte, i) => buf[i] === byte)) {
        throw new Error('Not a PNG file.');
    }

    const view = new DataView(buf.buffer, buf.byteOffset, buf.byteLength);
    const idat: Uint8Array[] = [];
    let width = 0;
    let height = 0;
    let channels: 3 | 4 = 3;

    for (let at = SIGNATURE.length; at < buf.length;) {
        const length = view.getUint32(at);
        const type = String.fromCharCode(...buf.subarray(at + 4, at + 8));
        const body = buf.subarray(at + 8, at + 8 + length);

        if (type === 'IHDR') {
            width = view.getUint32(at + 8);
            height = view.getUint32(at + 12);
            const [depth, colour, , , interlace] = body.subarray(8, 13);

            if (depth !== 8 || (colour !== 2 && colour !== 6) || interlace) {
                throw new Error(
                    `Unsupported PNG: depth ${depth}, colour ${colour}, interlace ${interlace}.`,
                );
            }

            channels = colour === 6 ? 4 : 3;
        } else if (type === 'IDAT') {
            idat.push(body);
        } else if (type === 'IEND') {
            break;
        }

        at += 12 + length;
    }

    const raw = inflateSync(Buffer.concat(idat));
    const stride = width * channels;
    const data = new Uint8Array(stride * height);
    let prev: Uint8Array = new Uint8Array(stride);

    for (let y = 0; y < height; y++) {
        const start = y * (stride + 1);
        const line = unfilterLine(
            raw[start] as 0 | 1 | 2 | 3 | 4,
            raw.subarray(start + 1, start + 1 + stride),
            prev,
            channels,
        );
        data.set(line, y * stride);
        prev = line;
    }

    return { width, height, channels, data };
}

function chunk(type: string, body: Uint8Array): Uint8Array {
    const out = new Uint8Array(12 + body.length);
    const view = new DataView(out.buffer);
    view.setUint32(0, body.length);
    out.set(
        Array.from(type, (ch) => ch.charCodeAt(0)),
        4,
    );
    out.set(body, 8);
    view.setUint32(8 + body.length, crc32(out.subarray(4, 8 + body.length)));

    return out;
}

/** An 8-bit RGB PNG, every line with filter 0. */
export function encodePng(img: {
    width: number;
    height: number;
    channels: 3;
    data: Uint8Array;
}): Uint8Array {
    const stride = img.width * 3;
    const raw = new Uint8Array((stride + 1) * img.height);

    for (let y = 0; y < img.height; y++) {
        raw.set(
            img.data.subarray(y * stride, (y + 1) * stride),
            y * (stride + 1) + 1,
        );
    }

    const header = new Uint8Array(13);
    const view = new DataView(header.buffer);
    view.setUint32(0, img.width);
    view.setUint32(4, img.height);
    header.set([8, 2, 0, 0, 0], 8);

    return Buffer.concat([
        SIGNATURE,
        chunk('IHDR', header),
        chunk('IDAT', deflateSync(raw, { level: 9 })),
        chunk('IEND', new Uint8Array(0)),
    ]);
}

/**
 * The tiles side by side (`x`, `y` count tiles from the top left) in one
 * RGB image. The blue channel holds fractions of a metre: it is set to 0,
 * which keeps metres and makes the file much smaller.
 */
export function stitchTiles(
    tiles: { x: number; y: number; img: PngImage }[],
    cols: number,
    rows: number,
): { width: number; height: number; channels: 3; data: Uint8Array } {
    const tileW = tiles[0].img.width;
    const tileH = tiles[0].img.height;
    const width = cols * tileW;
    const height = rows * tileH;
    const data = new Uint8Array(width * height * 3);

    for (const { x, y, img } of tiles) {
        for (let row = 0; row < tileH; row++) {
            for (let col = 0; col < tileW; col++) {
                const from = (row * tileW + col) * img.channels;
                const to = ((y * tileH + row) * width + x * tileW + col) * 3;
                data[to] = img.data[from];
                data[to + 1] = img.data[from + 1];
                data[to + 2] = 0;
            }
        }
    }

    return { width, height, channels: 3, data };
}

/**
 * Half the size: every 2 × 2 block of heights becomes its mean, written
 * back as a terrarium pixel in whole metres (blue 0).
 */
export function halveHeights(img: {
    width: number;
    height: number;
    channels: 3;
    data: Uint8Array;
}): { width: number; height: number; channels: 3; data: Uint8Array } {
    const width = Math.floor(img.width / 2);
    const height = Math.floor(img.height / 2);
    const data = new Uint8Array(width * height * 3);
    const metres = (x: number, y: number) => {
        const i = (y * img.width + x) * 3;

        return img.data[i] * 256 + img.data[i + 1] + img.data[i + 2] / 256;
    };

    for (let y = 0; y < height; y++) {
        for (let x = 0; x < width; x++) {
            const sum =
                metres(2 * x, 2 * y) +
                metres(2 * x + 1, 2 * y) +
                metres(2 * x, 2 * y + 1) +
                metres(2 * x + 1, 2 * y + 1);
            const value = Math.round(sum / 4);
            const i = (y * width + x) * 3;
            data[i] = value >> 8;
            data[i + 1] = value & 255;
        }
    }

    return { width, height, channels: 3, data };
}

type Place = 'city' | 'town' | 'village';

export type SlimSettlement = [
    number,
    number,
    number | null,
    string | null,
    Place,
];

const round5 = (value: number): number => Math.round(value * 1e5) / 1e5;

/**
 * The settlements as small tuples: longitude, latitude (5 decimals),
 * population, the name of a city (the only names shown) and the place.
 */
export function slimSettlements(
    fc: GeoJSON.FeatureCollection,
): SlimSettlement[] {
    return fc.features.map((feature) => {
        const [lng, lat] = (feature.geometry as GeoJSON.Point).coordinates;
        const { population, name, place } = (feature.properties ?? {}) as {
            population?: unknown;
            name?: unknown;
            place: Place;
        };

        return [
            round5(lng),
            round5(lat),
            typeof population === 'number' ? population : null,
            place === 'city' && typeof name === 'string' ? name : null,
            place,
        ];
    });
}

const TILE_URL = (x: number, y: number) =>
    `https://s3.amazonaws.com/elevation-tiles-prod/terrarium/9/${x}/${y}.png`;

const X0 = 281;

const Y0 = 186;

const TILES = 5;

/** The height map may take at most this much (plan, Task 11 Step 4). */
const MAX_PNG_BYTES = 1.2 * 1024 * 1024;

async function main() {
    const root = resolve(
        dirname(fileURLToPath(import.meta.url)),
        '../../../../..',
    );
    const downloads = mkdtempSync(join(tmpdir(), 'voltis-terrain-'));
    const tiles: { x: number; y: number; img: PngImage }[] = [];

    for (let x = 0; x < TILES; x++) {
        for (let y = 0; y < TILES; y++) {
            const response = await fetch(TILE_URL(X0 + x, Y0 + y));

            if (!response.ok) {
                throw new Error(`Tile ${X0 + x}/${Y0 + y}: ${response.status}`);
            }

            const bytes = new Uint8Array(await response.arrayBuffer());
            writeFileSync(join(downloads, `${X0 + x}-${Y0 + y}.png`), bytes);
            tiles.push({ x, y, img: decodePng(bytes) });
        }
    }

    const terrain = join(root, 'public/landing/terrain');
    const data = join(root, 'public/landing/data');
    mkdirSync(terrain, { recursive: true });
    mkdirSync(data, { recursive: true });

    const stitched = stitchTiles(tiles, TILES, TILES);
    let png = encodePng(stitched);

    if (png.length > MAX_PNG_BYTES) {
        // Too large for the 3D budget: 640 × 640, each pixel a 2 × 2 mean.
        png = encodePng(halveHeights(stitched));
    }

    writeFileSync(join(terrain, 'montenegro-z9.png'), png);
    copyFileSync(
        join(root, 'docs/design/data/montenegro-border.geojson'),
        join(data, 'montenegro-border.geojson'),
    );
    const settlements = JSON.parse(
        readFileSync(
            join(root, 'docs/design/data/settlements.geojson'),
            'utf8',
        ),
    ) as GeoJSON.FeatureCollection;
    writeFileSync(
        join(data, 'settlements.json'),
        JSON.stringify(slimSettlements(settlements)),
    );

    console.log(
        `Tiles in ${downloads}; montenegro-z9.png ${decodePng(png).width} px, ${png.length} bytes, ${settlements.features.length} settlements.`,
    );
}

if (
    process.argv[1] !== undefined &&
    resolve(process.argv[1]) === fileURLToPath(import.meta.url)
) {
    await main();
}
