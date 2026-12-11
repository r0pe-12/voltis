import { readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vite-plus/test';
import type { PngImage } from './build-montenegro';
import {
    decodePng,
    encodePng,
    slimSettlements,
    stitchTiles,
    unfilterLine,
} from './build-montenegro';

describe('PNG', () => {
    it('reads back what it writes', () => {
        const img = {
            width: 3,
            height: 2,
            channels: 3 as const,
            data: Uint8Array.from([
                1, 2, 3, 40, 50, 60, 255, 0, 128, 9, 8, 7, 0, 0, 0, 200, 100,
                50,
            ]),
        };

        expect(decodePng(encodePng(img))).toEqual(img);
    });

    it('undoes the sub and Paeth filters', () => {
        expect(
            Array.from(
                unfilterLine(
                    1,
                    Uint8Array.from([10, 20, 30, 5, 5, 5]),
                    new Uint8Array(6),
                    3,
                ),
            ),
        ).toEqual([10, 20, 30, 15, 25, 35]);

        // Worked by hand: the first pixel takes the byte above (b), then
        // the left byte wins (a), the byte above, and the upper left (c).
        expect(
            Array.from(
                unfilterLine(
                    4,
                    Uint8Array.from([1, 1, 1, 2, 2, 2, 3, 3, 3]),
                    Uint8Array.from([10, 20, 30, 10, 80, 100, 7, 78, 0]),
                    3,
                ),
            ),
        ).toEqual([11, 21, 31, 13, 82, 102, 13, 83, 3]);
    });

    it('stitches tiles and drops the blue channel', () => {
        const tile = (value: number): PngImage => ({
            width: 2,
            height: 2,
            channels: 4,
            data: Uint8Array.from(
                Array.from({ length: 4 }, () => [
                    value,
                    value + 1,
                    99,
                    255,
                ]).flat(),
            ),
        });
        const out = stitchTiles(
            [
                { x: 0, y: 0, img: tile(10) },
                { x: 1, y: 0, img: tile(20) },
                { x: 0, y: 1, img: tile(30) },
                { x: 1, y: 1, img: tile(40) },
            ],
            2,
            2,
        );
        const at = (x: number, y: number) =>
            Array.from(out.data.subarray((y * 4 + x) * 3, (y * 4 + x) * 3 + 3));

        expect([out.width, out.height, out.channels]).toEqual([4, 4, 3]);
        expect(at(2, 2)).toEqual([40, 41, 0]);
        expect(at(1, 2)).toEqual([30, 31, 0]);
        expect(
            out.data.filter((_, i) => i % 3 === 2).every((b) => b === 0),
        ).toBe(true);
    });
});

describe('slimSettlements', () => {
    it('keeps position, population, city names and place', () => {
        const fc = JSON.parse(
            readFileSync(
                resolve(process.cwd(), 'docs/design/data/settlements.geojson'),
                'utf8',
            ),
        ) as GeoJSON.FeatureCollection;
        const slim = slimSettlements(fc);

        expect(slim[0]).toEqual([
            19.26211,
            42.44152,
            150799,
            'Podgorica',
            'city',
        ]);
        expect(slim).toHaveLength(1013);
    });
});
