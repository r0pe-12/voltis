import { act, renderHook } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import type { LngLat } from './geo';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';
import { useProjectedPoint } from './use-projected-point';

const A: LngLat = [19.27727, 42.43223];
const B: LngLat = [19.2781, 42.4329];

let fake: FakeMap;

function renderPoint(lngLat: LngLat | null, map: FakeMap | null = fake) {
    return renderHook(
        (props: { lngLat: LngLat | null; map: FakeMap | null }) =>
            useProjectedPoint(
                props.map === null ? null : asMap(props.map),
                props.lngLat,
            ),
        { initialProps: { lngLat, map } },
    );
}

beforeEach(() => {
    resetFakeMaps();
    fake = new FakeMap();
    fake.project.mockReturnValue({ x: 200, y: 150 });
});

describe('useProjectedPoint', () => {
    it('projects the place onto the screen', () => {
        const { result } = renderPoint(A);

        expect(result.current).toEqual({ x: 200, y: 150 });
        expect(fake.project).toHaveBeenCalledWith(A);
    });

    it('follows the map as it moves and resizes', () => {
        const { result } = renderPoint(A);

        fake.project.mockReturnValue({ x: 260, y: 90 });
        act(() => fake.emit('move'));

        expect(result.current).toEqual({ x: 260, y: 90 });

        fake.project.mockReturnValue({ x: 120, y: 80 });
        act(() => fake.emit('resize'));

        expect(result.current).toEqual({ x: 120, y: 80 });
    });

    it('keeps the same point while the map moves without shifting it', () => {
        const { result } = renderPoint(A);
        const first = result.current;

        act(() => fake.emit('move'));

        expect(result.current).toBe(first);
    });

    it('has no point without a place or without a map', () => {
        expect(renderPoint(null).result.current).toBeNull();
        expect(renderPoint(A, null).result.current).toBeNull();
        expect(fake.project).not.toHaveBeenCalled();
    });

    it('drops the point at once when the place goes away', () => {
        const { result, rerender } = renderPoint(A);

        rerender({ lngLat: null, map: fake });

        expect(result.current).toBeNull();
        expect(fake.listenerCount('move')).toBe(0);
        expect(fake.listenerCount('resize')).toBe(0);
    });

    it('projects the new place when it changes', () => {
        const { result, rerender } = renderPoint(A);

        fake.project.mockReturnValue({ x: 40, y: 60 });
        rerender({ lngLat: B, map: fake });

        expect(result.current).toEqual({ x: 40, y: 60 });
        expect(fake.project).toHaveBeenLastCalledWith(B);
    });

    it('does not subscribe again for an equal place in a new array', () => {
        const { rerender } = renderPoint(A);

        rerender({ lngLat: [A[0], A[1]], map: fake });

        expect(fake.on).toHaveBeenCalledTimes(2);
        expect(fake.listenerCount('move')).toBe(1);
    });

    it('has no point for a broken coordinate', () => {
        const { result } = renderPoint([Number.NaN, 42.4]);

        expect(result.current).toBeNull();
        expect(fake.project).not.toHaveBeenCalled();
    });

    it('stops listening when it unmounts', () => {
        const { unmount } = renderPoint(A);

        unmount();

        expect(fake.listenerCount('move')).toBe(0);
        expect(fake.listenerCount('resize')).toBe(0);
    });
});
