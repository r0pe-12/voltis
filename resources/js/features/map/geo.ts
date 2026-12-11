import type * as GeoJSON from 'geojson';

export type LngLat = [number, number];

type Point = { x: number; y: number };

// Same radius as turf `ringArea`, so drawn roofs measure like other web maps.
const EARTH_RADIUS_M = 6378137;
const RAD = Math.PI / 180;
// Below this the "area" of a ring is only rounding noise.
const MIN_DOUBLE_AREA_M2 = 1e-6;

export function metresPerDegree(lat: number): { x: number; y: number } {
    return { x: 111320 * Math.cos(lat * RAD), y: 110574 };
}

/** The ring without the closing copy of its first vertex. */
function openRing<T extends GeoJSON.Position>(ring: readonly T[]): T[] {
    const first = ring[0];
    const last = ring[ring.length - 1];
    const closed =
        ring.length > 1 && first[0] === last[0] && first[1] === last[1];

    return closed ? ring.slice(0, -1) : [...ring];
}

function toLocal(point: GeoJSON.Position, origin: GeoJSON.Position): Point {
    const scale = metresPerDegree(origin[1]);

    return {
        x: (point[0] - origin[0]) * scale.x,
        y: (point[1] - origin[1]) * scale.y,
    };
}

function sphericalRingAreaM2(ring: GeoJSON.Position[]): number {
    const points = openRing(ring);
    const n = points.length;

    if (n < 3) {
        return 0;
    }

    let total = 0;

    for (let i = 0; i < n; i++) {
        const previous = points[(i + n - 1) % n];
        const next = points[(i + 1) % n];

        total += (next[0] - previous[0]) * RAD * Math.sin(points[i][1] * RAD);
    }

    return Math.abs((total * EARTH_RADIUS_M * EARTH_RADIUS_M) / 2);
}

export function polygonAreaM2(polygon: GeoJSON.Polygon): number {
    const [outer, ...holes] = polygon.coordinates;

    if (outer === undefined) {
        return 0;
    }

    return holes.reduce(
        (area, hole) => area - sphericalRingAreaM2(hole),
        sphericalRingAreaM2(outer),
    );
}

/**
 * The outer ring of a polygon, or `null` when nothing can be drawn from it:
 * fewer than three vertices, or a coordinate that is not a number.
 */
export function outerRing(polygon: GeoJSON.Polygon): LngLat[] | null {
    const ring = (polygon.coordinates[0] ?? []).map(([lng, lat]): LngLat => [
        lng,
        lat,
    ]);
    const usable =
        openRing(ring).length >= 3 &&
        ring.every(
            ([lng, lat]) => Number.isFinite(lng) && Number.isFinite(lat),
        );

    return usable ? ring : null;
}

/**
 * Centre of the ring's area, not the mean of its vertices.
 *
 * @throws {RangeError} for a ring without vertices: no point stands for it.
 */
export function ringCentroid(ring: LngLat[]): LngLat {
    const points = openRing(ring);
    const n = points.length;

    if (n === 0) {
        throw new RangeError('A ring without vertices has no centroid.');
    }

    const origin = points[0];
    const local = points.map((point) => toLocal(point, origin));

    let doubleArea = 0;
    let x = 0;
    let y = 0;

    for (let i = 0; i < n; i++) {
        const a = local[i];
        const b = local[(i + 1) % n];
        const cross = a.x * b.y - b.x * a.y;

        doubleArea += cross;
        x += (a.x + b.x) * cross;
        y += (a.y + b.y) * cross;
    }

    if (Math.abs(doubleArea) < MIN_DOUBLE_AREA_M2) {
        // A point or a line has no area to weigh by.
        x = local.reduce((sum, point) => sum + point.x, 0) / n;
        y = local.reduce((sum, point) => sum + point.y, 0) / n;
    } else {
        x /= 3 * doubleArea;
        y /= 3 * doubleArea;
    }

    const scale = metresPerDegree(origin[1]);

    return [origin[0] + x / scale.x, origin[1] + y / scale.y];
}

export function destination(
    origin: LngLat,
    compassDeg: number,
    metres: number,
): LngLat {
    const scale = metresPerDegree(origin[1]);
    const bearing = compassDeg * RAD;

    return [
        origin[0] + (Math.sin(bearing) * metres) / scale.x,
        origin[1] + (Math.cos(bearing) * metres) / scale.y,
    ];
}

export function compassBearing(from: LngLat, to: LngLat): number {
    const { x, y } = toLocal(to, from);
    const bearing = Math.atan2(x, y) / RAD;

    // The second modulo also turns −0 and a rounded-up 360 into 0.
    return ((bearing % 360) + 360) % 360;
}

export function distanceM(a: LngLat, b: LngLat): number {
    const { x, y } = toLocal(b, a);

    return Math.hypot(x, y);
}

function orientation(a: LngLat, b: LngLat, c: LngLat): number {
    return Math.sign(
        (b[0] - a[0]) * (c[1] - a[1]) - (b[1] - a[1]) * (c[0] - a[0]),
    );
}

/** `p` is already known to lie on the line through `a` and `b`. */
function withinBox(a: LngLat, b: LngLat, p: LngLat): boolean {
    return (
        Math.min(a[0], b[0]) <= p[0] &&
        p[0] <= Math.max(a[0], b[0]) &&
        Math.min(a[1], b[1]) <= p[1] &&
        p[1] <= Math.max(a[1], b[1])
    );
}

function segmentsIntersect(
    a: LngLat,
    b: LngLat,
    c: LngLat,
    d: LngLat,
): boolean {
    const abc = orientation(a, b, c);
    const abd = orientation(a, b, d);
    const cda = orientation(c, d, a);
    const cdb = orientation(c, d, b);

    if (abc !== abd && cda !== cdb) {
        return true;
    }

    return (
        (abc === 0 && withinBox(a, b, c)) ||
        (abd === 0 && withinBox(a, b, d)) ||
        (cda === 0 && withinBox(c, d, a)) ||
        (cdb === 0 && withinBox(c, d, b))
    );
}

/**
 * A vertex repeated in place (a double click while drawing) adds an edge
 * of no length, which would make the edges around it look like strangers
 * that touch.
 */
function withoutRepeats(points: LngLat[]): LngLat[] {
    return points.filter((point, i) => {
        const previous = points[(i + points.length - 1) % points.length];

        return point[0] !== previous[0] || point[1] !== previous[1];
    });
}

/** No two edges cross or touch, except neighbours at their shared vertex. */
export function isSimpleRing(ring: LngLat[]): boolean {
    const points = withoutRepeats(openRing(ring));
    const n = points.length;

    if (n < 3) {
        return false;
    }

    for (let i = 0; i < n; i++) {
        for (let j = i + 2; j < n; j++) {
            const neighbours = i === 0 && j === n - 1;

            if (
                !neighbours &&
                segmentsIntersect(
                    points[i],
                    points[i + 1],
                    points[j],
                    points[(j + 1) % n],
                )
            ) {
                return false;
            }
        }
    }

    return true;
}

export function maxRadiusM(ring: LngLat[], center: LngLat): number {
    return ring.reduce(
        (radius, point) => Math.max(radius, distanceM(center, point)),
        0,
    );
}
