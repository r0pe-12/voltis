import type * as GeoJSON from 'geojson';
import { isSimpleRing } from './geo';
import type { LngLat } from './geo';

/** A roof outline being drawn on the map, vertex by vertex. */
export type DrawState = {
    vertices: LngLat[];
    closed: boolean;
    error: 'self_intersection' | null;
};

export type DrawAction =
    | { type: 'add'; at: LngLat }
    | { type: 'close' }
    | { type: 'undo' }
    | { type: 'reset' };

export const EMPTY_DRAW: DrawState = {
    vertices: [],
    closed: false,
    error: null,
};

const MIN_VERTICES = 3;

export function canClose(state: DrawState): boolean {
    return !state.closed && state.vertices.length >= MIN_VERTICES;
}

/**
 * Closing needs three vertices and edges that do not cross; a crossing keeps
 * the shape open with an error, which the next vertex or undo clears.
 */
export function drawReducer(state: DrawState, action: DrawAction): DrawState {
    switch (action.type) {
        case 'add':
            if (state.closed) {
                return state;
            }

            return {
                vertices: [...state.vertices, action.at],
                closed: false,
                error: null,
            };
        case 'close':
            if (!canClose(state)) {
                return state;
            }

            return isSimpleRing(state.vertices)
                ? { ...state, closed: true, error: null }
                : { ...state, error: 'self_intersection' };
        case 'undo':
            if (state.vertices.length === 0) {
                return state;
            }

            return {
                vertices: state.vertices.slice(0, -1),
                closed: false,
                error: null,
            };
        case 'reset':
            return EMPTY_DRAW;
    }
}

/** The closed shape, its ring closed by repeating the first vertex. */
export function drawnPolygon(state: DrawState): GeoJSON.Polygon | null {
    if (!state.closed) {
        return null;
    }

    return {
        type: 'Polygon',
        coordinates: [[...state.vertices, state.vertices[0]]],
    };
}

/** „Postavljeno 1 tjeme", „Postavljena 2 tjemena", „Postavljeno 5 tjemena". */
export function verticesLabel(count: number): string {
    const ones = count % 10;
    const tens = count % 100;

    if (ones === 1 && tens !== 11) {
        return `Postavljeno ${count} tjeme`;
    }

    if (ones >= 2 && ones <= 4 && (tens < 12 || tens > 14)) {
        return `Postavljena ${count} tjemena`;
    }

    return `Postavljeno ${count} tjemena`;
}
