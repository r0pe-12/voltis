import type * as GeoJSON from 'geojson';
import { describe, expect, it } from 'vite-plus/test';
import {
    compassBearing,
    destination,
    distanceM,
    isSimpleRing,
    maxRadiusM,
    metresPerDegree,
    outerRing,
    polygonAreaM2,
    ringCentroid,
} from './geo';
import type { LngLat } from './geo';
import { rectangle, SHOWCASE_RING } from './test-utils/shapes';

const showcase: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [SHOWCASE_RING],
};

describe('geo', () => {
    it('measures the showcase roof within 1 % of PostGIS', () => {
        expect(
            Math.abs(polygonAreaM2(showcase) - 159.93) / 159.93,
        ).toBeLessThan(0.01);
    });

    it('finds the showcase centroid', () => {
        const [lng, lat] = ringCentroid(SHOWCASE_RING);

        expect(lng).toBeCloseTo(19.27725, 4);
        expect(lat).toBeCloseTo(42.43227, 4);
    });

    it('walks and measures back', () => {
        const c: LngLat = [19.27725, 42.43227];
        const p = destination(c, 234, 24.5);

        expect(compassBearing(c, p)).toBeCloseTo(234, 1);
        expect(distanceM(c, p)).toBeCloseTo(24.5, 1);
    });

    it('rejects a butterfly ring', () => {
        expect(
            isSimpleRing([
                [0, 0],
                [1, 1],
                [1, 0],
                [0, 1],
                [0, 0],
            ]),
        ).toBe(false);
        expect(isSimpleRing(SHOWCASE_RING)).toBe(true);
    });
});

describe('geo, beyond the plan', () => {
    const centre: LngLat = [19.26, 42.44];

    it('scales degrees to metres by latitude', () => {
        expect(metresPerDegree(0)).toEqual({ x: 111320, y: 110574 });
        expect(metresPerDegree(60).x).toBeCloseTo(55660, 6);
        expect(metresPerDegree(60).y).toBe(110574);
    });

    it('measures the showcase roof as 160,10 m² on the sphere', () => {
        expect(polygonAreaM2(showcase)).toBeCloseTo(160.1, 1);
    });

    it('measures the same area whichever way the ring winds', () => {
        const reversed: GeoJSON.Polygon = {
            type: 'Polygon',
            coordinates: [[...SHOWCASE_RING].reverse()],
        };

        expect(polygonAreaM2(reversed)).toBeCloseTo(polygonAreaM2(showcase), 6);
    });

    it('measures a ring that is not closed like a closed one', () => {
        const open: GeoJSON.Polygon = {
            type: 'Polygon',
            coordinates: [SHOWCASE_RING.slice(0, -1)],
        };

        expect(polygonAreaM2(open)).toBeCloseTo(polygonAreaM2(showcase), 6);
    });

    it('measures a 20 × 10 m rectangle as about 200 m²', () => {
        const area = polygonAreaM2(rectangle(centre, 20, 10, 30));

        expect(Math.abs(area - 200) / 200).toBeLessThan(0.01);
    });

    it('subtracts holes from the area', () => {
        const outer = rectangle(centre, 20, 10, 30);
        const hole = rectangle(centre, 10, 4, 30);
        const withHole: GeoJSON.Polygon = {
            type: 'Polygon',
            coordinates: [
                outer.coordinates[0],
                [...hole.coordinates[0]].reverse(),
            ],
        };

        expect(polygonAreaM2(withHole)).toBeCloseTo(
            polygonAreaM2(outer) - polygonAreaM2(hole),
            6,
        );
        expect(polygonAreaM2(withHole)).toBeLessThan(polygonAreaM2(outer));
    });

    it('gives no area to a polygon without a ring or with a degenerate one', () => {
        expect(polygonAreaM2({ type: 'Polygon', coordinates: [] })).toBe(0);
        expect(
            polygonAreaM2({
                type: 'Polygon',
                coordinates: [
                    [
                        [19.26, 42.44],
                        [19.27, 42.44],
                    ],
                ],
            }),
        ).toBe(0);
    });

    it('puts the centroid of a rectangle in its centre, closed or not', () => {
        const ring = rectangle(centre, 60, 40, 25).coordinates[0] as LngLat[];

        for (const candidate of [ring, ring.slice(0, -1)]) {
            const [lng, lat] = ringCentroid(candidate);

            expect(lng).toBeCloseTo(centre[0], 9);
            expect(lat).toBeCloseTo(centre[1], 9);
        }
    });

    it('weighs the centroid by area, not by the number of vertices', () => {
        // Extra vertices crowd the east side; the centre must not move.
        const ring: LngLat[] = [
            [19.26, 42.44],
            [19.261, 42.44],
            [19.261, 42.44025],
            [19.261, 42.4405],
            [19.261, 42.44075],
            [19.261, 42.441],
            [19.26, 42.441],
            [19.26, 42.44],
        ];
        const [lng, lat] = ringCentroid(ring);

        expect(lng).toBeCloseTo(19.2605, 7);
        expect(lat).toBeCloseTo(42.4405, 7);
    });

    it('keeps compass bearings in [0, 360)', () => {
        const c: LngLat = [19.27725, 42.43227];

        expect(compassBearing(c, destination(c, 0, 20))).toBe(0);
        expect(compassBearing(c, destination(c, 90, 20))).toBeCloseTo(90, 9);
        expect(compassBearing(c, destination(c, 180, 20))).toBeCloseTo(180, 9);
        expect(compassBearing(c, destination(c, 270, 20))).toBeCloseTo(270, 9);
        expect(compassBearing(c, destination(c, 359.5, 20))).toBeCloseTo(
            359.5,
            9,
        );
        expect(compassBearing(c, destination(c, 2, 20))).toBeCloseTo(2, 9);
    });

    it('walks exactly the asked distance', () => {
        const c: LngLat = [19.27725, 42.43227];

        for (const bearing of [0, 54, 144.4, 234, 300]) {
            expect(distanceM(c, destination(c, bearing, 48.56))).toBeCloseTo(
                48.56,
                9,
            );
        }

        expect(distanceM(c, c)).toBe(0);
    });

    it('accepts simple rings and rejects crossing ones, closed or not', () => {
        const ring = rectangle(centre, 20, 10, 30).coordinates[0] as LngLat[];

        expect(isSimpleRing(ring)).toBe(true);
        expect(isSimpleRing(ring.slice(0, -1))).toBe(true);
        expect(isSimpleRing(SHOWCASE_RING.slice(0, -1))).toBe(true);
        expect(
            isSimpleRing([
                [0, 0],
                [1, 1],
                [1, 0],
                [0, 1],
            ]),
        ).toBe(false);
        // The last vertex pulls an edge back across the first one.
        expect(
            isSimpleRing([
                [19.26, 42.44],
                [19.261, 42.44],
                [19.261, 42.441],
                [19.2605, 42.4395],
            ]),
        ).toBe(false);
    });

    it('rejects a ring that touches itself', () => {
        expect(
            isSimpleRing([
                [0, 0],
                [2, 0],
                [2, 2],
                [1, 0],
                [0, 2],
            ]),
        ).toBe(false);
    });

    it('reads a vertex repeated in place as one vertex', () => {
        // A double click puts two vertices on the same spot.
        expect(
            isSimpleRing([
                [0, 0],
                [1, 0],
                [1, 0],
                [1, 1],
                [0, 1],
            ]),
        ).toBe(true);
        expect(
            isSimpleRing([
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 1],
                [0, 1],
            ]),
        ).toBe(true);
        // The same at the seam of a closed ring.
        expect(
            isSimpleRing([
                [0, 0],
                [0, 0],
                [1, 0],
                [1, 1],
                [0, 1],
                [0, 0],
                [0, 0],
            ]),
        ).toBe(true);

        const ring = SHOWCASE_RING.slice(0, -1);
        const doubled = ring.flatMap((point): LngLat[] => [point, point]);

        expect(isSimpleRing(doubled)).toBe(true);
    });

    it('still rejects a crossing ring with a repeated vertex', () => {
        expect(
            isSimpleRing([
                [0, 0],
                [1, 1],
                [1, 1],
                [1, 0],
                [0, 1],
            ]),
        ).toBe(false);
    });

    it('does not count a repeated vertex towards the three a ring needs', () => {
        expect(
            isSimpleRing([
                [0, 0],
                [1, 1],
                [1, 1],
            ]),
        ).toBe(false);
        expect(
            isSimpleRing([
                [0, 0],
                [0, 0],
                [1, 1],
                [0, 0],
            ]),
        ).toBe(false);
        expect(
            isSimpleRing([
                [0, 0],
                [0, 0],
                [0, 0],
            ]),
        ).toBe(false);
    });

    it('measures a ring with a repeated vertex like the ring without it', () => {
        const ring = SHOWCASE_RING.slice(0, -1);
        const doubled = [
            ...ring.flatMap((point): LngLat[] => [point, point]),
            ring[0],
        ];
        const [lng, lat] = ringCentroid(doubled);
        const [expectedLng, expectedLat] = ringCentroid(SHOWCASE_RING);

        expect(
            polygonAreaM2({ type: 'Polygon', coordinates: [doubled] }),
        ).toBeCloseTo(polygonAreaM2(showcase), 6);
        expect(lng).toBeCloseTo(expectedLng, 9);
        expect(lat).toBeCloseTo(expectedLat, 9);
    });

    it('refuses to invent a centroid for a ring without vertices', () => {
        expect(() => ringCentroid([])).toThrow(RangeError);
    });

    it('puts the centroid of a point or a line in the middle of its vertices', () => {
        expect(ringCentroid([[19.26, 42.44]])).toEqual([19.26, 42.44]);

        const [lng, lat] = ringCentroid([
            [19.26, 42.44],
            [19.262, 42.442],
        ]);

        expect(lng).toBeCloseTo(19.261, 9);
        expect(lat).toBeCloseTo(42.441, 9);
    });

    it('does not call fewer than three vertices a ring', () => {
        expect(isSimpleRing([])).toBe(false);
        expect(isSimpleRing([[0, 0]])).toBe(false);
        expect(
            isSimpleRing([
                [0, 0],
                [1, 1],
            ]),
        ).toBe(false);
        expect(
            isSimpleRing([
                [0, 0],
                [1, 1],
                [0, 0],
            ]),
        ).toBe(false);
    });

    it('measures the farthest vertex from the centre', () => {
        const ring = rectangle(centre, 60, 40, 0).coordinates[0] as LngLat[];

        expect(maxRadiusM(ring, centre)).toBeCloseTo(36.06, 2);
        expect(maxRadiusM([], centre)).toBe(0);
        expect(
            maxRadiusM(SHOWCASE_RING, ringCentroid(SHOWCASE_RING)),
        ).toBeLessThan(12);
    });
});

describe('outerRing', () => {
    it('gives the outer ring of a polygon as plain positions', () => {
        expect(outerRing(showcase)).toEqual(SHOWCASE_RING);
    });

    it('drops the altitude and ignores the holes', () => {
        const polygon: GeoJSON.Polygon = {
            type: 'Polygon',
            coordinates: [
                [
                    [19.26, 42.44, 61],
                    [19.261, 42.44, 61],
                    [19.261, 42.441, 61],
                    [19.26, 42.44, 61],
                ],
                [
                    [19.2603, 42.4402],
                    [19.2606, 42.4402],
                    [19.2606, 42.4404],
                    [19.2603, 42.4402],
                ],
            ],
        };

        expect(outerRing(polygon)).toEqual([
            [19.26, 42.44],
            [19.261, 42.44],
            [19.261, 42.441],
            [19.26, 42.44],
        ]);
    });

    it('has no ring for a polygon that cannot be drawn', () => {
        const broken: GeoJSON.Position[][] = [
            [],
            [[19.26, 42.44]],
            // Two vertices and the closing copy of the first: a line.
            [
                [19.26, 42.44],
                [19.261, 42.44],
                [19.26, 42.44],
            ],
            [
                [19.26, 42.44],
                [Number.NaN, 42.44],
                [19.261, 42.441],
                [19.26, 42.44],
            ],
            [
                [19.26, 42.44],
                [19.261, Number.POSITIVE_INFINITY],
                [19.261, 42.441],
                [19.26, 42.44],
            ],
        ];

        expect(outerRing({ type: 'Polygon', coordinates: [] })).toBeNull();

        for (const ring of broken) {
            expect(
                outerRing({ type: 'Polygon', coordinates: [ring] }),
            ).toBeNull();
        }
    });
});
