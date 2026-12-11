import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';
import { createChatEngine } from './engine';
import { reduce } from './machine';
import { ensureMapSync } from './map-sync';
import { fakeDeps, resetChatWorld } from './test-support/engine';
import {
    DRAWN,
    EMAPA_BUILDING,
    OVERTURE_BUILDING,
    found,
    toPhase,
} from './test-support/fixtures';
import { readSnapshot, writeSnapshot } from './transcript';

vi.mock('@inertiajs/react', () => ({ router: { visit: vi.fn() } }));

let fake = fakeDeps();

beforeEach(() => {
    resetChatWorld();
    fake = fakeDeps();
});

describe('map sync', () => {
    it('turns a click on the map into the next question', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(
            reduce(found().snapshot, { type: 'reply', value: 'roof_other' })
                .snapshot,
        );
        ensureMapSync(engine);
        useMapStore.setState({ selection: DRAWN });
        expect(useChatStore.getState().step).toBe('roof_type');
    });

    it('does not echo its own selection', () => {
        const engine = createChatEngine(fake);

        ensureMapSync(engine);
        writeSnapshot(found().snapshot);

        const before = useChatStore.getState().messages.length;

        useMapStore.getState().select(EMAPA_BUILDING);
        expect(useChatStore.getState().messages).toHaveLength(before);
    });

    it('follows the map only while the panel is open', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(toPhase('pack'));
        ensureMapSync(engine);
        // The panel is closed (the first `open: false`).
        useMapStore.getState().select(OVERTURE_BUILDING);
        expect(useChatStore.getState().step).toBe('pack');
        useChatStore.getState().setOpen(true);
        useMapStore.getState().select(OVERTURE_BUILDING);
        expect(useChatStore.getState().step).toBe('roof_type');
    });

    it('reports a turned arrow for the chat roof', () => {
        const engine = createChatEngine(fake);

        writeSnapshot(found().snapshot);
        useMapStore.getState().select(EMAPA_BUILDING);
        ensureMapSync(engine);
        useMapStore.getState().setAspect(90);
        expect(
            readSnapshot(useChatStore.getState(), 'sidebar').context.aspectDeg,
        ).toBe(90);
        // „Vrati izračunatu stranu" (N23).
        useMapStore.getState().setAspect(null);
        expect(
            readSnapshot(useChatStore.getState(), 'sidebar').context.aspectDeg,
        ).toBeNull();
    });

    it('ignores a cleared selection', () => {
        const engine = createChatEngine(fake);

        ensureMapSync(engine);
        writeSnapshot(found().snapshot);
        useMapStore.getState().clear();
        expect(useChatStore.getState().step).toBe('roof_confirm');
    });
});
