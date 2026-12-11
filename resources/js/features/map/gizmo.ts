import type * as GeoJSON from 'geojson';
import { aspectToCompass } from './aspect';
import { destination, maxRadiusM, outerRing, ringCentroid } from './geo';
import type { LngLat } from './geo';
import type { MapTokens } from './tokens';

/**
 * The arrow of the roof side: thin extrusions that float at the height of the
 * roof, so the arrow shows above the neighbours and is hidden by what stands
 * in front of it. Measures in metres, from docs/design/prototypes/map.html.
 */
const SHAFT_MIN_M = 18;
// The shaft ends this far outside the farthest corner of a large roof.
const SHAFT_CLEARANCE_M = 6;
const SHAFT_HALF_WIDTH_M = 0.45;
const HEAD_LENGTH_M = 3.5;
const HEAD_HALF_WIDTH_M = 1.9;
const HANDLE_OFFSET_M = 6.5;
const HANDLE_RING_RADIUS_M = 2.6;
const HANDLE_RADIUS_M = 1.8;
const CENTER_RADIUS_M = 0.9;
// The dark edge of the roof: the outline with a hole shrunk towards the centre.
const OUTLINE_INSET = 0.9;
const DISC_STEP_DEG = 15;

// Outside the tokens, as in the prototype: the white of the handle.
const HANDLE_COLOR = '#FFFFFF';

type Arrow = {
    ring: LngLat[];
    centre: LngLat;
    /** Compass direction the roof faces. */
    slope: number;
    shaftM: number;
};

function arrow(polygon: GeoJSON.Polygon, aspectDeg: number): Arrow | null {
    const ring = outerRing(polygon);

    if (ring === null) {
        return null;
    }

    const centre = ringCentroid(ring);

    return {
        ring,
        centre,
        slope: aspectToCompass(Number.isFinite(aspectDeg) ? aspectDeg : 0),
        shaftM: Math.max(
            SHAFT_MIN_M,
            maxRadiusM(ring, centre) + SHAFT_CLEARANCE_M,
        ),
    };
}

function closed(ring: LngLat[]): LngLat[] {
    const first = ring[0];
    const last = ring[ring.length - 1];

    return first[0] === last[0] && first[1] === last[1]
        ? ring
        : [...ring, [first[0], first[1]]];
}

function disc(centre: LngLat, radiusM: number): LngLat[] {
    const points: LngLat[] = [];

    for (let bearing = 0; bearing < 360; bearing += DISC_STEP_DEG) {
        points.push(destination(centre, bearing, radiusM));
    }

    // The exact first point again: sin(360°) is not quite 0.
    return [...points, [points[0][0], points[0][1]]];
}

function piece(
    part: string,
    rings: LngLat[][],
    color: string,
    base: number,
    height: number,
): GeoJSON.Feature<GeoJSON.Polygon> {
    return {
        type: 'Feature',
        properties: { part, color, b: base, h: height },
        geometry: { type: 'Polygon', coordinates: rings },
    };
}

/**
 * Where the handle of the arrow stands on the map.
 *
 * @throws {RangeError} for an outline that cannot be drawn.
 */
export function handleLngLat(
    polygon: GeoJSON.Polygon,
    aspectDeg: number,
): LngLat {
    const a = arrow(polygon, aspectDeg);

    if (a === null) {
        throw new RangeError('An outline without a ring has no arrow.');
    }

    return destination(a.centre, a.slope, a.shaftM + HANDLE_OFFSET_M);
}

/**
 * The edge of the roof and the arrow of its side as extrusions for the
 * `gizmo-3d` layer: `b` and `h` are base and height in metres. Empty for an
 * outline that cannot be drawn.
 */
export function aspectGizmo(
    polygon: GeoJSON.Polygon,
    aspectDeg: number,
    roofHeightM: number,
    t: MapTokens,
): GeoJSON.FeatureCollection {
    const a = arrow(polygon, aspectDeg);

    if (a === null) {
        return { type: 'FeatureCollection', features: [] };
    }

    const { centre, slope, shaftM } = a;
    const height = Number.isFinite(roofHeightM) ? roofHeightM : 0;
    const outline = closed(a.ring);
    // Wound the other way, as a hole is.
    const inner = outline
        .map(([lng, lat]): LngLat => [
            centre[0] + (lng - centre[0]) * OUTLINE_INSET,
            centre[1] + (lat - centre[1]) * OUTLINE_INSET,
        ])
        .reverse();

    const shaftEnd = destination(centre, slope, shaftM);
    const tip = destination(centre, slope, shaftM + HEAD_LENGTH_M);
    const handle = destination(centre, slope, shaftM + HANDLE_OFFSET_M);
    const left = slope + 90;
    const right = slope - 90;
    const shaftStart = destination(centre, left, SHAFT_HALF_WIDTH_M);

    return {
        type: 'FeatureCollection',
        features: [
            piece('outline', [outline, inner], t.ink950, height, height + 0.3),
            piece(
                'shaft',
                [
                    [
                        shaftStart,
                        destination(shaftEnd, left, SHAFT_HALF_WIDTH_M),
                        destination(shaftEnd, right, SHAFT_HALF_WIDTH_M),
                        destination(centre, right, SHAFT_HALF_WIDTH_M),
                        [shaftStart[0], shaftStart[1]],
                    ],
                ],
                t.ink950,
                height + 0.1,
                height + 0.6,
            ),
            piece(
                'head',
                [
                    [
                        tip,
                        destination(shaftEnd, left, HEAD_HALF_WIDTH_M),
                        destination(shaftEnd, right, HEAD_HALF_WIDTH_M),
                        [tip[0], tip[1]],
                    ],
                ],
                t.ink950,
                height + 0.1,
                height + 0.6,
            ),
            piece(
                'handle-ring',
                [disc(handle, HANDLE_RING_RADIUS_M)],
                t.ink950,
                height + 0.1,
                height + 0.6,
            ),
            piece(
                'handle',
                [disc(handle, HANDLE_RADIUS_M)],
                HANDLE_COLOR,
                height + 0.1,
                height + 0.9,
            ),
            piece(
                'center',
                [disc(centre, CENTER_RADIUS_M)],
                t.ink950,
                height + 0.1,
                height + 0.7,
            ),
        ],
    };
}
