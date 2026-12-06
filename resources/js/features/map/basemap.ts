import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { ATTRIBUTION } from './constants';
import type { MapTokens } from './tokens';

/** Natural Earth shaded relief: our own terrain hillshade replaces it. */
const SHADED_RELIEF_SOURCE = 'ne2_shaded';

const DROPPED_LAYERS = /shield|airport|label_country|label_state/;

const GREEN_LAYERS = new Set(['park', 'landcover_wood']);

const LABEL_HALO = '#FFFFFF';

function isDropped(layer: LayerSpecification): boolean {
    return (
        ('source' in layer && layer.source === SHADED_RELIEF_SOURCE) ||
        DROPPED_LAYERS.test(layer.id)
    );
}

function hidden<T extends LayerSpecification>(layer: T): T {
    return { ...layer, layout: { ...layer.layout, visibility: 'none' } };
}

/** The first matching rule wins, in the order of the design prototype. */
function restyleLayer(
    layer: LayerSpecification,
    t: MapTokens,
): LayerSpecification {
    if (layer.id === 'background' && layer.type === 'background') {
        layer.paint = { ...layer.paint, 'background-color': t.land };
    } else if (layer.id === 'water' && layer.type === 'fill') {
        layer.paint = { ...layer.paint, 'fill-color': t.water };
    } else if (layer.id === 'waterway' && layer.type === 'line') {
        layer.paint = { ...layer.paint, 'line-color': t.water };
    } else if (GREEN_LAYERS.has(layer.id) && layer.type === 'fill') {
        layer.paint = {
            ...layer.paint,
            'fill-color': t.green,
            'fill-opacity': 0.8,
        };
    } else if (layer.id === 'landuse_residential' && layer.type === 'fill') {
        layer.paint = { ...layer.paint, 'fill-color': t.land };
    } else if (layer.id === 'building') {
        // Our own extruded buildings replace the flat ones.
        return hidden(layer);
    } else if (
        layer.type === 'line' &&
        layer['source-layer'] === 'transportation'
    ) {
        layer.paint = {
            ...layer.paint,
            'line-color': /casing|rail/.test(layer.id) ? t.ink200 : t.road,
        };
    } else if (layer.type === 'line' && layer['source-layer'] === 'aeroway') {
        layer.paint = { ...layer.paint, 'line-color': t.road };
    } else if (layer.type === 'symbol') {
        layer.paint = {
            ...layer.paint,
            'text-color': /highway-name/.test(layer.id) ? t.ink400 : t.ink500,
            'text-halo-color': LABEL_HALO,
            'text-halo-width': 1.2,
        };
    }

    return layer;
}

/**
 * OpenFreeMap "positron" repainted in our tokens, by the rules of
 * docs/design/prototypes/map.html. Returns a new style; the input is left
 * as it was.
 */
export function restyleBasemap(
    style: StyleSpecification,
    t: MapTokens,
): StyleSpecification {
    const next = structuredClone(style);

    delete next.sources[SHADED_RELIEF_SOURCE];

    next.layers = next.layers
        .filter((layer) => !isDropped(layer))
        .map((layer) => restyleLayer(layer, t));

    const openmaptiles = next.sources.openmaptiles;

    if (openmaptiles?.type === 'vector') {
        openmaptiles.attribution = ATTRIBUTION.basemap;
    }

    return next;
}
