import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { AssessFailure } from '@/features/assess';
import { draftMatches } from '@/features/map/roof-candidate';
import { ApiError } from '@/lib/api';
import { map } from '@/routes';
import { result as assessResult } from '@/routes/assess';
import { useAssessmentStore } from '@/stores/assessment';
import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';
import type { AssessResponse } from '@/types/contracts';
import { createChatEngine } from './engine';
import { reduce } from './machine';
import { candidateOf, startAspect } from './roof';
import { fakeDeps, resetChatWorld } from './test-support/engine';
import {
    DRAWN,
    EMAPA_BUILDING,
    OVERTURE_BUILDING,
    PLACE,
    found,
    run,
    toPhase,
} from './test-support/fixtures';
import { SHOWCASE_REQUEST, showcaseAssessment } from './test-support/showcase';
import { readSnapshot, writeSnapshot } from './transcript';

vi.mock('@inertiajs/react', () => ({ router: { visit: vi.fn() } }));

let fake = fakeDeps();

beforeEach(() => {
    resetChatWorld();
    fake = fakeDeps();
});

const assessed = (result: AssessResponse) => {
    const s = reduce(toPhase('discount'), {
        type: 'reply',
        value: 'discount:no',
    }).snapshot;

    return reduce(s, { type: 'assessed', id: s.context.pending!.id, result });
};

describe('chat engine', () => {
    it('finds the address, flies the map and selects the building', async () => {
        const flown = vi.fn();

        useMapStore.getState().registerFlyTo(flown);
        fake.searchPlaces.mockResolvedValue([PLACE]);
        fake.fetchBuildingAt.mockResolvedValue(EMAPA_BUILDING);

        const engine = createChatEngine(fake);

        engine.open('sidebar');
        engine.dispatch({ type: 'text', text: 'Aerodromska 22 Podgorica' });
        await vi.waitFor(() =>
            expect(useChatStore.getState().step).toBe('roof_confirm'),
        );
        await vi.waitFor(() =>
            expect(useMapStore.getState().highlightedId).toBe('173393'),
        );
        expect(fake.searchPlaces).toHaveBeenCalledWith(
            'Aerodromska 22 Podgorica',
        );
        expect(flown.mock.calls[0].slice(0, 2)).toEqual([19.277539, 42.431993]);
        expect(fake.fetchBuildingAt).toHaveBeenCalledWith(42.431993, 19.277539);
        expect(useMapStore.getState().selection).toEqual({
            kind: 'building',
            building: EMAPA_BUILDING,
        });
        // M13: the side waits for the user's explicit choice.
        expect(useMapStore.getState().aspectDeg).toBeNull();
    });

    it('flies once the map registers after the landing hand-off', async () => {
        fake.searchPlaces.mockResolvedValue([PLACE]);
        fake.fetchBuildingAt.mockResolvedValue(EMAPA_BUILDING);

        const engine = createChatEngine(fake);

        engine.open('hero');
        engine.dispatch({ type: 'text', text: 'Aerodromska 22' });
        await vi.waitFor(() =>
            expect(fake.visit).toHaveBeenCalledWith(map.url()),
        );

        const flown = vi.fn();

        useMapStore.getState().registerFlyTo(flown);
        expect(flown.mock.calls[0].slice(0, 2)).toEqual([19.277539, 42.431993]);
    });

    it('reports a missing building on 404', async () => {
        fake.searchPlaces.mockResolvedValue([PLACE]);
        fake.fetchBuildingAt.mockRejectedValue(
            new ApiError(404, 'Ovdje nema ucrtane zgrade.'),
        );

        const engine = createChatEngine(fake);

        engine.open('sidebar');
        engine.dispatch({ type: 'text', text: 'Aerodromska 22' });
        await vi.waitFor(() =>
            expect(useChatStore.getState().step).toBe('roof_pick_map'),
        );
    });

    it('assesses with the side the user chose and hands the draft over', async () => {
        fake.submitAssessment.mockResolvedValue(showcaseAssessment());

        const engine = createChatEngine(fake);

        writeSnapshot(toPhase('discount'));
        // Without an event the map does not change the side of the conversation.
        useMapStore.setState({ aspectDeg: 10 });
        engine.dispatch({
            type: 'aspect_changed',
            selection: { kind: 'building', building: EMAPA_BUILDING },
            deg: 60,
        });
        engine.dispatch({ type: 'reply', value: 'discount:no' });
        await vi.waitFor(() =>
            expect(useChatStore.getState().step).toBe('pack'),
        );
        expect(fake.submitAssessment).toHaveBeenCalledWith({
            ...SHOWCASE_REQUEST,
            aspect_deg: 60,
        });
        expect(useAssessmentStore.getState().draft).toEqual(
            fake.submitAssessment.mock.calls[0][0],
        );
        engine.dispatch({ type: 'reply', value: 'open_result' });
        expect(fake.visit).toHaveBeenCalledWith(
            assessResult.url(showcaseAssessment().id),
        );
    });

    it('writes the confirmed side and the roof type into the stores', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(
            reduce(found().snapshot, { type: 'reply', value: 'roof_yes' })
                .snapshot,
        );
        engine.dispatch({ type: 'reply', value: 'type:mono' });
        expect(useAssessmentStore.getState().draft).toMatchObject({
            building_id: null,
            emapa_building_id: 173393,
            roof_type: 'mono',
            aspect_deg: null,
        });
        // The map sees the type from the chat (N5).
        expect(
            draftMatches(
                useAssessmentStore.getState().draft,
                candidateOf({ kind: 'building', building: EMAPA_BUILDING }),
            ),
        ).toBe(true);
        expect(useMapStore.getState().aspectDeg).toBeNull();
        engine.dispatch({ type: 'reply', value: 'aspect_ok' });
        expect(useMapStore.getState().aspectDeg).toBe(
            startAspect(
                candidateOf({ kind: 'building', building: EMAPA_BUILDING }),
            ),
        );
    });

    // N5; an Overture roof goes with its outline (orchestrator t1g5).
    it('moves the draft to the new roof without the old type', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(assessed(showcaseAssessment()).snapshot);
        useAssessmentStore.getState().setDraft({ ...SHOWCASE_REQUEST });
        engine.dispatch({
            type: 'map_selected',
            selection: { kind: 'building', building: OVERTURE_BUILDING },
            panelOpen: true,
        });
        expect(useAssessmentStore.getState().draft).toMatchObject({
            building_id: OVERTURE_BUILDING.building_id,
            emapa_building_id: null,
            polygon: OVERTURE_BUILDING.geometry,
        });
        expect(useAssessmentStore.getState().draft.roof_type).toBeUndefined();
    });

    it('puts the roof back on the map after a reload', () => {
        // A confirmed side in sessionStorage, an empty map.
        writeSnapshot(toPhase('building_type'));
        createChatEngine(fake).open('sidebar');
        expect(useMapStore.getState().selection).toEqual({
            kind: 'building',
            building: EMAPA_BUILDING,
        });
        expect(useMapStore.getState().aspectDeg).toBe(
            readSnapshot(useChatStore.getState(), 'sidebar').context.aspectDeg,
        );
        useMapStore.getState().clear();

        const draw = reduce(found().snapshot, {
            type: 'reply',
            value: 'roof_draw',
        }).snapshot;

        writeSnapshot(
            reduce(draw, {
                type: 'map_selected',
                selection: DRAWN,
                panelOpen: true,
            }).snapshot,
        );
        createChatEngine(fake).open('sidebar');
        expect(useMapStore.getState()).toMatchObject({
            selection: DRAWN,
            mode: 'browse',
            aspectDeg: null,
        });
    });

    it('maps assessment failures', async () => {
        fake.submitAssessment.mockRejectedValue(
            new AssessFailure('unavailable', 'x'),
        );

        const engine = createChatEngine(fake);

        writeSnapshot(toPhase('discount'));
        engine.dispatch({ type: 'reply', value: 'discount:no' });
        await vi.waitFor(() =>
            expect(useChatStore.getState().step).toBe('assess_failed'),
        );
    });

    it('resumes a request lost by a reload', async () => {
        const s = run([
            { type: 'open', surface: 'sidebar' },
            { type: 'text', text: 'Aerodromska 22' },
        ]).snapshot;

        // A pending geocode in sessionStorage and no promise.
        writeSnapshot(s);
        fake.searchPlaces.mockResolvedValue([PLACE]);
        fake.fetchBuildingAt.mockResolvedValue(EMAPA_BUILDING);
        // A new engine is a reloaded page.
        createChatEngine(fake).open('sidebar');
        await vi.waitFor(() =>
            expect(useChatStore.getState().step).toBe('roof_confirm'),
        );
        expect(fake.searchPlaces).toHaveBeenCalledTimes(1);
    });

    it('does not repeat a request that is still running', async () => {
        let resolve!: (r: AssessResponse) => void;

        fake.submitAssessment.mockReturnValue(
            new Promise((r) => {
                resolve = r;
            }),
        );

        const engine = createChatEngine(fake);

        writeSnapshot(toPhase('discount'));
        engine.dispatch({ type: 'reply', value: 'discount:no' });
        // An Inertia visit: the same engine, the panel mounted again.
        engine.open('sidebar');
        resolve(showcaseAssessment());
        await vi.waitFor(() =>
            expect(useChatStore.getState().step).toBe('pack'),
        );
        expect(fake.submitAssessment).toHaveBeenCalledTimes(1);
    });

    it('closes on a phone while waiting for the map and reopens on the pick', () => {
        fake.isPhone.mockReturnValue(true);

        const engine = createChatEngine(fake);

        writeSnapshot(found().snapshot);
        useChatStore.getState().setOpen(true);
        engine.dispatch({ type: 'reply', value: 'roof_other' });
        expect(useChatStore.getState().open).toBe(false);
        engine.dispatch({
            type: 'map_selected',
            selection: { kind: 'building', building: OVERTURE_BUILDING },
            panelOpen: false,
        });
        expect(useChatStore.getState().open).toBe(true);
    });

    it('never opens the panel on a desktop', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(
            reduce(found().snapshot, { type: 'reply', value: 'roof_other' })
                .snapshot,
        );
        // The user closed the panel.
        useChatStore.getState().setOpen(false);
        engine.dispatch({
            type: 'map_selected',
            selection: { kind: 'building', building: OVERTURE_BUILDING },
            panelOpen: false,
        });
        expect(useChatStore.getState().step).toBe('roof_type');
        expect(useChatStore.getState().open).toBe(false);
    });

    it('keeps the panel open on a desktop', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(found().snapshot);
        useChatStore.getState().setOpen(true);
        engine.dispatch({ type: 'reply', value: 'roof_draw' });
        expect(useChatStore.getState().open).toBe(true);
        expect(useMapStore.getState().mode).toBe('draw');
    });
});
