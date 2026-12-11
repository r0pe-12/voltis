import type { Map as MapLibreMap, MapMouseEvent } from 'maplibre-gl';
import { useEffect, useEffectEvent } from 'react';
import { tileHitAt } from './building-picker';
import type { TileHit } from './building-picker';
import type { LngLat } from './geo';

/**
 * Reports clicks on the map while `enabled`: the clicked place and the
 * building tile drawn under it, which the selection later hides.
 */
export function useBuildingClick(
    map: MapLibreMap | null,
    enabled: boolean,
    onClick: (lngLat: LngLat, tile: TileHit) => void,
): void {
    const report = useEffectEvent(onClick);

    useEffect(() => {
        if (map === null || !enabled) {
            return;
        }

        const listener = (event: MapMouseEvent): void => {
            report(
                [event.lngLat.lng, event.lngLat.lat],
                tileHitAt(map, event.point),
            );
        };

        map.on('click', listener);

        return () => {
            map.off('click', listener);
        };
    }, [map, enabled]);
}
