import { addProtocol } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import {
    buildingLayer,
    buildingTilesUrl,
    probeBuildingTiles,
    registerPmtilesProtocol,
} from './building-tiles';
import { ATTRIBUTION } from './constants';
import { buildingColorExpression } from './potential';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';

const pmtiles = vi.hoisted(() => ({
    getHeader: vi.fn<() => Promise<unknown>>(),
    tile: vi.fn(),
}));

vi.mock('pmtiles', () => ({
    PMTiles: vi.fn(function PMTiles() {
        return { getHeader: pmtiles.getHeader };
    }),
    Protocol: vi.fn(function Protocol() {
        return { tile: pmtiles.tile };
    }),
}));

vi.mock('maplibre-gl', () => ({ addProtocol: vi.fn() }));

beforeEach(() => {
    vi.mocked(PMTiles).mockClear();
    pmtiles.getHeader.mockReset();
    setMapTokens();
});

describe('registerPmtilesProtocol', () => {
    it('registers the pmtiles protocol with MapLibre only once', () => {
        registerPmtilesProtocol();
        registerPmtilesProtocol();

        expect(addProtocol).toHaveBeenCalledTimes(1);
        expect(addProtocol).toHaveBeenCalledWith('pmtiles', pmtiles.tile);
    });
});

describe('buildingTilesUrl', () => {
    it('points the pmtiles protocol at the given origin', () => {
        expect(buildingTilesUrl('https://voltis-map.test')).toBe(
            'pmtiles://https://voltis-map.test/tiles/buildings.pmtiles',
        );
    });

    it('uses the page origin by default', () => {
        expect(buildingTilesUrl()).toBe(
            `pmtiles://${location.origin}/tiles/buildings.pmtiles`,
        );
    });
});

describe('probeBuildingTiles', () => {
    it('is true when the archive answers with a header', async () => {
        pmtiles.getHeader.mockResolvedValue({ minZoom: 14, maxZoom: 16 });

        await expect(
            probeBuildingTiles('https://voltis-map.test'),
        ).resolves.toBe(true);
        expect(PMTiles).toHaveBeenCalledWith(
            'https://voltis-map.test/tiles/buildings.pmtiles',
        );
    });

    it('is false when the archive is missing or broken', async () => {
        pmtiles.getHeader.mockRejectedValue(
            new Error('Bad response code: 404'),
        );

        await expect(
            probeBuildingTiles('https://voltis-map.test'),
        ).resolves.toBe(false);
    });

    it('is false when reading the header throws at once', async () => {
        pmtiles.getHeader.mockImplementation(() => {
            throw new Error('Wrong magic number for PMTiles archive');
        });

        await expect(probeBuildingTiles()).resolves.toBe(false);
    });

    it('asks the page origin when no origin is given', async () => {
        pmtiles.getHeader.mockResolvedValue({});

        await probeBuildingTiles();

        expect(location.origin).not.toBe('');
        expect(PMTiles).toHaveBeenCalledTimes(1);
        expect(PMTiles).toHaveBeenCalledWith(
            `${location.origin}/tiles/buildings.pmtiles`,
        );
        expect(vi.mocked(PMTiles).mock.calls[0][0]).not.toContain('undefined');
    });
});

describe('buildingLayer', () => {
    it('draws Overture buildings from the pmtiles archive', () => {
        const t = readMapTokens();
        const { source, layer } = buildingLayer(
            'pmtiles',
            t,
            'https://voltis-map.test',
        );

        expect(source).toEqual({
            id: 'buildings',
            spec: {
                type: 'vector',
                url: 'pmtiles://https://voltis-map.test/tiles/buildings.pmtiles',
                attribution: ATTRIBUTION.overture,
            },
        });
        expect(source?.spec.url).toBe(
            'pmtiles://https://voltis-map.test/tiles/buildings.pmtiles',
        );
        expect(layer['source-layer']).toBe('buildings');
        expect(layer).toEqual({
            id: 'buildings-3d',
            type: 'fill-extrusion',
            source: 'buildings',
            'source-layer': 'buildings',
            minzoom: 14,
            paint: {
                'fill-extrusion-color': buildingColorExpression(t),
                'fill-extrusion-height': [
                    'coalesce',
                    ['get', 'render_height'],
                    0,
                ],
                'fill-extrusion-base': 0,
                'fill-extrusion-opacity': 1,
                'fill-extrusion-vertical-gradient': true,
            },
        });
    });

    it('uses the page origin for the archive by default', () => {
        const { source } = buildingLayer('pmtiles', readMapTokens());

        expect(source?.spec.url).toBe(
            `pmtiles://${location.origin}/tiles/buildings.pmtiles`,
        );
    });

    it('falls back to neutral OpenFreeMap buildings', () => {
        const t = readMapTokens();
        const result = buildingLayer('fallback', t);

        expect(result.source).toBeUndefined();
        expect(result).not.toHaveProperty('source');
        expect(result.layer.id).toBe('buildings-3d');
        expect(result.layer.type).toBe('fill-extrusion');
        expect(result.layer.source).toBe('openmaptiles');
        expect(result.layer['source-layer']).toBe('building');
        expect(result.layer.paint?.['fill-extrusion-color']).toBe(t.ink200);
        expect(result.layer.paint?.['fill-extrusion-height']).toEqual([
            'coalesce',
            ['get', 'render_height'],
            0,
        ]);
    });
});
