import { describe, expect, it } from 'vite-plus/test';
import {
    arrowVector,
    aspectLabel,
    aspectToCompass,
    outlinePath,
} from './orientation';

const LAT = 42.44;

const LNG = 19.26;

/** A rectangle of `width` × `height` degrees of latitude, as a closed ring. */
function metricRectangle(width: number, height: number): [number, number][] {
    const dLng = width / Math.cos((LAT * Math.PI) / 180);

    return [
        [LNG, LAT],
        [LNG + dLng, LAT],
        [LNG + dLng, LAT + height],
        [LNG, LAT + height],
        [LNG, LAT],
    ];
}

/** The x and y coordinates of an SVG path, in the order they are drawn. */
function pathPoints(d: string): { xs: number[]; ys: number[] } {
    const numbers = (d.match(/-?\d+(\.\d+)?/g) ?? []).map(Number);

    return {
        xs: numbers.filter((_, index) => index % 2 === 0),
        ys: numbers.filter((_, index) => index % 2 === 1),
    };
}

describe('aspectLabel', () => {
    it.each([
        [54, 'jugozapad'],
        [-2, 'jug'],
        [-90, 'istok'],
        [90, 'zapad'],
        [180, 'sjever'],
        [-180, 'sjever'],
        [-135, 'sjeveroistok'],
        [135, 'sjeverozapad'],
        [-45, 'jugoistok'],
    ])('labels %s as %s', (aspect, label) => {
        expect(aspectLabel(aspect)).toBe(label);
    });

    it.each([
        [0, 'jug'],
        [-0, 'jug'],
        [45, 'jugozapad'],
        [55, 'jugozapad'],
        [144, 'sjeverozapad'],
    ])('labels %s as %s', (aspect, label) => {
        expect(aspectLabel(aspect)).toBe(label);
    });

    it.each([
        [-22.6, 'jugoistok'],
        [-22.5, 'jug'],
        [22.4, 'jug'],
        [22.5, 'jugozapad'],
        [67.4, 'jugozapad'],
        [67.5, 'zapad'],
        [112.4, 'zapad'],
        [112.5, 'sjeverozapad'],
        [157.4, 'sjeverozapad'],
        [157.5, 'sjever'],
        [-67.6, 'istok'],
        [-67.5, 'jugoistok'],
        [-112.6, 'sjeveroistok'],
        [-112.5, 'istok'],
        [-157.6, 'sjever'],
        [-157.5, 'sjeveroistok'],
    ])('puts the sector boundary %s in %s', (aspect, label) => {
        expect(aspectLabel(aspect)).toBe(label);
    });

    it.each([
        [360, 'jug'],
        [-360, 'jug'],
        [720, 'jug'],
        [-720, 'jug'],
        [414, 'jugozapad'],
        [-306, 'jugozapad'],
        [450, 'zapad'],
        [-450, 'istok'],
        [270, 'istok'],
        [-270, 'zapad'],
        [540, 'sjever'],
        [-540, 'sjever'],
        [225, 'sjeveroistok'],
        [-225, 'sjeverozapad'],
        [3645, 'jugozapad'],
        [-3645, 'jugoistok'],
    ])('wraps %s around to %s', (aspect, label) => {
        expect(aspectLabel(aspect)).toBe(label);
    });

    it('gives the same label a full turn away', () => {
        for (let aspect = -180; aspect <= 180; aspect += 7.5) {
            expect(aspectLabel(aspect + 360)).toBe(aspectLabel(aspect));
            expect(aspectLabel(aspect - 720)).toBe(aspectLabel(aspect));
        }
    });
});

describe('aspectToCompass', () => {
    it('converts to compass', () => {
        expect([54, 0, -90, 180, -180].map(aspectToCompass)).toEqual([
            234, 180, 90, 0, 0,
        ]);
    });

    it('turns the four sides into compass bearings', () => {
        expect(aspectToCompass(90)).toBe(270);
        expect(aspectToCompass(-45)).toBe(135);
        expect(aspectToCompass(179)).toBe(359);
        expect(aspectToCompass(-179)).toBe(1);
    });

    it('wraps values beyond a full turn', () => {
        expect(aspectToCompass(540)).toBe(0);
        expect(aspectToCompass(-540)).toBe(0);
        expect(aspectToCompass(414)).toBe(234);
        expect(aspectToCompass(-450)).toBe(90);
        expect(aspectToCompass(900)).toBe(0);
        expect(aspectToCompass(-900)).toBe(0);
    });

    it('never returns negative zero', () => {
        expect(Object.is(aspectToCompass(-180), 0)).toBe(true);
        expect(Object.is(aspectToCompass(180), 0)).toBe(true);
        expect(Object.is(aspectToCompass(-540), 0)).toBe(true);
    });

    it('always stays in [0, 360)', () => {
        const aspects = [
            -180 - 1e-14,
            -180 - Number.EPSILON,
            180 - 1e-14,
            179.99999999999997,
            -1e-300,
            1e9 + 0.5,
            -1e9 - 0.5,
        ];

        for (let aspect = -1080; aspect <= 1080; aspect += 0.25) {
            aspects.push(aspect);
        }

        for (const aspect of aspects) {
            const compass = aspectToCompass(aspect);

            expect(compass).toBeGreaterThanOrEqual(0);
            expect(compass).toBeLessThan(360);
        }
    });
});

describe('arrowVector', () => {
    it('points the arrow down-left for the showcase roof', () => {
        const v = arrowVector(54);

        expect(v.x).toBeCloseTo(-0.809, 3);
        expect(v.y).toBeCloseTo(0.588, 3);
        expect(arrowVector(0).y).toBeCloseTo(1, 6);
    });

    it('points south down, north up, east right and west left', () => {
        expect(arrowVector(0).x).toBeCloseTo(0, 6);
        expect(arrowVector(0).y).toBeCloseTo(1, 6);
        expect(arrowVector(180).x).toBeCloseTo(0, 6);
        expect(arrowVector(180).y).toBeCloseTo(-1, 6);
        expect(arrowVector(-180).y).toBeCloseTo(-1, 6);
        expect(arrowVector(-90).x).toBeCloseTo(1, 6);
        expect(arrowVector(-90).y).toBeCloseTo(0, 6);
        expect(arrowVector(90).x).toBeCloseTo(-1, 6);
        expect(arrowVector(90).y).toBeCloseTo(0, 6);
    });

    it('is always a unit vector', () => {
        for (let aspect = -720; aspect <= 720; aspect += 7) {
            const v = arrowVector(aspect);

            expect(Math.hypot(v.x, v.y)).toBeCloseTo(1, 9);
        }
    });

    it('points the same way a full turn away', () => {
        expect(arrowVector(414).x).toBeCloseTo(arrowVector(54).x, 9);
        expect(arrowVector(414).y).toBeCloseTo(arrowVector(54).y, 9);
        expect(arrowVector(-306).x).toBeCloseTo(arrowVector(54).x, 9);
        expect(arrowVector(-306).y).toBeCloseTo(arrowVector(54).y, 9);
    });
});

describe('outlinePath', () => {
    it('draws a metric square as a square', () => {
        const lat = 42.44,
            dLat = 0.001,
            dLng = 0.001 / Math.cos((lat * Math.PI) / 180);
        const d = outlinePath(
            [
                [19.26, lat],
                [19.26 + dLng, lat],
                [19.26 + dLng, lat + dLat],
                [19.26, lat + dLat],
                [19.26, lat],
            ],
            120,
        );
        const nums = d.match(/-?\d+(\.\d+)?/g)!.map(Number);
        const xs = nums.filter((_, i) => i % 2 === 0),
            ys = nums.filter((_, i) => i % 2 === 1);

        expect(d.startsWith('M')).toBe(true);
        expect(d.endsWith('Z')).toBe(true);
        expect(Math.max(...xs) - Math.min(...xs)).toBeCloseTo(
            Math.max(...ys) - Math.min(...ys),
            0,
        );
        expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(12);
        expect(Math.max(...xs, ...ys)).toBeLessThanOrEqual(108);
    });

    it('is one closed path: a move, lines and a close', () => {
        const d = outlinePath(metricRectangle(0.001, 0.001), 120);

        expect(d).toMatch(
            /^M-?\d+(\.\d+)? -?\d+(\.\d+)?( L-?\d+(\.\d+)? -?\d+(\.\d+)?)+ Z$/,
        );
    });

    it('fills the box up to the padding with the longer side', () => {
        const { xs, ys } = pathPoints(
            outlinePath(metricRectangle(0.001, 0.001), 120),
        );

        expect(Math.min(...xs)).toBeCloseTo(12, 1);
        expect(Math.max(...xs)).toBeCloseTo(108, 1);
        expect(Math.min(...ys)).toBeCloseTo(12, 1);
        expect(Math.max(...ys)).toBeCloseTo(108, 1);
    });

    it('keeps the proportions of a wide roof and centres it', () => {
        const { xs, ys } = pathPoints(
            outlinePath(metricRectangle(0.002, 0.001), 120),
        );

        expect(Math.min(...xs)).toBeCloseTo(12, 1);
        expect(Math.max(...xs)).toBeCloseTo(108, 1);
        expect(Math.min(...ys)).toBeCloseTo(36, 1);
        expect(Math.max(...ys)).toBeCloseTo(84, 1);
    });

    it('keeps the proportions of a tall roof and centres it', () => {
        const { xs, ys } = pathPoints(
            outlinePath(metricRectangle(0.001, 0.002), 120),
        );

        expect(Math.min(...ys)).toBeCloseTo(12, 1);
        expect(Math.max(...ys)).toBeCloseTo(108, 1);
        expect(Math.min(...xs)).toBeCloseTo(36, 1);
        expect(Math.max(...xs)).toBeCloseTo(84, 1);
    });

    it('draws north up and east to the right', () => {
        const { xs, ys } = pathPoints(
            outlinePath(
                [
                    [LNG, LAT],
                    [LNG + 0.001, LAT],
                    [LNG + 0.001, LAT + 0.001],
                    [LNG, LAT],
                ],
                120,
            ),
        );

        expect(xs[1]).toBeGreaterThan(xs[0]);
        expect(ys[1]).toBeCloseTo(ys[0], 1);
        expect(ys[2]).toBeLessThan(ys[1]);
    });

    it('honours a custom size and padding', () => {
        const { xs, ys } = pathPoints(
            outlinePath(metricRectangle(0.001, 0.001), 92, 4),
        );

        expect(Math.min(...xs, ...ys)).toBeCloseTo(4, 1);
        expect(Math.max(...xs, ...ys)).toBeCloseTo(88, 1);
    });

    it('fits the real outlines of the fixtures inside the padding', async () => {
        const fixtures = await Promise.all([
            import('@/fixtures/buildings-at.overture.json'),
            import('@/fixtures/buildings-at.emapa.json'),
        ]);

        for (const fixture of fixtures) {
            const ring = fixture.default.geometry.coordinates[0] as [
                number,
                number,
            ][];
            const d = outlinePath(ring, 120);
            const { xs, ys } = pathPoints(d);

            expect(d).not.toMatch(/NaN|Infinity|e/);
            expect(xs.length).toBe(ys.length);
            expect(xs.length).toBeGreaterThanOrEqual(3);
            expect(Math.min(...xs, ...ys)).toBeGreaterThanOrEqual(12);
            expect(Math.max(...xs, ...ys)).toBeLessThanOrEqual(108);
            expect(
                Math.max(
                    Math.max(...xs) - Math.min(...xs),
                    Math.max(...ys) - Math.min(...ys),
                ),
            ).toBeCloseTo(96, 1);
        }
    });

    it('does not repeat the closing point of a GeoJSON ring', () => {
        const closed = outlinePath(metricRectangle(0.001, 0.001), 120);
        const open = outlinePath(
            metricRectangle(0.001, 0.001).slice(0, -1),
            120,
        );

        expect(closed).toBe(open);
        expect(pathPoints(closed).xs).toHaveLength(4);
    });

    it('returns an empty path for an empty ring', () => {
        expect(outlinePath([], 120)).toBe('');
    });

    it.each([
        ['a single point', [[LNG, LAT]]],
        [
            'a point repeated',
            [
                [LNG, LAT],
                [LNG, LAT],
                [LNG, LAT],
            ],
        ],
    ] as [string, [number, number][]][])(
        'puts %s in the middle of the box',
        (_, ring) => {
            const d = outlinePath(ring, 120);
            const { xs, ys } = pathPoints(d);

            expect(d).not.toMatch(/NaN|Infinity|undefined/);
            expect(d.startsWith('M')).toBe(true);
            expect(d.endsWith('Z')).toBe(true);
            expect(new Set(xs)).toEqual(new Set([60]));
            expect(new Set(ys)).toEqual(new Set([60]));
        },
    );

    it('draws two points as a line across the box', () => {
        const d = outlinePath(
            [
                [LNG, LAT],
                [LNG + 0.001, LAT],
            ],
            120,
        );
        const { xs, ys } = pathPoints(d);

        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(xs).toEqual([12, 108]);
        expect(ys).toEqual([60, 60]);
    });

    it('draws a ring with no width as a vertical line', () => {
        const d = outlinePath(
            [
                [LNG, LAT],
                [LNG, LAT + 0.001],
                [LNG, LAT],
            ],
            120,
        );
        const { xs, ys } = pathPoints(d);

        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(xs).toEqual([60, 60]);
        expect(ys).toEqual([108, 12]);
    });

    it('skips points that are not a pair of finite numbers', () => {
        const broken = [
            [LNG, LAT],
            [Number.NaN, LAT],
            [LNG + 0.001, Number.POSITIVE_INFINITY],
            [LNG + 0.001, LAT],
            [],
            [LNG],
        ] as [number, number][];
        const d = outlinePath(broken, 120);

        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(pathPoints(d).xs).toEqual([12, 108]);
        expect(outlinePath([[Number.NaN, Number.NaN]], 120)).toBe('');
    });

    it('never flips or overflows when the padding leaves no room', () => {
        const d = outlinePath(metricRectangle(0.001, 0.001), 20, 12);
        const { xs, ys } = pathPoints(d);

        expect(d).not.toMatch(/NaN|Infinity|undefined/);
        expect(new Set(xs)).toEqual(new Set([10]));
        expect(new Set(ys)).toEqual(new Set([10]));
    });

    it('never prints negative zero or an exponent', () => {
        const d = outlinePath(metricRectangle(0.001, 0.001), 96, 0);

        expect(d).not.toMatch(/-0(\s|$)|e/);
        expect(Math.min(...pathPoints(d).xs)).toBe(0);
    });
});
