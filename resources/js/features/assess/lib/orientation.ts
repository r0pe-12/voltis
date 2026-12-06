/**
 * The side a roof faces and the outline of a roof as a small drawing.
 * An aspect is the PVGIS azimuth in degrees: 0 = south, 90 = west,
 * -90 = east, ±180 = north.
 */

export type AspectLabel =
    | 'jug'
    | 'jugozapad'
    | 'zapad'
    | 'sjeverozapad'
    | 'sjever'
    | 'sjeveroistok'
    | 'istok'
    | 'jugoistok';

const ASPECT_LABELS: readonly AspectLabel[] = [
    'jug',
    'jugozapad',
    'zapad',
    'sjeverozapad',
    'sjever',
    'sjeveroistok',
    'istok',
    'jugoistok',
];

/** `54` → `jugozapad`, `-90` → `istok`: the nearest of the eight sides. */
export function aspectLabel(aspectDeg: number): AspectLabel {
    const sector = ((Math.round(aspectDeg / 45) % 8) + 8) % 8;

    return ASPECT_LABELS[sector];
}

/** `54` → `234`, `-90` → `90`: the compass bearing (0 = north) in [0, 360). */
export function aspectToCompass(aspectDeg: number): number {
    return (((aspectDeg + 180) % 360) + 360) % 360;
}

/**
 * The unit vector an arrow for this aspect points along in SVG coordinates,
 * where north is up and y grows downwards: south is `{ x: 0, y: 1 }`.
 */
export function arrowVector(aspectDeg: number): { x: number; y: number } {
    const compass = (aspectToCompass(aspectDeg) * Math.PI) / 180;

    return { x: Math.sin(compass), y: -Math.cos(compass) };
}

/** A coordinate with two decimals at most, never `-0` or an exponent. */
function coordinate(value: number): string {
    return String(Number(value.toFixed(2)));
}

/**
 * The SVG path (`M … L … Z`) of a `[lng, lat]` ring inside a `size` × `size`
 * box: north is up, metres are equally long both ways (longitude is shrunk
 * by the cosine of the mean latitude), the longer side fills the box up to
 * the padding and the outline is centred. The closing point of a GeoJSON
 * ring is not repeated and a point that is no pair of finite numbers is
 * skipped; a ring with no point left gives an empty path, and one with no
 * extent sits in the middle of the box.
 */
export function outlinePath(
    ring: [number, number][],
    size: number,
    padding = 12,
): string {
    const points = ring.filter(
        (point) => Number.isFinite(point[0]) && Number.isFinite(point[1]),
    );
    const first = points.at(0);
    const last = points.at(-1);

    if (
        points.length > 1 &&
        first !== undefined &&
        last !== undefined &&
        first[0] === last[0] &&
        first[1] === last[1]
    ) {
        points.pop();
    }

    if (points.length === 0) {
        return '';
    }

    const meanLat =
        points.reduce((sum, [, lat]) => sum + lat, 0) / points.length;
    const shrink = Math.cos((meanLat * Math.PI) / 180);
    const projected = points.map(([lng, lat]) => ({
        x: lng * shrink,
        y: -lat,
    }));
    const xs = projected.map((point) => point.x);
    const ys = projected.map((point) => point.y);
    const minX = Math.min(...xs);
    const maxX = Math.max(...xs);
    const minY = Math.min(...ys);
    const maxY = Math.max(...ys);
    const extent = Math.max(maxX - minX, maxY - minY);
    const room = Math.max(0, size - 2 * padding);
    const scale = extent > 0 ? room / extent : 0;
    const centreX = (minX + maxX) / 2;
    const centreY = (minY + maxY) / 2;

    return `${projected
        .map((point, index) => {
            const x = size / 2 + (point.x - centreX) * scale;
            const y = size / 2 + (point.y - centreY) * scale;

            return `${index === 0 ? 'M' : 'L'}${coordinate(x)} ${coordinate(y)}`;
        })
        .join(' ')} Z`;
}
