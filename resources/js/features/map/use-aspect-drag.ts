import type * as GeoJSON from 'geojson';
import type {
    Map as MapLibreMap,
    MapMouseEvent,
    MapTouchEvent,
    PointLike,
} from 'maplibre-gl';
import { useEffect, useEffectEvent } from 'react';
import { compassToAspect, normalizeAspect } from './aspect';
import { LAYER } from './constants';
import { compassBearing, outerRing, ringCentroid } from './geo';

type PointerEvent = MapMouseEvent | MapTouchEvent;

const HANDLE_PARTS: unknown[] = ['handle', 'handle-ring'];

/** Whether the handle of the roof-side arrow is drawn at a screen point. */
export function handleAt(
    map: Pick<MapLibreMap, 'queryRenderedFeatures'>,
    point: PointLike,
): boolean {
    return map
        .queryRenderedFeatures(point, { layers: [LAYER.gizmo] })
        .some((feature) => HANDLE_PARTS.includes(feature.properties.part));
}

/**
 * Turns the roof-side arrow while its handle is dragged with the mouse or a
 * finger: the side is the compass direction from the centre of the roof to
 * the pointer, in whole degrees. The map does not pan meanwhile; letting the
 * mouse go anywhere, also outside the map, ends the drag.
 */
export function useAspectDrag(
    map: MapLibreMap | null,
    polygon: GeoJSON.Polygon | null,
    onChange: (aspect: number) => void,
): void {
    const report = useEffectEvent(onChange);
    const ring = polygon === null ? null : outerRing(polygon);
    const centre = ring === null ? null : ringCentroid(ring);
    // The numbers, not the pair: the centre is computed on every render.
    const lng = centre?.[0] ?? null;
    const lat = centre?.[1] ?? null;

    useEffect(() => {
        if (map === null || lng === null || lat === null) {
            return;
        }

        let dragging = false;

        const start = (event: PointerEvent): void => {
            if (!handleAt(map, event.point)) {
                return;
            }

            dragging = true;
            map.dragPan.disable();
            window.addEventListener('mouseup', end);
        };

        const move = (event: PointerEvent): void => {
            if (!dragging) {
                return;
            }

            const bearing = compassBearing(
                [lng, lat],
                [event.lngLat.lng, event.lngLat.lat],
            );

            report(normalizeAspect(Math.round(compassToAspect(bearing))));
        };

        const end = (): void => {
            if (!dragging) {
                return;
            }

            dragging = false;
            map.dragPan.enable();
            window.removeEventListener('mouseup', end);
        };

        map.on('mousedown', start);
        map.on('touchstart', start);
        map.on('mousemove', move);
        map.on('touchmove', move);
        map.on('mouseup', end);
        map.on('touchend', end);
        map.on('touchcancel', end);

        return () => {
            map.off('mousedown', start);
            map.off('touchstart', start);
            map.off('mousemove', move);
            map.off('touchmove', move);
            map.off('mouseup', end);
            map.off('touchend', end);
            map.off('touchcancel', end);
            end();
        };
    }, [map, lng, lat]);
}
