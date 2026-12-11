import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { EMPTY_DRAW } from './draw';
import type { DrawAction, DrawState } from './draw';
import {
    asMap,
    FakeMap,
    fakeMarkers,
    resetFakeMaps,
} from './test-utils/fake-map';
import { setMapTokens } from './test-utils/tokens';
import { readMapTokens } from './tokens';
import type { MapTokens } from './tokens';
import { useDrawLayers } from './use-draw-layers';

vi.mock('maplibre-gl', async () =>
    (await import('./test-utils/fake-map')).fakeMapLibre(),
);

type Dispatch = (action: DrawAction) => void;

const THREE_VERTICES: DrawState = {
    vertices: [
        [19.2772, 42.4323],
        [19.2774, 42.4322],
        [19.2773, 42.4321],
    ],
    closed: false,
    error: null,
};

const AT = { lng: 19.2772, lat: 42.4323 };

let fake: FakeMap;
let tokens: MapTokens;

function renderLayers(state: DrawState, active = true) {
    const dispatch = vi.fn<Dispatch>();
    const view = renderHook(
        (props: { state: DrawState; active: boolean }) =>
            useDrawLayers(
                asMap(fake),
                props.state,
                props.active,
                dispatch,
                tokens,
            ),
        { initialProps: { state, active } },
    );

    return { ...view, dispatch };
}

beforeEach(() => {
    resetFakeMaps();
    setMapTokens();
    tokens = readMapTokens();
    fake = new FakeMap({ container: document.createElement('div') });
});

describe('useDrawLayers', () => {
    it('turns double-click zoom off while drawing', () => {
        renderLayers(EMPTY_DRAW);

        expect(fake.doubleClickZoom.disable).toHaveBeenCalled();
    });

    it('adds a vertex where the map is clicked', () => {
        const { dispatch } = renderLayers(EMPTY_DRAW);

        fake.emit('click', { lngLat: AT });

        expect(dispatch).toHaveBeenCalledWith({
            type: 'add',
            at: [19.2772, 42.4323],
        });
    });

    it('closes the shape on a double click', () => {
        const { dispatch } = renderLayers(THREE_VERTICES);

        fake.emit('dblclick');

        expect(dispatch).toHaveBeenCalledWith({ type: 'close' });
    });

    it('takes a double click as one vertex and the close', () => {
        const { dispatch } = renderLayers(THREE_VERTICES);

        // MapLibre reports both clicks of a double click before `dblclick`.
        fake.emit('click', {
            lngLat: AT,
            originalEvent: new MouseEvent('click', { detail: 1 }),
        });
        fake.emit('click', {
            lngLat: AT,
            originalEvent: new MouseEvent('click', { detail: 2 }),
        });
        fake.emit('dblclick');

        expect(dispatch.mock.calls).toEqual([
            [{ type: 'add', at: [19.2772, 42.4323] }],
            [{ type: 'close' }],
        ]);
    });

    it('marks every vertex', () => {
        renderLayers(THREE_VERTICES);

        expect(fakeMarkers).toHaveLength(3);
        expect(fakeMarkers.map((marker) => marker.lngLat)).toEqual(
            THREE_VERTICES.vertices,
        );
    });

    it('cleans up when drawing stops', () => {
        const { rerender } = renderLayers(THREE_VERTICES);

        rerender({ state: THREE_VERTICES, active: false });

        for (const marker of fakeMarkers) {
            expect(marker.remove).toHaveBeenCalled();
        }

        expect(fake.doubleClickZoom.enable).toHaveBeenCalled();
    });
});
