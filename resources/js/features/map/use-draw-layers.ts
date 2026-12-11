import type * as GeoJSON from 'geojson';
import { Marker } from 'maplibre-gl';
import type {
    GeoJSONSource,
    Map as MapLibreMap,
    MapMouseEvent,
} from 'maplibre-gl';
import { animate } from 'motion/react';
import { useEffect, useEffectEvent, useRef } from 'react';
import { cn } from '@/lib/utils';
import { prefersReducedMotion } from './camera';
import { EASE_OUT, LAYER } from './constants';
import { canClose } from './draw';
import type { DrawAction, DrawState } from './draw';
import type { LngLat } from './geo';
import type { MapTokens } from './tokens';
import { isRepeatClick } from './use-building-click';
import { useIsMobile } from './use-is-mobile';

const DRAW_SOURCE = 'draw';

const GUIDE_SOURCE = 'draw-guide';

const FILL_OPACITY = 0.24;

// MOTION §3.1: a new vertex grows in, the closed shape fills in.
const VERTEX_IN_S = 0.12;
const FILL_IN_MS = 200;

const CHIP_TEXT = 'površina se računa kad zatvoriš oblik';

// The chip hangs this far under the pointer, clear of the cursor.
const CHIP_GAP_PX = 16;

const EMPTY: GeoJSON.FeatureCollection = {
    type: 'FeatureCollection',
    features: [],
};

/** The sources and layers, added once per map; the data comes later. */
function ensureLayers(map: MapLibreMap, t: MapTokens): void {
    if (map.getSource(DRAW_SOURCE) !== undefined) {
        return;
    }

    map.addSource(DRAW_SOURCE, { type: 'geojson', data: EMPTY });
    map.addSource(GUIDE_SOURCE, { type: 'geojson', data: EMPTY });

    map.addLayer({
        id: LAYER.drawFill,
        type: 'fill',
        source: DRAW_SOURCE,
        filter: ['==', ['geometry-type'], 'Polygon'],
        paint: {
            'fill-color': t.sun500,
            'fill-opacity': 0,
            'fill-opacity-transition': { duration: FILL_IN_MS, delay: 0 },
        },
    });
    map.addLayer({
        id: LAYER.drawLine,
        type: 'line',
        source: DRAW_SOURCE,
        filter: ['==', ['geometry-type'], 'LineString'],
        layout: { 'line-join': 'round', 'line-cap': 'round' },
        paint: { 'line-color': t.sun600, 'line-width': 2.5 },
    });
    map.addLayer({
        id: LAYER.drawGuide,
        type: 'line',
        source: GUIDE_SOURCE,
        paint: {
            'line-color': t.sun600,
            'line-width': 2,
            'line-dasharray': [2, 2],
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

function line(coordinates: LngLat[]): GeoJSON.Feature {
    return {
        type: 'Feature',
        properties: {},
        geometry: { type: 'LineString', coordinates },
    };
}

/** The edges drawn so far and, once closed, the shape itself. */
function shapeData(
    vertices: LngLat[],
    closed: boolean,
): GeoJSON.FeatureCollection {
    if (vertices.length < 2) {
        return EMPTY;
    }

    if (!closed) {
        return { type: 'FeatureCollection', features: [line(vertices)] };
    }

    const ring = [...vertices, vertices[0]];

    return {
        type: 'FeatureCollection',
        features: [
            line(ring),
            {
                type: 'Feature',
                properties: {},
                geometry: { type: 'Polygon', coordinates: [ring] },
            },
        ],
    };
}

/** The dashed edge from the last vertex to the pointer. */
function guideData(
    from: LngLat | null,
    pointer: LngLat | null,
): GeoJSON.Feature | GeoJSON.FeatureCollection {
    return from === null || pointer === null ? EMPTY : line([from, pointer]);
}

/**
 * A white dot with a `sun-600` ring; the first one has an `ink-950` ring and
 * closes the shape, so it is a 44 px target for a finger.
 */
function vertexElement(first: boolean): {
    element: HTMLElement;
    dot: HTMLElement;
} {
    const element = document.createElement('div');
    const dot = document.createElement('span');

    element.className = first
        ? 'flex size-11 cursor-pointer items-center justify-center'
        : 'pointer-events-none flex size-3 items-center justify-center';
    dot.className = cn(
        'size-3 shrink-0 rounded-full border-[2.5px] bg-white',
        first ? 'border-ink-950' : 'border-sun-600',
    );
    element.append(dot);

    return { element, dot };
}

function chipElement(container: HTMLElement): HTMLElement {
    const chip = document.createElement('div');

    chip.setAttribute('aria-hidden', 'true');
    chip.className =
        'pointer-events-none absolute top-0 left-0 flex h-7.5 items-center rounded-sm bg-ink-950 px-2.5 font-mono text-[13px] whitespace-nowrap text-white shadow-md';
    chip.textContent = CHIP_TEXT;
    container.append(chip);

    return chip;
}

/**
 * Drawing a roof on the map while `active`: a click adds a vertex, a click on
 * the first vertex or a double click closes the shape (one double click is
 * one vertex and the close). The edges are a line in `sun-600`, the edge to
 * the pointer is dashed, a closed shape fills in; the vertices are markers.
 * On desktop a chip at the pointer says when the area is measured. When it
 * stops being active, all of it goes and double-click zoom comes back.
 */
export function useDrawLayers(
    map: MapLibreMap | null,
    state: DrawState,
    active: boolean,
    dispatch: (action: DrawAction) => void,
    t: MapTokens,
): void {
    const isMobile = useIsMobile();
    const send = useEffectEvent(dispatch);
    const markersRef = useRef<Marker[]>([]);
    const pointerRef = useRef<LngLat | null>(null);
    const { vertices, closed } = state;
    const lastVertex = closed ? null : (vertices.at(-1) ?? null);

    const guideStart = useEffectEvent((): LngLat | null => lastVertex);
    const showsChip = useEffectEvent((): boolean => !isMobile);

    // Before the shape can close, a click on the first vertex is just a
    // click on the map, which adds a vertex there.
    const closeAtFirst = useEffectEvent((event: MouseEvent): void => {
        if (!canClose(state)) {
            return;
        }

        event.stopPropagation();
        dispatch({ type: 'close' });
    });

    useEffect(() => {
        if (map === null || !active) {
            return;
        }

        const markers = markersRef.current;
        let chip: HTMLElement | null = null;

        ensureLayers(map, t);
        map.doubleClickZoom.disable();

        const onClick = (event: MapMouseEvent): void => {
            if (isRepeatClick(event)) {
                return;
            }

            send({ type: 'add', at: [event.lngLat.lng, event.lngLat.lat] });
        };

        const onDoubleClick = (): void => {
            send({ type: 'close' });
        };

        const onMove = (event: MapMouseEvent): void => {
            const pointer: LngLat = [event.lngLat.lng, event.lngLat.lat];

            pointerRef.current = pointer;
            setData(map, GUIDE_SOURCE, guideData(guideStart(), pointer));

            if (!showsChip()) {
                return;
            }

            chip ??= chipElement(map.getContainer());
            chip.hidden = false;
            chip.style.transform = `translate(${event.point.x}px, ${event.point.y + CHIP_GAP_PX}px) translateX(-50%)`;
        };

        const onOut = (): void => {
            pointerRef.current = null;
            setData(map, GUIDE_SOURCE, EMPTY);

            if (chip !== null) {
                chip.hidden = true;
            }
        };

        map.on('click', onClick);
        map.on('dblclick', onDoubleClick);
        map.on('mousemove', onMove);
        map.on('mouseout', onOut);

        return () => {
            map.off('click', onClick);
            map.off('dblclick', onDoubleClick);
            map.off('mousemove', onMove);
            map.off('mouseout', onOut);
            map.doubleClickZoom.enable();

            for (const marker of markers.splice(0)) {
                marker.remove();
            }

            pointerRef.current = null;
            setData(map, DRAW_SOURCE, EMPTY);
            setData(map, GUIDE_SOURCE, EMPTY);
            map.setPaintProperty(LAYER.drawFill, 'fill-opacity', 0);
            chip?.remove();
        };
    }, [map, active, t]);

    useEffect(() => {
        if (map === null || !active) {
            return;
        }

        const markers = markersRef.current;

        // Undo: the markers past the last vertex go.
        for (const marker of markers.splice(vertices.length)) {
            marker.remove();
        }

        vertices.forEach((vertex, i) => {
            if (i < markers.length) {
                markers[i].setLngLat(vertex);

                return;
            }

            const { element, dot } = vertexElement(i === 0);

            if (i === 0) {
                element.addEventListener('click', (event) => {
                    closeAtFirst(event);
                });
            }

            markers.push(new Marker({ element }).setLngLat(vertex).addTo(map));

            if (!prefersReducedMotion()) {
                void animate(
                    dot,
                    { scale: [0, 1] },
                    { duration: VERTEX_IN_S, ease: EASE_OUT },
                );
            }
        });

        setData(map, DRAW_SOURCE, shapeData(vertices, closed));
        map.setPaintProperty(
            LAYER.drawFill,
            'fill-opacity',
            closed ? FILL_OPACITY : 0,
        );
        setData(map, GUIDE_SOURCE, guideData(lastVertex, pointerRef.current));
    }, [map, active, t, vertices, closed, lastVertex]);
}
