import { CloudOff } from 'lucide-react';
import {
    AttributionControl,
    Map as MapLibreMap,
    setWorkerUrl,
} from 'maplibre-gl';
import type {
    RasterDEMSourceSpecification,
    StyleSpecification,
} from 'maplibre-gl';
import 'maplibre-gl/dist/maplibre-gl.css';
import workerUrl from 'maplibre-gl/dist/maplibre-gl-worker.mjs?url';
import { useEffect, useEffectEvent, useRef, useState } from 'react';
import { Button } from '@/components/ui/button';
import { cn } from '@/lib/utils';
import { sources as sourcesPage } from '@/routes';
import { useMapStore } from '@/stores/map';
import { restyleBasemap } from './basemap';
import {
    buildingLayer,
    probeBuildingTiles,
    registerPmtilesProtocol,
} from './building-tiles';
import type { BuildingTilesMode } from './building-tiles';
import { flyToPlace } from './camera';
import {
    BASEMAP_STYLE_URL,
    INITIAL_VIEW,
    LAYER,
    mapAttribution,
    TERRAIN_TILES_URL,
} from './constants';
import { mapLight } from './sun';
import { readMapTokens } from './tokens';
import type { MapTokens } from './tokens';

// MapLibre 6 looks for its worker next to its own module, which the bundler
// moves; without this no tile is ever parsed.
setWorkerUrl(workerUrl);

const TERRAIN_SOURCE = 'dem';

// MapLibre asks for a source of its own for the hillshade next to 3D terrain.
const HILLSHADE_SOURCE = 'dem-hs';

const TERRAIN_EXAGGERATION = 1.2;

/** A probe that never answers counts as no tiles: the basemap must not wait on it. */
const BUILDING_TILES_DEADLINE_MS = 5000;

/** The canvas is a region a screen reader names; MapLibre's own name is English. */
const MAP_LOCALE = { 'Map.Title': 'Mapa' };

/** `basemap`: the style did not arrive; `display`: the map itself could not start. */
type MapFailure = 'basemap' | 'display';

const FAILURE_TEXT: Record<MapFailure, { title: string; body: string }> = {
    basemap: {
        title: 'Podloga mape se ne učitava',
        body: 'OpenFreeMap trenutno ne odgovara. Pokušaj ponovo za koji minut.',
    },
    display: {
        title: 'Mapa ne može da se prikaže',
        body: 'Pregledač nije uspio da pokrene 3D prikaz mape. Pokušaj ponovo ili otvori stranicu u drugom pregledaču.',
    },
};

/** The hillshade goes under this basemap layer, so water and roads stay clean. */
const HILLSHADE_BEFORE_LAYER = 'waterway';

// The only colours outside the tokens: sky and highlight of the prototype.
const SKY_COLOR = '#DCE6F2';

const HIGHLIGHT_COLOR = '#FFFFFF';

/**
 * The credits in our type and ink, the same text on every width: a phone only
 * gets a smaller size and wraps. `!` where maplibre-gl.css sets the property,
 * because its rules are outside the cascade layers and would win.
 */
const ATTRIBUTION_STYLE = cn(
    '[&_.maplibregl-ctrl-attrib]:rounded-tr-sm [&_.maplibregl-ctrl-attrib]:bg-card/85!',
    '[&_.maplibregl-ctrl-attrib]:font-sans [&_.maplibregl-ctrl-attrib]:text-[10px] [&_.maplibregl-ctrl-attrib]:leading-[1.4] [&_.maplibregl-ctrl-attrib]:text-ink-700 md:[&_.maplibregl-ctrl-attrib]:text-[11px]',
    '[&_.maplibregl-ctrl-attrib_a]:text-ink-700!',
);

function terrainSource(): RasterDEMSourceSpecification {
    return {
        type: 'raster-dem',
        tiles: [TERRAIN_TILES_URL],
        encoding: 'terrarium',
        tileSize: 256,
        maxzoom: 14,
    };
}

function isStyle(value: unknown): value is StyleSpecification {
    return (
        typeof value === 'object' &&
        value !== null &&
        'layers' in value &&
        Array.isArray(value.layers) &&
        'sources' in value &&
        typeof value.sources === 'object' &&
        value.sources !== null
    );
}

async function loadBasemapStyle(
    signal: AbortSignal,
): Promise<StyleSpecification> {
    const response = await fetch(BASEMAP_STYLE_URL, { signal });

    if (!response.ok) {
        throw new Error(`Basemap style answered ${response.status}`);
    }

    const style: unknown = await response.json();

    if (!isStyle(style)) {
        throw new Error('Basemap style is not a MapLibre style');
    }

    return style;
}

/** Whether our building tiles are there, `false` once the deadline has passed. */
function probeBuildingTilesInTime(signal: AbortSignal): Promise<boolean> {
    return new Promise((resolve) => {
        const deadline = setTimeout(
            () => resolve(false),
            BUILDING_TILES_DEADLINE_MS,
        );
        const settle = (found: boolean): void => {
            clearTimeout(deadline);
            resolve(found);
        };

        signal.addEventListener('abort', () => settle(false), { once: true });
        void probeBuildingTiles().then(settle);
    });
}

function addTerrain(map: MapLibreMap, t: MapTokens): void {
    map.addSource(TERRAIN_SOURCE, terrainSource());
    map.addSource(HILLSHADE_SOURCE, terrainSource());

    map.addLayer(
        {
            id: LAYER.hillshade,
            type: 'hillshade',
            source: HILLSHADE_SOURCE,
            paint: {
                'hillshade-exaggeration': 0.28,
                'hillshade-shadow-color': t.ink600,
                'hillshade-highlight-color': HIGHLIGHT_COLOR,
                'hillshade-accent-color': t.ink400,
            },
        },
        map.getLayer(HILLSHADE_BEFORE_LAYER) === undefined
            ? undefined
            : HILLSHADE_BEFORE_LAYER,
    );

    map.setTerrain({
        source: TERRAIN_SOURCE,
        exaggeration: TERRAIN_EXAGGERATION,
    });

    map.setSky({
        'sky-color': SKY_COLOR,
        'horizon-color': t.background,
        'fog-color': t.background,
        'sky-horizon-blend': 0.7,
        'horizon-fog-blend': 0.7,
        'fog-ground-blend': 0.35,
    });

    // The sun of this moment over the opening view (SPEC §12.2).
    map.setLight(
        mapLight(new Date(), INITIAL_VIEW.center[1], INITIAL_VIEW.center[0]),
    );
}

function addBuildings(
    map: MapLibreMap,
    mode: BuildingTilesMode,
    t: MapTokens,
): void {
    const { source, layer } = buildingLayer(mode, t);

    if (source !== undefined) {
        map.addSource(source.id, source.spec);
    }

    // Under the labels, so street names stay readable over the buildings.
    const firstLabel = map
        .getStyle()
        .layers.find((candidate) => candidate.type === 'symbol');

    map.addLayer(layer, firstLabel?.id);
}

function createMap(
    container: HTMLElement,
    style: StyleSpecification,
    mode: BuildingTilesMode,
    onLoad: (map: MapLibreMap) => void,
): MapLibreMap {
    const tokens = readMapTokens();

    const map = new MapLibreMap({
        container,
        style: restyleBasemap(style, tokens),
        ...INITIAL_VIEW,
        maxPitch: 70,
        attributionControl: false,
        locale: MAP_LOCALE,
    });

    map.addControl(
        new AttributionControl({
            compact: false,
            customAttribution: mapAttribution(sourcesPage.url()),
        }),
        'bottom-left',
    );

    map.on('load', () => {
        addTerrain(map, tokens);
        addBuildings(map, mode, tokens);

        // The store runs a flight that was asked for before the map existed.
        useMapStore
            .getState()
            .registerFlyTo((lng, lat, zoom) => flyToPlace(map, lng, lat, zoom));

        onLoad(map);
    });

    return map;
}

/**
 * `null` when the map cannot start: MapLibre throws without WebGL2, and the
 * tokens throw without the stylesheet. The cause stays in the console.
 */
function tryCreateMap(
    ...args: Parameters<typeof createMap>
): MapLibreMap | null {
    try {
        return createMap(...args);
    } catch (error) {
        console.error(error);

        return null;
    }
}

/** Stands in for `MapNotice` until the building click brings it. */
function FailureNotice({
    failure,
    onRetry,
}: {
    failure: MapFailure;
    onRetry: () => void;
}) {
    const { title, body } = FAILURE_TEXT[failure];

    return (
        <div className="pointer-events-none absolute inset-0 flex items-end justify-center p-4 md:items-center">
            <div
                role="alert"
                className="pointer-events-auto w-full max-w-[380px] rounded-xl bg-card p-5 shadow-lg"
            >
                <div className="flex size-11 items-center justify-center rounded-md bg-accent text-accent-foreground">
                    <CloudOff aria-hidden="true" className="size-6" />
                </div>
                <h2 className="mt-4 font-display text-lg font-semibold text-ink-950">
                    {title}
                </h2>
                <p className="mt-2 text-sm text-ink-600">{body}</p>
                <Button
                    type="button"
                    onClick={onRetry}
                    className="mt-4 h-11 px-5 text-[15px] font-semibold"
                >
                    Pokušaj ponovo
                </Button>
            </div>
        </div>
    );
}

/**
 * The MapLibre map: basemap in our tokens, terrain, the building layer and
 * the camera the store can fly. `onReady` gets the loaded map and whether the
 * buildings come from our tiles or from the basemap fallback.
 */
export function MapView({
    onReady,
    className,
}: {
    onReady: (map: MapLibreMap, tiles: BuildingTilesMode) => void;
    className?: string;
}) {
    const containerRef = useRef<HTMLDivElement>(null);
    const [attempt, setAttempt] = useState(0);
    const [failure, setFailure] = useState<MapFailure | null>(null);
    const ready = useEffectEvent(onReady);

    useEffect(() => {
        const container = containerRef.current;

        if (container === null) {
            return;
        }

        const abort = new AbortController();
        let map: MapLibreMap | null = null;

        registerPmtilesProtocol();

        void Promise.all([
            loadBasemapStyle(abort.signal).catch(() => null),
            probeBuildingTilesInTime(abort.signal),
        ]).then(([style, hasBuildingTiles]) => {
            if (abort.signal.aborted) {
                return;
            }

            if (style === null) {
                setFailure('basemap');

                return;
            }

            const mode: BuildingTilesMode = hasBuildingTiles
                ? 'pmtiles'
                : 'fallback';

            map = tryCreateMap(container, style, mode, (loaded) =>
                ready(loaded, mode),
            );

            if (map === null) {
                setFailure('display');
            }
        });

        return () => {
            abort.abort();

            if (map !== null) {
                // Never a no-op handler: the next flight must wait for the next map.
                useMapStore.getState().registerFlyTo(null);
                map.remove();
            }
        };
    }, [attempt]);

    return (
        <div className={cn('relative overflow-hidden bg-map-land', className)}>
            <div
                ref={containerRef}
                className={cn('size-full', ATTRIBUTION_STYLE)}
            />
            {failure !== null && (
                <FailureNotice
                    failure={failure}
                    onRetry={() => {
                        setFailure(null);
                        setAttempt((current) => current + 1);
                    }}
                />
            )}
        </div>
    );
}
