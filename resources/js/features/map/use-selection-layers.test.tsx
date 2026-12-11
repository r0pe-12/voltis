import { renderHook } from '@testing-library/react';
import type * as GeoJSON from 'geojson';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';
import type { FakeLayer } from './test-utils/fake-map';
import { rectangle, SHOWCASE_RING } from './test-utils/shapes';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';
import type { MapTokens } from './tokens';
import { useSelectionLayers } from './use-selection-layers';
import type { SelectionView } from './use-selection-layers';

const showcase: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [SHOWCASE_RING],
};

const EMPTY = { type: 'FeatureCollection', features: [] };

const building: SelectionView = {
    kind: 'building',
    polygon: showcase,
    aspectDeg: 54,
    roofHeightM: 12,
    hiddenTileId: 'abc',
};

const drawn: SelectionView = {
    kind: 'drawn',
    polygon: rectangle([19.26, 42.44], 12, 8, 20),
    aspectDeg: -30,
    roofHeightM: 0,
    hiddenTileId: null,
};

let fake: FakeMap;
let tokens: MapTokens;

function renderLayers(view: SelectionView | null, map: FakeMap | null = fake) {
    return renderHook(
        (props: { view: SelectionView | null; map: FakeMap | null }) =>
            useSelectionLayers(
                props.map === null ? null : asMap(props.map),
                props.view,
                tokens,
            ),
        { initialProps: { view, map } },
    );
}

function lastData(source: string): unknown {
    return fake.getSource(source)?.setData.mock.lastCall?.[0];
}

function layer(id: string): FakeLayer {
    const found = fake.getLayer(id);

    if (found === undefined) {
        throw new Error(`The map has no layer "${id}".`);
    }

    return found;
}

function selectionLayerIds(): string[] {
    return fake
        .getStyle()
        .layers.map(({ id }) => id)
        .filter((id) => id.startsWith('selection-') || id.startsWith('gizmo'));
}

beforeEach(() => {
    resetFakeMaps();
    setMapTokens();
    tokens = readMapTokens();
    fake = new FakeMap();
});

describe('useSelectionLayers', () => {
    it('adds the selection and gizmo layers once, in drawing order', () => {
        const { rerender } = renderLayers(null);

        expect(selectionLayerIds()).toEqual([
            'selection-outline',
            'selection-fill',
            'selection-line',
            'selection-3d',
            'gizmo-3d',
        ]);

        // A second `addLayer` of the same id would throw in the fake map.
        rerender({ view: building, map: fake });
        rerender({ view: drawn, map: fake });
        rerender({ view: null, map: fake });

        expect(fake.addLayer).toHaveBeenCalledTimes(5);
        expect(fake.addSource).toHaveBeenCalledTimes(2);
    });

    it('paints the layers from the tokens, with the transitions of the design', () => {
        renderLayers(null);

        expect(layer('selection-outline')).toMatchObject({
            type: 'line',
            source: 'selection',
            paint: {
                'line-color': '#0a1220',
                'line-width': 0,
                'line-width-transition': { duration: 200 },
            },
        });
        expect(layer('selection-3d')).toMatchObject({
            type: 'fill-extrusion',
            source: 'selection',
            paint: {
                'fill-extrusion-color': '#ffbe3d',
                'fill-extrusion-color-transition': { duration: 250 },
            },
        });
        expect(layer('selection-fill')).toMatchObject({
            type: 'fill',
            source: 'selection',
            paint: { 'fill-color': '#f5a300', 'fill-opacity': 0.24 },
        });
        expect(layer('selection-line')).toMatchObject({
            type: 'line',
            source: 'selection',
            paint: { 'line-color': '#d98600', 'line-width': 2.5 },
        });
        expect(layer('gizmo-3d')).toMatchObject({
            type: 'fill-extrusion',
            source: 'gizmo',
            paint: {
                'fill-extrusion-color': ['get', 'color'],
                'fill-extrusion-base': ['get', 'b'],
                'fill-extrusion-height': ['get', 'h'],
                'fill-extrusion-vertical-gradient': false,
            },
        });
    });

    it('highlights a selected building and hides the tile under it', () => {
        renderLayers(building);

        expect(lastData('selection')).toEqual({
            type: 'Feature',
            properties: {},
            geometry: showcase,
        });

        const gizmo = lastData('gizmo') as GeoJSON.FeatureCollection;

        expect(gizmo.features).toHaveLength(6);
        expect(gizmo.features[4].properties).toMatchObject({
            part: 'handle',
            b: 12.1,
            h: 12.9,
        });

        expect(fake.setFilter).toHaveBeenLastCalledWith('buildings-3d', [
            '!=',
            ['get', 'id'],
            'abc',
        ]);
        expect(fake.setPaintProperty).toHaveBeenCalledWith(
            'selection-3d',
            'fill-extrusion-height',
            12,
        );
        expect(fake.setPaintProperty).toHaveBeenCalledWith(
            'selection-outline',
            'line-width',
            2,
        );
        expect(fake.setLayoutProperty).toHaveBeenCalledWith(
            'selection-3d',
            'visibility',
            'visible',
        );
        expect(fake.setLayoutProperty).toHaveBeenCalledWith(
            'selection-fill',
            'visibility',
            'none',
        );
        expect(fake.setLayoutProperty).toHaveBeenCalledWith(
            'selection-line',
            'visibility',
            'none',
        );
    });

    it('shows a drawn roof flat, without the extrusion', () => {
        renderLayers(drawn);

        expect(fake.setLayoutProperty).toHaveBeenCalledWith(
            'selection-3d',
            'visibility',
            'none',
        );
        expect(fake.setLayoutProperty).toHaveBeenCalledWith(
            'selection-fill',
            'visibility',
            'visible',
        );
        expect(fake.setLayoutProperty).toHaveBeenCalledWith(
            'selection-line',
            'visibility',
            'visible',
        );
        expect(fake.setFilter).toHaveBeenLastCalledWith('buildings-3d', null);
        expect(
            (lastData('gizmo') as GeoJSON.FeatureCollection).features,
        ).toHaveLength(6);
    });

    it('empties the layers and shows every tile again without a selection', () => {
        const { rerender } = renderLayers(building);

        rerender({ view: null, map: fake });

        expect(lastData('selection')).toEqual(EMPTY);
        expect(lastData('gizmo')).toEqual(EMPTY);
        expect(fake.setFilter).toHaveBeenLastCalledWith('buildings-3d', null);
        expect(fake.setPaintProperty).toHaveBeenLastCalledWith(
            'selection-outline',
            'line-width',
            0,
        );
    });

    it('starts empty when nothing is selected', () => {
        renderLayers(null);

        expect(lastData('selection')).toEqual(EMPTY);
        expect(lastData('gizmo')).toEqual(EMPTY);
        expect(fake.setFilter).toHaveBeenLastCalledWith('buildings-3d', null);
    });

    it('turns only the arrow when the aspect changes', () => {
        const { rerender } = renderLayers(building);
        const selection = fake.getSource('selection');
        const gizmo = fake.getSource('gizmo');

        selection?.setData.mockClear();
        gizmo?.setData.mockClear();
        fake.setFilter.mockClear();

        // A fresh object with the same roof, as the page makes on every render.
        rerender({ view: { ...building }, map: fake });

        expect(gizmo?.setData).not.toHaveBeenCalled();

        rerender({ view: { ...building, aspectDeg: 59 }, map: fake });

        expect(gizmo?.setData).toHaveBeenCalledTimes(1);
        expect(selection?.setData).not.toHaveBeenCalled();
        expect(fake.setFilter).not.toHaveBeenCalled();
    });

    it('shows the tile again when the next roof has none to hide', () => {
        const { rerender } = renderLayers(building);

        rerender({ view: { ...building, hiddenTileId: null }, map: fake });

        expect(fake.setFilter).toHaveBeenLastCalledWith('buildings-3d', null);
    });

    it('waits for the map', () => {
        const { rerender } = renderLayers(building, null);

        expect(fake.addLayer).not.toHaveBeenCalled();

        rerender({ view: building, map: fake });

        expect(selectionLayerIds()).toHaveLength(5);
        expect(
            (lastData('gizmo') as GeoJSON.FeatureCollection).features,
        ).toHaveLength(6);
    });
});
