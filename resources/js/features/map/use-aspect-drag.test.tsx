import { renderHook } from '@testing-library/react';
import type * as GeoJSON from 'geojson';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { destination, ringCentroid } from './geo';
import type { LngLat } from './geo';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';
import { SHOWCASE_RING } from './test-utils/shapes';
import { useAspectDrag } from './use-aspect-drag';

const polygon: GeoJSON.Polygon = {
    type: 'Polygon',
    coordinates: [SHOWCASE_RING],
};

const C = ringCentroid(SHOWCASE_RING);

/** A map pointer event over a place, as MapLibre hands it to a listener. */
function over([lng, lat]: LngLat) {
    return { point: { x: 0, y: 0 }, lngLat: { lng, lat } };
}

let fake: FakeMap;
let onChange: ReturnType<typeof vi.fn<(aspect: number) => void>>;

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap();
    onChange = vi.fn<(aspect: number) => void>();
});

describe('useAspectDrag', () => {
    it('turns the arrow while its handle is dragged', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { part: 'handle' } },
        ]);
        renderHook(() => useAspectDrag(asMap(fake), polygon, onChange));

        fake.emit('mousedown');
        expect(fake.dragPan.disable).toHaveBeenCalled();

        fake.emit('mousemove', over(destination(C, 234, 20)));
        expect(onChange).toHaveBeenLastCalledWith(54);

        fake.emit('mousemove', over(destination(C, 2, 20)));
        expect(onChange).toHaveBeenLastCalledWith(-178);

        fake.emit('mouseup');
        expect(fake.dragPan.enable).toHaveBeenCalled();
    });

    it('leaves the map alone away from the handle', () => {
        renderHook(() => useAspectDrag(asMap(fake), polygon, onChange));

        fake.emit('mousedown');
        fake.emit('mousemove', over(destination(C, 234, 20)));

        expect(onChange).not.toHaveBeenCalled();
        expect(fake.dragPan.disable).not.toHaveBeenCalled();
    });

    it('gives the map back its panning when the mouse is let go outside it', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { part: 'handle' } },
        ]);
        renderHook(() => useAspectDrag(asMap(fake), polygon, onChange));

        fake.emit('mousedown');
        window.dispatchEvent(new MouseEvent('mouseup'));

        expect(fake.dragPan.enable).toHaveBeenCalledTimes(1);

        fake.emit('mousemove', over(destination(C, 234, 20)));
        expect(onChange).not.toHaveBeenCalled();
    });
});
