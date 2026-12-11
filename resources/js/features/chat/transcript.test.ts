import { beforeEach, describe, expect, it } from 'vite-plus/test';
import { useChatStore } from '@/stores/chat';
import { initialSnapshot } from './machine';
import { resetChatWorld } from './test-support/engine';
import { found } from './test-support/fixtures';
import { readSnapshot, writeSnapshot } from './transcript';

beforeEach(resetChatWorld);

describe('transcript', () => {
    it('round-trips entries through the store', () => {
        const { snapshot } = found();

        writeSnapshot(snapshot);

        expect(readSnapshot(useChatStore.getState(), 'sidebar')).toEqual(
            snapshot,
        );
        expect(useChatStore.getState().step).toBe('roof_confirm');
    });

    it('starts over on a broken or old session', () => {
        // The first state of Faza A: step 'start'.
        expect(readSnapshot(useChatStore.getState(), 'hero')).toEqual(
            initialSnapshot('hero'),
        );
        useChatStore.setState({ step: 'step-9', messages: [], context: {} });
        expect(readSnapshot(useChatStore.getState(), 'hero')).toEqual(
            initialSnapshot('hero'),
        );
        useChatStore.setState({
            step: 'roof_type',
            messages: [{ id: 'm1', role: 'bot' } as never],
            context: { v: 1 },
        });
        expect(readSnapshot(useChatStore.getState(), 'hero').phase).toBe(
            'address',
        );
    });
});
