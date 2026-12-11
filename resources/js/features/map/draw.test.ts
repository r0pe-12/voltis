import { describe, expect, it } from 'vite-plus/test';
import {
    canClose,
    drawnPolygon,
    drawReducer,
    EMPTY_DRAW,
    verticesLabel,
} from './draw';
import type { DrawState } from './draw';
import type { LngLat } from './geo';

const A: LngLat = [19.2772, 42.4323],
    B: LngLat = [19.2774, 42.4322],
    C: LngLat = [19.2773, 42.4321],
    D: LngLat = [19.2771, 42.4322];
const add = (s: DrawState, at: LngLat) => drawReducer(s, { type: 'add', at });

describe('drawReducer', () => {
    it('closes a triangle', () => {
        const s = drawReducer(add(add(add(EMPTY_DRAW, A), B), C), {
            type: 'close',
        });
        expect(s.closed).toBe(true);
        expect(drawnPolygon(s)).toEqual({
            type: 'Polygon',
            coordinates: [[A, B, C, A]],
        });
    });

    it('will not close two points', () => {
        const s = add(add(EMPTY_DRAW, A), B);
        expect(canClose(s)).toBe(false);
        expect(drawReducer(s, { type: 'close' })).toEqual(s);
    });

    it('refuses a butterfly', () => {
        const s = drawReducer(
            add(add(add(add(EMPTY_DRAW, [0, 0]), [1, 1]), [1, 0]), [0, 1]),
            { type: 'close' },
        );
        expect(s).toMatchObject({ closed: false, error: 'self_intersection' });
        expect(drawnPolygon(s)).toBeNull();
        expect(drawReducer(s, { type: 'undo' })).toMatchObject({
            vertices: [
                [0, 0],
                [1, 1],
                [1, 0],
            ],
            error: null,
        });
    });

    it('ignores clicks after closing', () => {
        const closed = drawReducer(add(add(add(EMPTY_DRAW, A), B), C), {
            type: 'close',
        });
        expect(add(closed, D)).toEqual(closed);
    });
});

describe('verticesLabel', () => {
    it.each([
        [0, 'Postavljeno 0 tjemena'],
        [1, 'Postavljeno 1 tjeme'],
        [2, 'Postavljena 2 tjemena'],
        [4, 'Postavljena 4 tjemena'],
        [5, 'Postavljeno 5 tjemena'],
        [11, 'Postavljeno 11 tjemena'],
        [12, 'Postavljeno 12 tjemena'],
        [21, 'Postavljeno 21 tjeme'],
        [22, 'Postavljena 22 tjemena'],
    ])('labels %d vertices', (n, text) => expect(verticesLabel(n)).toBe(text));
});
