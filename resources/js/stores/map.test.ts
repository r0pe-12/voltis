import type * as GeoJSON from 'geojson';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import buildingsAtEmapa from '@/fixtures/buildings-at.emapa.json';
import type { BuildingAtResponse } from '@/types/contracts';
import { useMapStore } from './map';

const building = buildingsAtEmapa as BuildingAtResponse;

const polygon: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [
        [
            [19.27, 42.43],
            [19.28, 42.43],
            [19.28, 42.44],
            [19.27, 42.43],
        ],
    ],
};

beforeEach(() => {
    useMapStore.getState().registerFlyTo(null);
    useMapStore.getState().clear();
    useMapStore.getState().highlight(null);
});

describe('useMapStore', () => {
    it('starts empty in browse mode', () => {
        expect(useMapStore.getState()).toMatchObject({
            selection: null,
            aspectDeg: null,
            mode: 'browse',
            highlightedId: null,
        });
    });

    it('selects a building without touching the mode or the aspect', () => {
        useMapStore.getState().setAspect(60);
        useMapStore.getState().startDrawing();
        useMapStore.getState().select(building);

        expect(useMapStore.getState()).toMatchObject({
            selection: { kind: 'building', building },
            aspectDeg: 60,
            mode: 'draw',
        });
    });

    it('finishes a drawing and clears back to browsing', () => {
        useMapStore.getState().startDrawing();
        expect(useMapStore.getState().mode).toBe('draw');

        useMapStore.getState().finishDrawing(polygon);
        expect(useMapStore.getState()).toMatchObject({
            selection: { kind: 'drawn', polygon },
            mode: 'browse',
        });

        useMapStore.getState().setAspect(-90);
        useMapStore.getState().startDrawing();
        useMapStore.getState().clear();
        expect(useMapStore.getState()).toMatchObject({
            selection: null,
            aspectDeg: null,
            mode: 'browse',
        });
    });

    it('highlights a building by id', () => {
        useMapStore.getState().highlight('173393');

        expect(useMapStore.getState().highlightedId).toBe('173393');
    });

    it('flies a registered map right away', () => {
        const flyTo = vi.fn();
        useMapStore.getState().registerFlyTo(flyTo);

        useMapStore.getState().flyTo(19.2, 42.4);
        useMapStore.getState().flyTo(19.3, 42.5, 18);

        expect(flyTo.mock.calls).toEqual([
            [19.2, 42.4],
            [19.3, 42.5, 18],
        ]);
    });

    it('remembers a flight until a map registers', () => {
        useMapStore.getState().flyTo(19.1, 42.1);
        useMapStore.getState().flyTo(19.277539, 42.431993, 17.5);

        const flyTo = vi.fn();
        useMapStore.getState().registerFlyTo(flyTo);

        expect(flyTo.mock.calls).toEqual([[19.277539, 42.431993, 17.5]]);

        useMapStore.getState().registerFlyTo(vi.fn());
        expect(flyTo).toHaveBeenCalledTimes(1);
    });

    it('stops flying a map that unregistered', () => {
        const oldMap = vi.fn();
        useMapStore.getState().registerFlyTo(oldMap);
        useMapStore.getState().registerFlyTo(null);

        useMapStore.getState().flyTo(19.3, 42.5);
        expect(oldMap).not.toHaveBeenCalled();

        const newMap = vi.fn();
        useMapStore.getState().registerFlyTo(newMap);
        expect(newMap).toHaveBeenCalledWith(19.3, 42.5);
    });
});
