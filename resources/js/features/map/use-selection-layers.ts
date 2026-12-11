import type * as GeoJSON from 'geojson';
import type { GeoJSONSource, Map as MapLibreMap } from 'maplibre-gl';
import { useEffect } from 'react';
import { LAYER } from './constants';
import { aspectGizmo } from './gizmo';
import type { MapTokens } from './tokens';

/** What the map draws for the selected roof. */
export type SelectionView = {
    kind: 'building' | 'drawn';
    polygon: GeoJSON.Polygon;
    aspectDeg: number;
    /** Where the edge of the roof and the arrow float; 0 for a drawn roof. */
    roofHeightM: number;
    /** The building tile the selection stands in for, hidden while selected. */
    hiddenTileId: string | null;
};

const SELECTION_SOURCE = 'selection';

const GIZMO_SOURCE = 'gizmo';

const OUTLINE_WIDTH = 2;

const EMPTY: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [],
};

/** The sources and layers, added once per map; the data comes later. */
function ensureLayers(map: MapLibreMap, t: MapTokens): void {
    if (map.getSource(SELECTION_SOURCE) !== undefined) {
        return;
    }

    map.addSource(SELECTION_SOURCE, { type: 'geojson', data: EMPTY });
    map.addSource(GIZMO_SOURCE, { type: 'geojson', data: EMPTY });

    // The outline on the ground grows in when a roof is selected (MOTION §3.1).
    map.addLayer({
        id: LAYER.selectionOutline,
        type: 'line',
        source: SELECTION_SOURCE,
        paint: {
            'line-color': t.ink950,
            'line-width': 0,
            'line-width-transition': { duration: 200, delay: 0 },
        },
    });
    map.addLayer({
        id: LAYER.selectionFill,
        type: 'fill',
        source: SELECTION_SOURCE,
        layout: { visibility: 'none' },
        paint: { 'fill-color': t.sun500, 'fill-opacity': 0.24 },
    });
    map.addLayer({
        id: LAYER.selectionLine,
        type: 'line',
        source: SELECTION_SOURCE,
        layout: { visibility: 'none' },
        paint: { 'line-color': t.sun600, 'line-width': 2.5 },
    });
    map.addLayer({
        id: LAYER.selection3d,
        type: 'fill-extrusion',
        source: SELECTION_SOURCE,
        layout: { visibility: 'none' },
        paint: {
            'fill-extrusion-color': t.sun400,
            'fill-extrusion-color-transition': { duration: 250, delay: 0 },
            'fill-extrusion-height': 0,
            'fill-extrusion-opacity': 1,
        },
    });
    map.addLayer({
        id: LAYER.gizmo,
        type: 'fill-extrusion',
        source: GIZMO_SOURCE,
        paint: {
            'fill-extrusion-color': ['get', 'color'],
            'fill-extrusion-base': ['get', 'b'],
            'fill-extrusion-height': ['get', 'h'],
            'fill-extrusion-vertical-gradient': false,
        },
    });
}

function setData(
    map: MapLibreMap,
    source: string,
    data: GeoJSON.Feature | GeoJSON.FeatureCollection,
): void {
    void map.getSource<GeoJSONSource>(source)?.setData(data);
}

function visibility(shown: boolean): 'visible' | 'none' {
    return shown ? 'visible' : 'none';
}

/**
 * Draws the selected roof: a building as an extrusion in `sun-400` in place of
 * its tile, a drawn roof as a flat shape, and over either the edge of the roof
 * and the arrow of its side. `null` clears it and shows every tile again.
 */
export function useSelectionLayers(
    map: MapLibreMap | null,
    view: SelectionView | null,
    t: MapTokens,
): void {
    // The parts, not the object: the page builds a fresh view on every render.
    const kind = view?.kind ?? null;
    const polygon = view?.polygon ?? null;
    const aspectDeg = view?.aspectDeg ?? 0;
    const roofHeightM = view?.roofHeightM ?? 0;
    const hiddenTileId = view?.hiddenTileId ?? null;

    useEffect(() => {
        if (map === null) {
            return;
        }

        ensureLayers(map, t);

        const building = kind === 'building';
        const drawn = kind === 'drawn';

        setData(
            map,
            SELECTION_SOURCE,
            polygon === null
                ? EMPTY
                : { type: 'Feature', properties: {}, geometry: polygon },
        );
        map.setPaintProperty(
            LAYER.selectionOutline,
            'line-width',
            polygon === null ? 0 : OUTLINE_WIDTH,
        );
        map.setLayoutProperty(
            LAYER.selection3d,
            'visibility',
            visibility(building),
        );
        map.setLayoutProperty(
            LAYER.selectionFill,
            'visibility',
            visibility(drawn),
        );
        map.setLayoutProperty(
            LAYER.selectionLine,
            'visibility',
            visibility(drawn),
        );

        if (building) {
            map.setPaintProperty(
                LAYER.selection3d,
                'fill-extrusion-height',
                roofHeightM,
            );
        }

        map.setFilter(
            LAYER.buildings,
            hiddenTileId === null ? null : ['!=', ['get', 'id'], hiddenTileId],
        );
    }, [map, t, kind, polygon, roofHeightM, hiddenTileId]);

    // On its own, so turning the arrow redraws nothing but the arrow.
    useEffect(() => {
        if (map === null) {
            return;
        }

        ensureLayers(map, t);
        setData(
            map,
            GIZMO_SOURCE,
            polygon === null
                ? EMPTY
                : aspectGizmo(polygon, aspectDeg, roofHeightM, t),
        );
    }, [map, t, polygon, aspectDeg, roofHeightM]);
}
