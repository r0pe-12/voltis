import type * as GeoJSON from 'geojson';
import { metresPerDegree } from '../geo';
import type { LngLat } from '../geo';

/** `roof.outline_lonlat` of parcel 2090/144 from `docs/design/data/real-data.json`. */
export const SHOWCASE_RING: LngLat[] = [
    [19.2772361, 42.4323531],
    [19.2773565, 42.4322291],
    [19.2772613, 42.4321798],
    [19.2772139, 42.43223],
    [19.2771435, 42.4323044],
    [19.2772361, 42.4323531],
];

/** A closed, counter-clockwise rectangle whose long side runs along `bearingDeg`. */
export function rectangle(
    center: LngLat,
    lengthM: number,
    widthM: number,
    bearingDeg: number,
): GeoJSON.Polygon {
    const bearing = (bearingDeg * Math.PI) / 180;
    const along = { x: Math.sin(bearing), y: Math.cos(bearing) };
    const across = { x: Math.cos(bearing), y: -Math.sin(bearing) };
    const scale = metresPerDegree(center[1]);

    const corner = (l: number, w: number): LngLat => [
        center[0] + (along.x * l + across.x * w) / scale.x,
        center[1] + (along.y * l + across.y * w) / scale.y,
    ];

    const halfLength = lengthM / 2;
    const halfWidth = widthM / 2;
    const first = corner(halfLength, halfWidth);

    return {
        type: 'Polygon',
        coordinates: [
            [
                first,
                corner(halfLength, -halfWidth),
                corner(-halfLength, -halfWidth),
                corner(-halfLength, halfWidth),
                [...first],
            ],
        ],
    };
}
