import type * as GeoJSON from 'geojson';
import { metresPerDegree } from './geo';
import type { LngLat } from './geo';

export type RoofType = 'flat' | 'mono' | 'gable';

type Point = { x: number; y: number };

const RAD = Math.PI / 180;
const EAST = -90;
// Slopes this close to equally far from south count as a tie.
const TIE_DEG = 1e-6;

// Index = Math.round(aspect / 45), counted from south through west.
const LABELS = [
    'jug',
    'jugozapad',
    'zapad',
    'sjeverozapad',
    'sjever',
    'sjeveroistok',
    'istok',
    'jugoistok',
] as const;

/** Aspect in (−180, 180]: 0 = south, −90 = east, 90 = west, 180 = north. */
export function normalizeAspect(aspect: number): number {
    // The second modulo also turns −0 into 0.
    const turn = ((aspect % 360) + 360) % 360;

    return turn > 180 ? turn - 360 : turn;
}

export function aspectToCompass(aspect: number): number {
    return (((aspect + 180) % 360) + 360) % 360;
}

export function compassToAspect(compass: number): number {
    return normalizeAspect(compass - 180);
}

export function rotateAspect(aspect: number, deltaDeg: number): number {
    return normalizeAspect(aspect + deltaDeg);
}

export function aspectLabel(aspect: number): string {
    const sector = Math.round(normalizeAspect(aspect) / 45);

    return LABELS[(sector + 8) % 8];
}

function cross(o: Point, a: Point, b: Point): number {
    return (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
}

/** Andrew's monotone chain; collinear points are dropped. */
function convexHull(points: Point[]): Point[] {
    const sorted = [...points].sort((a, b) => a.x - b.x || a.y - b.y);

    if (sorted.length < 3) {
        return sorted;
    }

    const half = (input: Point[]): Point[] => {
        const chain: Point[] = [];

        for (const point of input) {
            while (
                chain.length >= 2 &&
                cross(
                    chain[chain.length - 2],
                    chain[chain.length - 1],
                    point,
                ) <= 0
            ) {
                chain.pop();
            }

            chain.push(point);
        }

        chain.pop();

        return chain;
    };

    return [...half(sorted), ...half(sorted.reverse())];
}

/**
 * Compass direction, in [0, 180), of the longer side of the smallest
 * rectangle around the outline. One side of that rectangle always lies
 * along an edge of the convex hull, so only those directions are tried.
 */
export function ridgeBearing(ring: LngLat[]): number {
    if (ring.length === 0) {
        return 0;
    }

    const origin = ring[0];
    const scale = metresPerDegree(origin[1]);
    const hull = convexHull(
        ring.map(([lng, lat]) => ({
            x: (lng - origin[0]) * scale.x,
            y: (lat - origin[1]) * scale.y,
        })),
    );

    let smallest = Infinity;
    let bearing = 0;

    for (let i = 0; i < hull.length; i++) {
        const a = hull[i];
        const b = hull[(i + 1) % hull.length];
        const length = Math.hypot(b.x - a.x, b.y - a.y);

        if (length === 0) {
            continue;
        }

        const ux = (b.x - a.x) / length;
        const uy = (b.y - a.y) / length;
        let minAlong = Infinity;
        let maxAlong = -Infinity;
        let minAcross = Infinity;
        let maxAcross = -Infinity;

        for (const point of hull) {
            const along = point.x * ux + point.y * uy;
            const across = point.y * ux - point.x * uy;

            minAlong = Math.min(minAlong, along);
            maxAlong = Math.max(maxAlong, along);
            minAcross = Math.min(minAcross, across);
            maxAcross = Math.max(maxAcross, across);
        }

        const along = maxAlong - minAlong;
        const across = maxAcross - minAcross;

        if (along * across < smallest) {
            const edge = Math.atan2(ux, uy) / RAD;

            smallest = along * across;
            bearing = along >= across ? edge : edge + 90;
        }
    }

    return ((bearing % 180) + 180) % 180;
}

/**
 * The slope shown before the user turns the arrow: across the ridge, on
 * the side closer to south. Whole degrees.
 */
export function initialAspect(
    polygon: GeoJSON.Polygon,
    roofType: RoofType,
    roofDirectionDeg: number | null,
): number {
    if (roofType === 'flat') {
        return 0;
    }

    const ridge =
        roofDirectionDeg ??
        ridgeBearing(
            (polygon.coordinates[0] ?? []).map(([lng, lat]): LngLat => [
                lng,
                lat,
            ]),
        );
    const slopes = [compassToAspect(ridge + 90), compassToAspect(ridge - 90)];
    const [a, b] = slopes.map(Math.abs);

    // A north–south ridge: east and west are equally far from south.
    if (Math.abs(a - b) < TIE_DEG) {
        return EAST;
    }

    return normalizeAspect(Math.round(a < b ? slopes[0] : slopes[1]));
}
