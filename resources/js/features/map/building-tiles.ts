import { addProtocol } from 'maplibre-gl';
import type {
    ExpressionSpecification,
    FillExtrusionLayerSpecification,
    VectorSourceSpecification,
} from 'maplibre-gl';
import { PMTiles, Protocol } from 'pmtiles';
import {
    ATTRIBUTION,
    BUILDING_SOURCE_LAYER,
    BUILDING_TILES_PATH,
    LAYER,
} from './constants';
import { buildingColorExpression } from './potential';
import type { MapTokens } from './tokens';

/** `pmtiles`: our Overture tiles; `fallback`: OpenFreeMap buildings, no potential. */
export type BuildingTilesMode = 'pmtiles' | 'fallback';

const BUILDING_SOURCE = 'buildings';

const BUILDING_MIN_ZOOM = 14;

const BASEMAP_SOURCE = 'openmaptiles';

const BASEMAP_BUILDING_LAYER = 'building';

// A building without a height stays a flat footprint: no height is made up.
const BUILDING_HEIGHT: ExpressionSpecification = [
    'coalesce',
    ['get', 'render_height'],
    0,
];

let protocolRegistered = false;

/** MapLibre protocols are global, so `pmtiles://` is registered once per page. */
export function registerPmtilesProtocol(): void {
    if (protocolRegistered) {
        return;
    }

    addProtocol('pmtiles', new Protocol().tile);
    protocolRegistered = true;
}

function buildingTilesHttpUrl(origin?: string): string {
    return `${origin ?? location.origin}${BUILDING_TILES_PATH}`;
}

export function buildingTilesUrl(origin?: string): string {
    return `pmtiles://${buildingTilesHttpUrl(origin)}`;
}

/** Whether the building archive is there; a missing or broken file is `false`. */
export async function probeBuildingTiles(origin?: string): Promise<boolean> {
    try {
        await new PMTiles(buildingTilesHttpUrl(origin)).getHeader();

        return true;
    } catch {
        return false;
    }
}

function extrusionPaint(
    color: ExpressionSpecification | string,
): NonNullable<FillExtrusionLayerSpecification['paint']> {
    return {
        'fill-extrusion-color': color,
        'fill-extrusion-height': BUILDING_HEIGHT,
        'fill-extrusion-base': 0,
        'fill-extrusion-opacity': 1,
        'fill-extrusion-vertical-gradient': true,
    };
}

/** The extruded building layer and, for our own tiles, the source it needs. */
export function buildingLayer(
    mode: BuildingTilesMode,
    t: MapTokens,
    origin?: string,
): {
    source?: { id: 'buildings'; spec: VectorSourceSpecification };
    layer: FillExtrusionLayerSpecification;
} {
    if (mode === 'fallback') {
        return {
            layer: {
                id: LAYER.buildings,
                type: 'fill-extrusion',
                source: BASEMAP_SOURCE,
                'source-layer': BASEMAP_BUILDING_LAYER,
                paint: extrusionPaint(t.ink200),
            },
        };
    }

    return {
        source: {
            id: BUILDING_SOURCE,
            spec: {
                type: 'vector',
                url: buildingTilesUrl(origin),
                attribution: ATTRIBUTION.overture,
            },
        },
        layer: {
            id: LAYER.buildings,
            type: 'fill-extrusion',
            source: BUILDING_SOURCE,
            'source-layer': BUILDING_SOURCE_LAYER,
            minzoom: BUILDING_MIN_ZOOM,
            paint: extrusionPaint(buildingColorExpression(t)),
        },
    };
}
