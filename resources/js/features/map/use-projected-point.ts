import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useState } from 'react';
import type { LngLat } from './geo';

export type ScreenPoint = { x: number; y: number };

type Projected = {
    map: MapLibreMap;
    lng: number;
    lat: number;
    point: ScreenPoint;
};

/**
 * Where a place on the map is on the screen, in px from the top left corner
 * of the map; follows the camera. `null` without a map or a place.
 */
export function useProjectedPoint(
    map: MapLibreMap | null,
    lngLat: LngLat | null,
): ScreenPoint | null {
    // The numbers, not the array: a caller may build the pair on every render.
    const lng =
        lngLat !== null && Number.isFinite(lngLat[0]) ? lngLat[0] : null;
    const lat =
        lngLat !== null && Number.isFinite(lngLat[1]) ? lngLat[1] : null;
    const [projected, setProjected] = useState<Projected | null>(null);

    useEffect(() => {
        if (map === null || lng === null || lat === null) {
            return;
        }

        const project = (): void => {
            const { x, y } = map.project([lng, lat]);

            setProjected((current) =>
                current !== null &&
                current.map === map &&
                current.lng === lng &&
                current.lat === lat &&
                current.point.x === x &&
                current.point.y === y
                    ? current
                    : { map, lng, lat, point: { x, y } },
            );
        };

        project();
        map.on('move', project);
        map.on('resize', project);

        return () => {
            map.off('move', project);
            map.off('resize', project);
        };
    }, [map, lng, lat]);

    // A point kept from the previous place or map is not this one's.
    return projected !== null &&
        projected.map === map &&
        projected.lng === lng &&
        projected.lat === lat
        ? projected.point
        : null;
}
