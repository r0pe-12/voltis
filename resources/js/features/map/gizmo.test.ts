import type * as GeoJSON from 'geojson';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { compassBearing, distanceM, maxRadiusM, ringCentroid } from './geo';
import type { LngLat } from './geo';
import { aspectGizmo, handleLngLat } from './gizmo';
import { rectangle, SHOWCASE_RING } from './test-utils/shapes';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';
import type { MapTokens } from './tokens';

const showcase: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [SHOWCASE_RING],
};

const INK_950 = '#0a1220';

let tokens: MapTokens;

type Part = {
    part: string;
    color: string;
    b: number;
    h: number;
    rings: LngLat[][];
};

function parts(collection: GeoJSON.FeatureCollection): Part[] {
    return collection.features.map((feature) => {
        if (feature.geometry.type !== 'Polygon') {
            throw new Error('Every gizmo piece is a polygon.');
        }

        const { part, color, b, h } = feature.properties ?? {};

        return {
            part: String(part),
            color: String(color),
            b: Number(b),
            h: Number(h),
            rings: feature.geometry.coordinates.map((ring) =>
                ring.map(([lng, lat]): LngLat => [lng, lat]),
            ),
        };
    });
}

function partNamed(collection: GeoJSON.FeatureCollection, name: string): Part {
    const found = parts(collection).find(({ part }) => part === name);

    if (found === undefined) {
        throw new Error(`The gizmo has no "${name}".`);
    }

    return found;
}

beforeEach(() => {
    setMapTokens();
    tokens = readMapTokens();
});

describe('aspectGizmo', () => {
    it('builds the six pieces of the arrow in drawing order', () => {
        const gizmo = aspectGizmo(showcase, 54, 12, tokens);

        expect(gizmo.type).toBe('FeatureCollection');
        expect(parts(gizmo).map(({ part }) => part)).toEqual([
            'outline',
            'shaft',
            'head',
            'handle-ring',
            'handle',
            'center',
        ]);
    });

    it('floats the pieces at the height of the roof', () => {
        const gizmo = aspectGizmo(showcase, 54, 12, tokens);

        expect(partNamed(gizmo, 'handle')).toMatchObject({
            b: 12.1,
            h: 12.9,
            color: '#FFFFFF',
        });
        expect(partNamed(gizmo, 'outline')).toMatchObject({
            b: 12,
            h: 12.3,
            color: INK_950,
        });
        expect(partNamed(gizmo, 'shaft')).toMatchObject({
            b: 12.1,
            h: 12.6,
            color: INK_950,
        });
        expect(partNamed(gizmo, 'head')).toMatchObject({
            b: 12.1,
            h: 12.6,
            color: INK_950,
        });
        expect(partNamed(gizmo, 'handle-ring')).toMatchObject({
            b: 12.1,
            h: 12.6,
            color: INK_950,
        });
        expect(partNamed(gizmo, 'center')).toMatchObject({
            b: 12.1,
            h: 12.7,
            color: INK_950,
        });
    });

    it('edges the roof with the outline and a hole shrunk to 0,9', () => {
        const centre = ringCentroid(SHOWCASE_RING);
        const { rings } = partNamed(
            aspectGizmo(showcase, 54, 12, tokens),
            'outline',
        );

        expect(rings).toHaveLength(2);
        expect(rings[0]).toEqual(SHOWCASE_RING);
        expect(rings[1]).toHaveLength(SHOWCASE_RING.length);
        expect(maxRadiusM(rings[1], centre)).toBeCloseTo(
            0.9 * maxRadiusM(SHOWCASE_RING, centre),
            3,
        );
    });

    it('points the arrow down the slope: shaft 18 m, head tip at 21,5 m', () => {
        const centre = ringCentroid(SHOWCASE_RING);
        const gizmo = aspectGizmo(showcase, 54, 12, tokens);
        const shaft = partNamed(gizmo, 'shaft').rings[0];
        const head = partNamed(gizmo, 'head').rings[0];

        // A 0,9 m wide rectangle from the centre to 18 m.
        expect(shaft).toHaveLength(5);
        expect(distanceM(shaft[0], shaft[3])).toBeCloseTo(0.9, 2);
        expect(distanceM(shaft[0], shaft[1])).toBeCloseTo(18, 2);

        expect(head).toHaveLength(4);
        expect(distanceM(centre, head[0])).toBeCloseTo(21.5, 2);
        expect(compassBearing(centre, head[0])).toBeCloseTo(234, 1);
        expect(distanceM(head[1], head[2])).toBeCloseTo(3.8, 2);
    });

    it('draws the discs as circles of 25 points', () => {
        const centre = ringCentroid(SHOWCASE_RING);
        const gizmo = aspectGizmo(showcase, 54, 12, tokens);
        const handleCentre = handleLngLat(showcase, 54);

        const radii: Array<[string, LngLat, number]> = [
            ['handle-ring', handleCentre, 2.6],
            ['handle', handleCentre, 1.8],
            ['center', centre, 0.9],
        ];

        for (const [name, around, radius] of radii) {
            const [ring] = partNamed(gizmo, name).rings;

            expect(ring).toHaveLength(25);
            expect(ring[24]).toEqual(ring[0]);

            for (const point of ring) {
                expect(distanceM(around, point)).toBeCloseTo(radius, 2);
            }
        }
    });

    it('lies on the ground for a drawn roof', () => {
        const gizmo = aspectGizmo(showcase, 54, 0, tokens);

        expect(partNamed(gizmo, 'outline')).toMatchObject({ b: 0, h: 0.3 });
        expect(partNamed(gizmo, 'handle')).toMatchObject({ b: 0.1, h: 0.9 });
    });

    it('draws nothing for an outline without vertices', () => {
        const empty: GeoJSON.Polygon = { type: 'Polygon', coordinates: [] };

        expect(aspectGizmo(empty, 54, 12, tokens)).toEqual({
            type: 'FeatureCollection',
            features: [],
        });
        expect(
            aspectGizmo({ type: 'Polygon', coordinates: [[]] }, 54, 12, tokens)
                .features,
        ).toEqual([]);
    });

    it('reads a broken aspect as south and a broken height as the ground', () => {
        const centre = ringCentroid(SHOWCASE_RING);
        const gizmo = aspectGizmo(showcase, Number.NaN, Number.NaN, tokens);
        const head = partNamed(gizmo, 'head').rings[0];

        expect(compassBearing(centre, head[0])).toBeCloseTo(180, 1);
        expect(partNamed(gizmo, 'outline')).toMatchObject({ b: 0, h: 0.3 });
    });
});

describe('handleLngLat', () => {
    it('puts the handle 24,5 m down the slope of the showcase roof', () => {
        const centre = ringCentroid(SHOWCASE_RING);
        const handle = handleLngLat(showcase, 54);

        expect(Math.abs(distanceM(centre, handle) - 24.5)).toBeLessThan(0.1);
        expect(Math.abs(compassBearing(centre, handle) - 234)).toBeLessThan(
            0.5,
        );
    });

    it('moves the handle out past a large roof', () => {
        const polygon = rectangle([19.26, 42.44], 60, 40, 0);
        const ring = polygon.coordinates[0].map(([lng, lat]): LngLat => [
            lng,
            lat,
        ]);
        const centre = ringCentroid(ring);

        expect(maxRadiusM(ring, centre)).toBeCloseTo(36.06, 1);
        // L = R + 6, and the handle sits 6,5 m past the shaft.
        expect(
            Math.abs(distanceM(centre, handleLngLat(polygon, 54)) - 48.56),
        ).toBeLessThan(0.2);
    });

    it('is where the gizmo draws its handle', () => {
        const gizmo = aspectGizmo(showcase, -120, 7, tokens);
        const [ring] = partNamed(gizmo, 'handle').rings;
        const handle = handleLngLat(showcase, -120);

        for (const point of ring) {
            expect(distanceM(handle, point)).toBeCloseTo(1.8, 2);
        }
    });
});
