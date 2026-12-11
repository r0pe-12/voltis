import type { LayerSpecification, StyleSpecification } from 'maplibre-gl';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { restyleBasemap } from './basemap';
import { ATTRIBUTION } from './constants';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';

function positron(): StyleSpecification {
    return {
        version: 8,
        sources: {
            openmaptiles: {
                type: 'vector',
                url: 'https://tiles.openfreemap.org/planet',
            },
            ne2_shaded: {
                type: 'raster',
                tiles: [
                    'https://tiles.openfreemap.org/natural_earth/ne2sr/{z}/{x}/{y}.png',
                ],
                tileSize: 256,
                maxzoom: 6,
            },
        },
        layers: [
            {
                id: 'background',
                type: 'background',
                paint: { 'background-color': 'rgb(242,243,240)' },
            },
            { id: 'ne2_shaded', type: 'raster', source: 'ne2_shaded' },
            {
                id: 'park',
                type: 'fill',
                source: 'openmaptiles',
                'source-layer': 'park',
                paint: { 'fill-color': 'rgb(230,233,229)' },
            },
            {
                id: 'landcover_wood',
                type: 'fill',
                source: 'openmaptiles',
                'source-layer': 'landcover',
                paint: {
                    'fill-color': 'rgb(220,226,220)',
                    'fill-opacity': 0.1,
                },
            },
            {
                id: 'landuse_residential',
                type: 'fill',
                source: 'openmaptiles',
                'source-layer': 'landuse',
                paint: { 'fill-color': 'rgb(234,234,230)' },
            },
            {
                id: 'water',
                type: 'fill',
                source: 'openmaptiles',
                'source-layer': 'water',
                paint: { 'fill-color': 'rgb(194,200,202)' },
            },
            {
                id: 'waterway',
                type: 'line',
                source: 'openmaptiles',
                'source-layer': 'waterway',
                paint: { 'line-color': 'rgb(194,200,202)' },
            },
            {
                id: 'building',
                type: 'fill',
                source: 'openmaptiles',
                'source-layer': 'building',
                layout: { 'fill-sort-key': 1 },
                paint: { 'fill-color': 'rgb(234,234,229)' },
            },
            {
                id: 'aeroway_runway',
                type: 'line',
                source: 'openmaptiles',
                'source-layer': 'aeroway',
                paint: { 'line-color': 'rgb(240,240,240)', 'line-width': 4 },
            },
            {
                id: 'highway_minor_casing',
                type: 'line',
                source: 'openmaptiles',
                'source-layer': 'transportation',
                paint: { 'line-color': 'rgb(213,213,213)' },
            },
            {
                id: 'highway_minor',
                type: 'line',
                source: 'openmaptiles',
                'source-layer': 'transportation',
                layout: { 'line-cap': 'round' },
                paint: { 'line-color': 'rgb(255,255,255)', 'line-width': 2 },
            },
            {
                id: 'railway',
                type: 'line',
                source: 'openmaptiles',
                'source-layer': 'transportation',
                paint: { 'line-color': 'rgb(234,234,234)' },
            },
            {
                id: 'highway-name-minor',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'transportation_name',
                layout: { 'text-field': '{name}' },
                paint: { 'text-color': 'rgb(117,129,145)' },
            },
            {
                id: 'road_shield_us',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'transportation_name',
                layout: { 'text-field': '{ref}' },
            },
            {
                id: 'place_city',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'place',
                layout: { 'text-field': '{name}' },
            },
            {
                id: 'label_country_1',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'place',
                layout: { 'text-field': '{name}' },
            },
        ],
    };
}

function layer(style: StyleSpecification, id: string): LayerSpecification {
    const found = style.layers.find((candidate) => candidate.id === id);

    if (found === undefined) {
        throw new Error(`Layer ${id} is not in the style`);
    }

    return found;
}

beforeEach(() => {
    setMapTokens();
});

describe('restyleBasemap', () => {
    it('repaints land, water and green in our tokens', () => {
        const t = readMapTokens();
        const style = restyleBasemap(positron(), t);

        expect(layer(style, 'background').paint).toEqual({
            'background-color': t.land,
        });
        expect(layer(style, 'water').paint).toEqual({ 'fill-color': t.water });
        expect(layer(style, 'waterway').paint).toEqual({
            'line-color': t.water,
        });
        expect(layer(style, 'park').paint).toEqual({
            'fill-color': t.green,
            'fill-opacity': 0.8,
        });
        expect(layer(style, 'landcover_wood').paint).toEqual({
            'fill-color': t.green,
            'fill-opacity': 0.8,
        });
        expect(layer(style, 'landuse_residential').paint).toEqual({
            'fill-color': t.land,
        });
    });

    it('hides the flat basemap buildings', () => {
        const style = restyleBasemap(positron(), readMapTokens());

        expect(layer(style, 'building').layout).toEqual({
            'fill-sort-key': 1,
            visibility: 'none',
        });
    });

    it('paints roads in the road token, casings and rails in ink-200', () => {
        const t = readMapTokens();
        const style = restyleBasemap(positron(), t);

        expect(layer(style, 'highway_minor').paint).toEqual({
            'line-color': t.road,
            'line-width': 2,
        });
        expect(layer(style, 'highway_minor_casing').paint).toEqual({
            'line-color': t.ink200,
        });
        expect(layer(style, 'railway').paint).toEqual({
            'line-color': t.ink200,
        });
        expect(layer(style, 'aeroway_runway').paint).toEqual({
            'line-color': t.road,
            'line-width': 4,
        });
    });

    it('sets label colours and a white halo', () => {
        const t = readMapTokens();
        const style = restyleBasemap(positron(), t);

        expect(layer(style, 'highway-name-minor').paint).toEqual({
            'text-color': t.ink400,
            'text-halo-color': '#FFFFFF',
            'text-halo-width': 1.2,
        });
        expect(layer(style, 'place_city').paint).toEqual({
            'text-color': t.ink500,
            'text-halo-color': '#FFFFFF',
            'text-halo-width': 1.2,
        });
    });

    it('drops the shaded relief, shields and country labels', () => {
        const style = restyleBasemap(positron(), readMapTokens());

        expect(style.sources).not.toHaveProperty('ne2_shaded');
        expect(style.layers.map((candidate) => candidate.id)).toEqual([
            'background',
            'park',
            'landcover_wood',
            'landuse_residential',
            'water',
            'waterway',
            'building',
            'aeroway_runway',
            'highway_minor_casing',
            'highway_minor',
            'railway',
            'highway-name-minor',
            'place_city',
        ]);
    });

    it('drops airport and state labels too', () => {
        const input = positron();
        input.layers.push(
            {
                id: 'airport',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'aerodrome_label',
            },
            {
                id: 'label_state',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'place',
            },
            {
                id: 'highway-shield-non-us',
                type: 'symbol',
                source: 'openmaptiles',
                'source-layer': 'transportation_name',
            },
        );

        const ids = restyleBasemap(input, readMapTokens()).layers.map(
            (candidate) => candidate.id,
        );

        expect(ids).not.toContain('airport');
        expect(ids).not.toContain('label_state');
        expect(ids).not.toContain('highway-shield-non-us');
    });

    it('credits the basemap on its source', () => {
        const style = restyleBasemap(positron(), readMapTokens());

        expect(style.sources.openmaptiles).toEqual({
            type: 'vector',
            url: 'https://tiles.openfreemap.org/planet',
            attribution: ATTRIBUTION.basemap,
        });
    });

    it('leaves the style it was given untouched', () => {
        const input = positron();

        restyleBasemap(input, readMapTokens());

        expect(input).toEqual(positron());
        expect(input.layers.map((candidate) => candidate.id)).toContain(
            'road_shield_us',
        );
        expect(input.sources).toHaveProperty('ne2_shaded');
    });

    it('keeps everything it has no rule for', () => {
        const input = positron();
        input.layers.push({
            id: 'boundary_state',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'boundary',
            paint: { 'line-color': 'rgb(230,204,207)' },
        });
        const style = restyleBasemap(input, readMapTokens());

        expect(layer(style, 'boundary_state')).toEqual(
            layer(input, 'boundary_state'),
        );
        expect(layer(style, 'highway_minor').layout).toEqual({
            'line-cap': 'round',
        });
        expect(style.version).toBe(8);
    });
});
