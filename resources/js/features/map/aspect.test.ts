import { describe, expect, it } from 'vite-plus/test';
import {
    aspectLabel,
    aspectToCompass,
    compassToAspect,
    initialAspect,
    normalizeAspect,
    ridgeBearing,
    rotateAspect,
} from './aspect';
import type { RoofType } from './aspect';
import { destination, isSimpleRing, metresPerDegree } from './geo';
import type { LngLat } from './geo';
import { rectangle, SHOWCASE_RING } from './test-utils/shapes';

describe('aspect', () => {
    it.each([
        [0, 180],
        [-90, 90],
        [90, 270],
        [180, 0],
        [-180, 0],
    ])('aspect %d is compass %d', (a, c) => expect(aspectToCompass(a)).toBe(c));

    it.each([
        [234.4, 54.4],
        [0, 180],
        [180, 0],
        [90, -90],
    ])('compass %d is aspect %d', (c, a) =>
        expect(compassToAspect(c)).toBeCloseTo(a, 6),
    );

    it.each([
        [178, 5, -177],
        [-178, -5, 177],
        [-180, 0, 180],
        [54, 15, 69],
    ])('rotates %d by %d to %d', (a, d, r) =>
        expect(rotateAspect(a, d)).toBe(r),
    );

    it.each([
        [54, 'jugozapad'],
        [-2, 'jug'],
        [-90, 'istok'],
        [90, 'zapad'],
        [180, 'sjever'],
        [-180, 'sjever'],
        [135, 'sjeverozapad'],
        [-135, 'sjeveroistok'],
        [-45, 'jugoistok'],
    ])('labels %d as %s', (a, l) => expect(aspectLabel(a)).toBe(l));

    it('finds the showcase ridge', () => {
        expect(
            Math.abs(ridgeBearing(SHOWCASE_RING) - 144.4),
        ).toBeLessThanOrEqual(1);
    });

    it('picks the south-west slope of the showcase gable roof', () => {
        const aspect = initialAspect(
            { type: 'Polygon', coordinates: [SHOWCASE_RING] },
            'gable',
            null,
        );

        expect(aspect).toBeGreaterThanOrEqual(53);
        expect(aspect).toBeLessThanOrEqual(55);
    });

    it('faces flat roofs south', () =>
        expect(
            initialAspect(rectangle([19.26, 42.44], 20, 10, 30), 'flat', null),
        ).toBe(0));

    it.each([
        [90, null, 0], // dugi pravac istok–zapad → voda na jug
        [0, null, -90], // sjever–jug → istok i zapad su jednako daleko → istok
        [30, null, -60], // sljeme 30° → vode 120° i 300° kompas → 120° → aspect −60
    ])('rectangle along %d° gives aspect %d', (bearing, dir, expected) => {
        expect(
            initialAspect(
                rectangle([19.26, 42.44], 20, 10, bearing),
                'gable',
                dir,
            ),
        ).toBe(expected);
    });

    it('trusts roof_direction over the outline', () => {
        expect(
            initialAspect(rectangle([19.26, 42.44], 20, 10, 0), 'gable', 90),
        ).toBe(0);
    });
});

describe('aspect, beyond the plan', () => {
    const centre: LngLat = [19.26, 42.44];
    const ringAlong = (bearing: number): LngLat[] =>
        rectangle(centre, 20, 10, bearing).coordinates[0] as LngLat[];

    it.each([
        [-180, 180],
        [180, 180],
        [181, -179],
        [183, -177],
        [-183, 177],
        [360, 0],
        [540, 180],
        [-540, 180],
        [725, 5],
        [-0, 0],
    ])('normalizes %d to %d', (a, n) => expect(normalizeAspect(a)).toBe(n));

    it('keeps a roof turned over north in (−180, 180] and labelled north', () => {
        const turned = rotateAspect(178, 5);

        expect(turned).toBe(-177);
        expect(aspectLabel(turned)).toBe('sjever');
        expect(aspectLabel(rotateAspect(-178, -5))).toBe('sjever');
        expect(aspectToCompass(turned)).toBe(3);
    });

    it.each([5, -5, 15, -15])(
        'never leaves (−180, 180] when turned all the way round by %d°',
        (step) => {
            let aspect = 0;

            for (let i = 0; i < 360 / Math.abs(step); i++) {
                const next = rotateAspect(aspect, step);

                expect(next).toBeGreaterThan(-180);
                expect(next).toBeLessThanOrEqual(180);
                expect(Object.is(next, -0)).toBe(false);
                // The arrow follows the compass, which must move by one step.
                expect(
                    (aspectToCompass(next) - aspectToCompass(aspect) + 360) %
                        360,
                ).toBe((step + 360) % 360);

                aspect = next;
            }

            expect(aspect).toBe(0);
        },
    );

    it.each([
        [2, -178],
        [358, 178],
        [360, 180],
        [234, 54],
        [-90, 90],
    ])('compass %d is aspect %d, exactly', (c, a) =>
        expect(compassToAspect(c)).toBe(a),
    );

    it('keeps compass in [0, 360) and returns to the same aspect', () => {
        for (let aspect = -179; aspect <= 180; aspect++) {
            const compass = aspectToCompass(aspect);

            expect(compass).toBeGreaterThanOrEqual(0);
            expect(compass).toBeLessThan(360);
            expect(compassToAspect(compass)).toBe(aspect);
        }

        expect(aspectToCompass(540)).toBe(0);
        expect(aspectToCompass(-270)).toBe(270);
    });

    it.each([
        [22, 'jug'],
        [23, 'jugozapad'],
        [-22, 'jug'],
        [-23, 'jugoistok'],
        [158, 'sjever'],
        [-158, 'sjever'],
        [-177, 'sjever'],
        [157, 'sjeverozapad'],
        [-157, 'sjeveroistok'],
        [183, 'sjever'],
        [270, 'istok'],
    ])('labels %d as %s', (a, l) => expect(aspectLabel(a)).toBe(l));

    it.each([0, 1, 30, 45, 89, 90, 91, 120, 144.4, 179])(
        'finds the ridge of a rectangle along %d°',
        (bearing) => {
            const ridge = ridgeBearing(ringAlong(bearing));

            expect(ridge).toBeGreaterThanOrEqual(0);
            expect(ridge).toBeLessThan(180);
            // 0° and 180° are the same ridge.
            const off = Math.abs(ridge - bearing);
            expect(Math.min(off, 180 - off)).toBeLessThan(0.01);
        },
    );

    it('finds the same ridge wherever the ring starts and however it winds', () => {
        const ring = ringAlong(30).slice(0, -1);
        const rotated = [...ring.slice(2), ...ring.slice(0, 2)];
        const reversed = [...ring].reverse();

        expect(ridgeBearing(rotated)).toBeCloseTo(30, 2);
        expect(ridgeBearing(reversed)).toBeCloseTo(30, 2);
    });

    it('reads the ridge off the hull, not off the longest edge', () => {
        // A 40 × 10 m house along 30° whose long walls are broken by
        // recesses: its longest single edges are the 10 m end walls (120°).
        const at = (along: number, across: number): LngLat =>
            destination(destination(centre, 30, along), 120, across);
        const ring: LngLat[] = [
            at(20, 5),
            at(20, -5),
            at(12, -5),
            at(12, -3),
            at(4, -3),
            at(4, -5),
            at(-4, -5),
            at(-4, -3),
            at(-12, -3),
            at(-12, -5),
            at(-20, -5),
            at(-20, 5),
            at(-12, 5),
            at(-12, 3),
            at(-4, 3),
            at(-4, 5),
            at(4, 5),
            at(4, 3),
            at(12, 3),
            at(12, 5),
            at(20, 5),
        ];

        expect(isSimpleRing(ring)).toBe(true);
        expect(ridgeBearing(ring)).toBeCloseTo(30, 1);
    });

    it('finds no smaller rectangle around the showcase roof at any other bearing', () => {
        const scale = metresPerDegree(SHOWCASE_RING[0][1]);
        const rectangleAreaAlong = (bearing: number): number => {
            const turn = (bearing * Math.PI) / 180;
            const along = SHOWCASE_RING.map(
                ([lng, lat]) =>
                    lng * scale.x * Math.sin(turn) +
                    lat * scale.y * Math.cos(turn),
            );
            const across = SHOWCASE_RING.map(
                ([lng, lat]) =>
                    lat * scale.y * Math.sin(turn) -
                    lng * scale.x * Math.cos(turn),
            );

            return (
                (Math.max(...along) - Math.min(...along)) *
                (Math.max(...across) - Math.min(...across))
            );
        };
        const smallest = rectangleAreaAlong(ridgeBearing(SHOWCASE_RING));

        for (let bearing = 0; bearing < 180; bearing += 0.05) {
            expect(rectangleAreaAlong(bearing)).toBeGreaterThanOrEqual(
                smallest - 1e-6,
            );
        }

        // The design data say 144,4°; the outline's long walls run along
        // 144,19° and 144,92°, and the smallest rectangle lies on the latter.
        expect(ridgeBearing(SHOWCASE_RING)).toBeCloseTo(144.91, 2);
    });

    it('does not fail on a degenerate outline', () => {
        expect(ridgeBearing([])).toBe(0);
        expect(ridgeBearing([[19.26, 42.44]])).toBe(0);
        expect(
            ridgeBearing([
                [19.26, 42.44],
                [19.26, 42.441],
            ]),
        ).toBe(0);
    });

    it.each<[number, number]>([
        [60, -30],
        [120, 30],
        [144.4, 54],
        [150, 60],
        [179, 89],
        [1, -89],
        [45, -45],
        [135, 45],
    ])('rectangle along %d° gives aspect %d', (bearing, expected) => {
        expect(
            initialAspect(rectangle(centre, 20, 10, bearing), 'gable', null),
        ).toBe(expected);
    });

    it.each<[number, number]>([
        [0, -90],
        [180, -90],
        [360, -90],
        [90, 0],
        [270, 0],
        [144.4, 54],
        [324.4, 54],
        [30, -60],
        [210, -60],
        [-30, 60],
    ])('roof_direction %d° gives aspect %d', (direction, expected) => {
        expect(
            initialAspect(rectangle(centre, 20, 10, 75), 'gable', direction),
        ).toBe(expected);
    });

    it('returns whole degrees and never negative zero', () => {
        for (let bearing = 0; bearing < 180; bearing += 7.3) {
            const aspect = initialAspect(
                rectangle(centre, 20, 10, bearing),
                'gable',
                null,
            );

            expect(Number.isInteger(aspect)).toBe(true);
            expect(Object.is(aspect, -0)).toBe(false);
            expect(aspect).toBeGreaterThanOrEqual(-90);
            expect(aspect).toBeLessThanOrEqual(90);
        }

        expect(
            Object.is(
                initialAspect(rectangle(centre, 20, 10, 90), 'gable', null),
                0,
            ),
        ).toBe(true);
    });

    it('treats a mono-pitch roof like a gable one and ignores direction on flat roofs', () => {
        const polygon = rectangle(centre, 20, 10, 30);
        const types: RoofType[] = ['mono', 'gable'];

        for (const type of types) {
            expect(initialAspect(polygon, type, null)).toBe(-60);
        }

        expect(initialAspect(polygon, 'flat', 30)).toBe(0);
    });
});
