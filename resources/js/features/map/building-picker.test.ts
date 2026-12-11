import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import emapaFixture from '@/fixtures/buildings-at.emapa.json';
import overtureFixture from '@/fixtures/buildings-at.overture.json';
import { apiGet, ApiError } from '@/lib/api';
import type { BuildingAtResponse } from '@/types/contracts';
import {
    createBuildingPicker,
    fetchBuildingAt,
    tileHitAt,
} from './building-picker';
import type { TileHit } from './building-picker';
import type { LngLat } from './geo';
import { asMap, FakeMap, resetFakeMaps } from './test-utils/fake-map';

// `ApiError` stays the real class, so `instanceof` works in the picker.
vi.mock('@/lib/api', async (original) => ({
    ...(await original<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
}));

const emapa = emapaFixture as BuildingAtResponse;
const overture = overtureFixture as BuildingAtResponse;

const A: LngLat = [19.27727, 42.43223];
const B: LngLat = [19.2781, 42.4329];
const TILE: TileHit = { id: 'abc', renderHeight: 12 };

type Deferred<T> = {
    promise: Promise<T>;
    resolve: (value: T) => void;
    reject: (reason: unknown) => void;
};

function deferred<T>(): Deferred<T> {
    let resolve: (value: T) => void = () => {};
    let reject: (reason: unknown) => void = () => {};

    const promise = new Promise<T>((onResolve, onReject) => {
        resolve = onResolve;
        reject = onReject;
    });

    return { promise, resolve, reject };
}

/** A picker whose answers the test gives, one per click, in click order. */
function deferredPicker() {
    const answers: Deferred<BuildingAtResponse>[] = [];
    const fetchBuilding = vi.fn(
        (_lat: number, _lng: number, _buildingId: string | null) => {
            const answer = deferred<BuildingAtResponse>();

            answers.push(answer);

            return answer.promise;
        },
    );

    return {
        picker: createBuildingPicker(fetchBuilding),
        answers,
        fetchBuilding,
    };
}

beforeEach(() => {
    vi.mocked(apiGet).mockReset();
});

describe('createBuildingPicker', () => {
    it('returns the building it found', async () => {
        const { picker, answers, fetchBuilding } = deferredPicker();
        const picked = picker.pick(A, TILE);

        answers[0].resolve(emapa);

        await expect(picked).resolves.toEqual({
            kind: 'found',
            building: emapa,
            tile: TILE,
        });
        // The API takes latitude first, and the id of the tile under the click.
        expect(fetchBuilding).toHaveBeenCalledWith(42.43223, 19.27727, 'abc');
    });

    it('asks by the clicked place alone off a building tile', async () => {
        const { picker, answers, fetchBuilding } = deferredPicker();
        const picked = picker.pick(A, null);

        answers[0].resolve(emapa);
        await picked;

        expect(fetchBuilding).toHaveBeenCalledWith(42.43223, 19.27727, null);
    });

    it('reports a missing building on 404', async () => {
        const { picker, answers } = deferredPicker();
        const picked = picker.pick([19.27727, 42.43223], null);

        answers[0].reject(new ApiError(404, 'Ovdje nema ucrtane zgrade.'));

        await expect(picked).resolves.toEqual({
            kind: 'missing',
            lngLat: [19.27727, 42.43223],
        });
    });

    it('reports throttling and server errors', async () => {
        const { picker, answers } = deferredPicker();

        const throttled = picker.pick(A, null);
        answers[0].reject(new ApiError(429, 'Too Many Requests'));
        await expect(throttled).resolves.toEqual({
            kind: 'error',
            status: 429,
            lngLat: A,
        });

        const unavailable = picker.pick(A, null);
        answers[1].reject(new ApiError(503, 'Service Unavailable'));
        await expect(unavailable).resolves.toEqual({
            kind: 'error',
            status: 503,
            lngLat: A,
        });

        const offline = picker.pick(A, null);
        answers[2].reject(new TypeError('Failed to fetch'));
        await expect(offline).resolves.toEqual({
            kind: 'error',
            status: null,
            lngLat: A,
        });
    });

    it('ignores a response that arrives after a newer click', async () => {
        const { picker, answers } = deferredPicker();
        const p1 = picker.pick(A, null);
        const p2 = picker.pick(B, TILE);

        answers[1].resolve(overture);
        answers[0].resolve(emapa);

        await expect(p2).resolves.toEqual({
            kind: 'found',
            building: overture,
            tile: TILE,
        });
        await expect(p1).resolves.toBeNull();
    });

    it('ignores a 404 that arrives after a newer click', async () => {
        const { picker, answers } = deferredPicker();
        const p1 = picker.pick(A, null);
        const p2 = picker.pick(B, TILE);

        answers[1].resolve(overture);
        answers[0].reject(new ApiError(404, 'Ovdje nema ucrtane zgrade.'));

        await expect(p2).resolves.toMatchObject({
            kind: 'found',
            building: overture,
        });
        // No "missing" card over the building the newer click found.
        await expect(p1).resolves.toBeNull();
    });

    it('ignores an error that arrives after a newer click', async () => {
        const { picker, answers } = deferredPicker();
        const p1 = picker.pick(A, null);
        const p2 = picker.pick(B, null);

        answers[0].reject(new ApiError(503, 'Service Unavailable'));
        answers[1].resolve(emapa);

        await expect(p1).resolves.toBeNull();
        await expect(p2).resolves.toMatchObject({ kind: 'found' });
    });

    it('keeps the newest click even when the older one answers first', async () => {
        const { picker, answers } = deferredPicker();
        const p1 = picker.pick(A, null);
        const p2 = picker.pick(B, null);

        answers[0].resolve(emapa);
        await expect(p1).resolves.toBeNull();

        answers[1].reject(new ApiError(404, 'Ovdje nema ucrtane zgrade.'));
        await expect(p2).resolves.toEqual({ kind: 'missing', lngLat: B });
    });

    it('drops a pending answer once it is cancelled', async () => {
        const { picker, answers } = deferredPicker();
        const picked = picker.pick(A, TILE);

        picker.cancel();
        answers[0].resolve(emapa);

        await expect(picked).resolves.toBeNull();
    });

    it('answers a click made after a cancel', async () => {
        const { picker, answers } = deferredPicker();

        picker.cancel();

        const picked = picker.pick(A, TILE);
        answers[0].resolve(emapa);

        await expect(picked).resolves.toMatchObject({ kind: 'found' });
    });
});

describe('fetchBuildingAt', () => {
    it('rounds coordinates to six decimals', async () => {
        vi.mocked(apiGet).mockResolvedValue(emapa);

        await expect(fetchBuildingAt(42.432234567, 19.277271234)).resolves.toBe(
            emapa,
        );

        expect(apiGet).toHaveBeenCalledTimes(1);
        expect(apiGet).toHaveBeenCalledWith('/api/buildings/at', {
            lat: 42.432235,
            lng: 19.277271,
        });
    });

    it('sends the id of the building tile under the click', async () => {
        vi.mocked(apiGet).mockResolvedValue(overture);

        await fetchBuildingAt(42.4323, 19.2772, 'ovt-1');

        expect(apiGet).toHaveBeenCalledWith('/api/buildings/at', {
            lat: 42.4323,
            lng: 19.2772,
            building_id: 'ovt-1',
        });
    });
});

describe('tileHitAt', () => {
    let fake: FakeMap;

    beforeEach(() => {
        resetFakeMaps();
        fake = new FakeMap();
    });

    it('reads the id and height of the building tile under a point', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1', render_height: 9 } },
            { properties: { id: 'ovt-2', render_height: 30 } },
        ]);

        expect(tileHitAt(asMap(fake), [200, 150])).toEqual({
            id: 'ovt-1',
            renderHeight: 9,
        });
        expect(fake.queryRenderedFeatures).toHaveBeenCalledWith([200, 150], {
            layers: ['buildings-3d'],
        });
    });

    it('has no height for a tile whose height is unknown', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { id: 'ovt-1' } },
        ]);

        expect(tileHitAt(asMap(fake), [1, 1])).toEqual({
            id: 'ovt-1',
            renderHeight: null,
        });
    });

    it('is null over the basemap fallback, whose buildings carry no id', () => {
        fake.queryRenderedFeatures.mockReturnValue([
            { properties: { render_height: 6 } },
        ]);

        expect(tileHitAt(asMap(fake), [1, 1])).toBeNull();
    });

    it('is null where no building is drawn', () => {
        expect(tileHitAt(asMap(fake), [1, 1])).toBeNull();
    });
});
