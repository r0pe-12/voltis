import { renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import type { TileHit } from './building-picker';
import type { LngLat } from './geo';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';
import { useBuildingClick } from './use-building-click';

type OnClick = (lngLat: LngLat, tile: TileHit) => void;

const CLICK = {
    type: 'click',
    point: { x: 200, y: 150 },
    lngLat: { lng: 19.27727, lat: 42.43223 },
};

let fake: FakeMap;

function renderClick(onClick: OnClick, enabled = true) {
    return renderHook(
        (props: { enabled: boolean; onClick: OnClick }) =>
            useBuildingClick(asMap(fake), props.enabled, props.onClick),
        { initialProps: { enabled, onClick } },
    );
}

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap();
});

describe('useBuildingClick', () => {
    it('reports the clicked place and the building tile under it', () => {
        const onClick = vi.fn<OnClick>();

        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'abc', render_height: 12 } },
        ]);
        renderClick(onClick);

        fake.emit('click', CLICK);

        expect(onClick).toHaveBeenCalledTimes(1);
        expect(onClick).toHaveBeenCalledWith([19.27727, 42.43223], {
            id: 'abc',
            renderHeight: 12,
        });
        expect(fake.queryRenderedFeatures).toHaveBeenCalledWith(
            { x: 200, y: 150 },
            { layers: ['buildings-3d'] },
        );
    });

    it('reports no tile over the basemap fallback or bare ground', () => {
        const onClick = vi.fn<OnClick>();

        renderClick(onClick);

        fake.emit('click', CLICK);
        expect(onClick).toHaveBeenLastCalledWith([19.27727, 42.43223], null);

        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { render_height: 6 } },
        ]);
        fake.emit('click', CLICK);
        expect(onClick).toHaveBeenLastCalledWith([19.27727, 42.43223], null);
    });

    it('picks once for a double click', () => {
        const onClick = vi.fn<OnClick>();

        renderClick(onClick);

        // The second click lands on the map a drawing has just been closed
        // on; it is a zoom, not a new pick.
        fake.emit('click', {
            ...CLICK,
            originalEvent: new MouseEvent('click', { detail: 1 }),
        });
        fake.emit('click', {
            ...CLICK,
            originalEvent: new MouseEvent('click', { detail: 2 }),
        });

        expect(onClick).toHaveBeenCalledTimes(1);
    });

    it('does not listen while it is disabled', () => {
        const onClick = vi.fn<OnClick>();
        const { rerender } = renderClick(onClick, false);

        fake.emit('click', CLICK);
        expect(onClick).not.toHaveBeenCalled();

        rerender({ enabled: true, onClick });
        fake.emit('click', CLICK);
        expect(onClick).toHaveBeenCalledTimes(1);

        rerender({ enabled: false, onClick });
        fake.emit('click', CLICK);
        expect(onClick).toHaveBeenCalledTimes(1);
        expect(fake.listenerCount('click')).toBe(0);
    });

    it('calls the latest handler without listening again', () => {
        const first = vi.fn<OnClick>();
        const second = vi.fn<OnClick>();
        const { rerender } = renderClick(first);

        rerender({ enabled: true, onClick: second });
        fake.emit('click', CLICK);

        expect(first).not.toHaveBeenCalled();
        expect(second).toHaveBeenCalledTimes(1);
        expect(fake.on).toHaveBeenCalledTimes(1);
    });

    it('stops listening when it unmounts', () => {
        const { unmount } = renderClick(vi.fn<OnClick>());

        unmount();

        expect(fake.listenerCount('click')).toBe(0);
    });

    it('waits for the map', () => {
        const onClick = vi.fn<OnClick>();

        renderHook(() => useBuildingClick(null, true, onClick));

        expect(fake.on).not.toHaveBeenCalled();
    });
});
