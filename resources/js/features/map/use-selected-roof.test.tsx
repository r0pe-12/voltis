import { act, renderHook } from '@testing-library/react';
import type { PaddingOptions } from 'maplibre-gl';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import emapaFixture from '@/fixtures/buildings-at.emapa.json';
import overtureFixture from '@/fixtures/buildings-at.overture.json';
import { useMapStore } from '@/stores/map';
import type { BuildingAtResponse } from '@/types/contracts';
import { ringCentroid } from './geo';
import type { LngLat } from './geo';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';
import { rectangle, SHOWCASE_RING } from './test-utils/shapes';
import { selectionView, useSelectedRoof } from './use-selected-roof';
import type { ClickHit } from './use-selected-roof';

const emapa = emapaFixture as BuildingAtResponse;
const overture = overtureFixture as BuildingAtResponse;

const PADDING: PaddingOptions = { top: 0, left: 0, right: 440, bottom: 0 };

/** Another part of the Overture building: the same GERS id, its own outline. */
const overturePartB: BuildingAtResponse = {
    ...overture,
    geometry: rectangle([19.2775, 42.4321], 14, 9, 30),
};

function mediaQueryList(query: string, matches: boolean): MediaQueryList {
    return {
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    };
}

function reduceMotion(): void {
    vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
        mediaQueryList(query, query === '(prefers-reduced-motion: reduce)'),
    );
}

let fake: FakeMap;
let clickHitRef: { current: ClickHit | null };

function renderSelectedRoof(initialMap: FakeMap | null = fake) {
    return renderHook(
        ({ map }: { map: FakeMap | null }) =>
            useSelectedRoof(
                map === null ? null : asMap(map),
                clickHitRef,
                () => PADDING,
            ),
        { initialProps: { map: initialMap } },
    );
}

function easeTarget(call = 0): { center: LngLat } & Record<string, unknown> {
    return fake.easeTo.mock.calls[call][0] as { center: LngLat } & Record<
        string,
        unknown
    >;
}

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap({ zoom: 17 });
    fake.project.mockReturnValue({ x: 200, y: 150 });
    clickHitRef = { current: null };
    useMapStore.setState({ selection: null, aspectDeg: null, mode: 'browse' });
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('useSelectedRoof', () => {
    it('shows nothing while nothing is selected', () => {
        const { result } = renderSelectedRoof();

        expect(result.current).toBeNull();
        expect(fake.easeTo).not.toHaveBeenCalled();
        expect(fake.jumpTo).not.toHaveBeenCalled();
    });

    it('shows a roof selected by the chat while the map is open', () => {
        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));

        expect(result.current).toMatchObject({
            key: 'emapa:173393',
            kind: 'building',
            candidate: { emapaId: 173393 },
        });

        expect(fake.easeTo).toHaveBeenCalledTimes(1);
        expect(easeTarget()).toMatchObject({
            zoom: 18.5,
            duration: 600,
            padding: PADDING,
        });

        const [lng, lat] = easeTarget().center;

        expect(Math.abs(lng - 19.27725)).toBeLessThan(1e-4);
        expect(Math.abs(lat - 42.43227)).toBeLessThan(1e-4);
        expect(fake.jumpTo).not.toHaveBeenCalled();
    });

    it('hides the tile under a chat selection once the map is idle', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1', render_height: 9 } },
        ]);

        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));

        expect(result.current?.tile).toBeNull();
        expect(fake.queryRenderedFeatures).not.toHaveBeenCalled();

        act(() => fake.emit('idle'));

        expect(result.current?.tile).toEqual({ id: 'ovt-1', renderHeight: 9 });
        expect(fake.queryRenderedFeatures).toHaveBeenCalledWith(
            { x: 200, y: 150 },
            { layers: ['buildings-3d'] },
        );

        const [lng, lat] = fake.project.mock.calls[0][0] as LngLat;
        const [centreLng, centreLat] = ringCentroid(SHOWCASE_RING);

        expect(lng).toBeCloseTo(centreLng, 9);
        expect(lat).toBeCloseTo(centreLat, 9);

        if (result.current === null) {
            throw new Error('A roof is selected.');
        }

        // The height from eMapa wins over the one of the tile.
        expect(selectionView(result.current, 54)).toMatchObject({
            hiddenTileId: 'ovt-1',
            roofHeightM: 12,
        });
    });

    it('looks under the roof only once, however often the map idles', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1', render_height: 9 } },
        ]);

        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));
        act(() => fake.emit('idle'));
        act(() => fake.emit('idle'));

        expect(fake.queryRenderedFeatures).toHaveBeenCalledTimes(1);
        expect(result.current?.tile).toEqual({ id: 'ovt-1', renderHeight: 9 });
    });

    it('still looks under the roof when the chat repeats its selection first', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1', render_height: 9 } },
        ]);

        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));
        act(() => useMapStore.getState().select({ ...emapa }));
        act(() => fake.emit('idle'));

        expect(result.current?.tile).toEqual({ id: 'ovt-1', renderHeight: 9 });
    });

    it('has no tile to hide when none is drawn under the roof', () => {
        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));
        act(() => fake.emit('idle'));

        expect(result.current?.tile).toBeNull();

        if (result.current === null) {
            throw new Error('A roof is selected.');
        }

        expect(selectionView(result.current, 54).hiddenTileId).toBeNull();
    });

    it('uses the clicked tile for a click selection', () => {
        const { result } = renderSelectedRoof();

        clickHitRef.current = {
            key: 'emapa:173393',
            tile: { id: 'abc', renderHeight: 12 },
        };
        act(() => useMapStore.getState().select(emapa));
        act(() => fake.emit('idle'));

        expect(result.current?.tile).toEqual({ id: 'abc', renderHeight: 12 });
        expect(fake.queryRenderedFeatures).not.toHaveBeenCalled();
    });

    it('ignores the tile of a click on another building', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1', render_height: 9 } },
        ]);

        const { result } = renderSelectedRoof();

        clickHitRef.current = {
            key: 'overture:ovt-other',
            tile: { id: 'ovt-other', renderHeight: 30 },
        };
        act(() => useMapStore.getState().select(emapa));

        expect(result.current?.tile).toBeNull();

        act(() => fake.emit('idle'));

        expect(result.current?.tile).toEqual({ id: 'ovt-1', renderHeight: 9 });
    });

    it('picks up a selection made before the map mounted', () => {
        useMapStore.getState().select(overture);

        const { result } = renderSelectedRoof();

        expect(result.current?.key).toBe(`overture:${overture.building_id}`);
        // The tile of an Overture building carries its GERS id.
        expect(result.current?.tile).toEqual({
            id: overture.building_id,
            renderHeight: null,
        });
        expect(fake.easeTo).toHaveBeenCalledTimes(1);
        expect(fake.queryRenderedFeatures).not.toHaveBeenCalled();
    });

    it('moves the camera once the map arrives after the selection', () => {
        useMapStore.getState().select(emapa);

        const { result, rerender } = renderSelectedRoof(null);

        expect(result.current?.key).toBe('emapa:173393');
        expect(fake.easeTo).not.toHaveBeenCalled();

        rerender({ map: fake });

        expect(fake.easeTo).toHaveBeenCalledTimes(1);
        expect(result.current?.key).toBe('emapa:173393');
    });

    it('does not move the camera twice for the same building', () => {
        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));

        const first = result.current;

        act(() => useMapStore.getState().select(emapa));
        act(() => useMapStore.getState().select({ ...emapa }));

        expect(fake.easeTo).toHaveBeenCalledTimes(1);
        // Nothing downstream is redrawn either.
        expect(result.current).toBe(first);
    });

    it('follows a click on another part of the same building', () => {
        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(overture));

        expect(result.current?.candidate.polygon).toEqual(overture.geometry);
        expect(fake.easeTo).toHaveBeenCalledTimes(1);

        act(() => useMapStore.getState().select(overturePartB));

        // One key for both parts, yet the outline and the camera follow.
        expect(result.current?.key).toBe(`overture:${overture.building_id}`);
        expect(result.current?.candidate.polygon).toEqual(
            overturePartB.geometry,
        );
        expect(fake.easeTo).toHaveBeenCalledTimes(2);

        const [lng, lat] = easeTarget(1).center;

        expect(lng).toBeCloseTo(19.2775, 5);
        expect(lat).toBeCloseTo(42.4321, 5);

        const partB = result.current;

        act(() => useMapStore.getState().select({ ...overturePartB }));

        expect(fake.easeTo).toHaveBeenCalledTimes(2);
        expect(result.current).toBe(partB);
    });

    it('takes the tile of the clicked part of a multi-part building', () => {
        const { result } = renderSelectedRoof();
        const key = `overture:${overture.building_id}`;

        clickHitRef.current = {
            key,
            tile: { id: 'ovt-showcase', renderHeight: 12.5 },
        };
        act(() => useMapStore.getState().select(overture));

        clickHitRef.current = {
            key,
            tile: { id: 'ovt-showcase', renderHeight: 4 },
        };
        act(() => useMapStore.getState().select(overturePartB));

        expect(result.current?.tile).toEqual({
            id: 'ovt-showcase',
            renderHeight: 4,
        });
    });

    it('forgets the roof when the selection is cleared', () => {
        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));
        expect(result.current).not.toBeNull();

        act(() => useMapStore.getState().clear());

        expect(result.current).toBeNull();
    });

    it('stops waiting for the map once the selection is cleared', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1', render_height: 9 } },
        ]);

        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));
        act(() => useMapStore.getState().clear());
        act(() => fake.emit('idle'));

        expect(fake.listenerCount('idle')).toBe(0);
        expect(fake.queryRenderedFeatures).not.toHaveBeenCalled();
        expect(result.current).toBeNull();
    });

    it('keeps an aspect set together with a selection from outside the map', () => {
        const { result } = renderSelectedRoof();

        act(() => {
            useMapStore.getState().select(emapa);
            useMapStore.getState().setAspect(60);
        });

        expect(result.current?.key).toBe('emapa:173393');
        expect(useMapStore.getState().aspectDeg).toBe(60);
    });

    it('jumps instead of easing with reduced motion', () => {
        reduceMotion();

        const { result } = renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));

        expect(result.current?.key).toBe('emapa:173393');
        expect(fake.easeTo).not.toHaveBeenCalled();
        expect(fake.jumpTo).toHaveBeenCalledTimes(1);
        expect(fake.jumpTo).toHaveBeenCalledWith({
            center: expect.any(Array),
            zoom: 18.5,
            padding: PADDING,
        });
    });

    it('never zooms out of a closer view', () => {
        fake.getZoom.mockReturnValue(19.4);

        renderSelectedRoof();

        act(() => useMapStore.getState().select(emapa));

        expect(easeTarget().zoom).toBe(19.4);
    });

    it('shows a drawn roof without moving the camera', () => {
        const { result } = renderSelectedRoof();
        const polygon = rectangle([19.26, 42.44], 12, 8, 20);

        act(() => useMapStore.getState().finishDrawing(polygon));

        expect(result.current).toMatchObject({
            kind: 'drawn',
            candidate: { source: 'drawn', polygon },
            tile: null,
        });
        expect(fake.easeTo).not.toHaveBeenCalled();
        expect(fake.jumpTo).not.toHaveBeenCalled();

        act(() => fake.emit('idle'));

        expect(fake.queryRenderedFeatures).not.toHaveBeenCalled();
    });

    it('shows no roof for a building without an outline', () => {
        const { result } = renderSelectedRoof();

        act(() =>
            useMapStore.getState().select({
                ...emapa,
                geometry: { type: 'Polygon', coordinates: [] },
            }),
        );

        expect(result.current).toBeNull();
        expect(fake.easeTo).not.toHaveBeenCalled();
    });
});

describe('selectionView', () => {
    it('floats the arrow at the height the API gives', () => {
        const { result } = renderSelectedRoof();

        clickHitRef.current = {
            key: 'emapa:173393',
            tile: { id: 'abc', renderHeight: 30 },
        };
        act(() => useMapStore.getState().select(emapa));

        if (result.current === null) {
            throw new Error('A roof is selected.');
        }

        expect(selectionView(result.current, 54)).toEqual({
            kind: 'building',
            polygon: emapa.geometry,
            aspectDeg: 54,
            roofHeightM: 12,
            hiddenTileId: 'abc',
        });
    });

    it('falls back to the height of the tile, then to the ground', () => {
        const { result } = renderSelectedRoof();
        const flatless: BuildingAtResponse = { ...emapa, height_m: null };

        clickHitRef.current = {
            key: 'emapa:173393',
            tile: { id: 'abc', renderHeight: 9 },
        };
        act(() => useMapStore.getState().select(flatless));

        if (result.current === null) {
            throw new Error('A roof is selected.');
        }

        expect(selectionView(result.current, 0).roofHeightM).toBe(9);
        expect(
            selectionView({ ...result.current, tile: null }, 0).roofHeightM,
        ).toBe(0);
        expect(
            selectionView(
                { ...result.current, tile: { id: 'abc', renderHeight: null } },
                0,
            ).roofHeightM,
        ).toBe(0);
    });

    it('keeps a drawn roof on the ground and hides no tile', () => {
        const { result } = renderSelectedRoof();
        const polygon = rectangle([19.26, 42.44], 12, 8, 20);

        act(() => useMapStore.getState().finishDrawing(polygon));

        if (result.current === null) {
            throw new Error('A roof is selected.');
        }

        expect(selectionView(result.current, -30)).toEqual({
            kind: 'drawn',
            polygon,
            aspectDeg: -30,
            roofHeightM: 0,
            hiddenTileId: null,
        });
    });
});
