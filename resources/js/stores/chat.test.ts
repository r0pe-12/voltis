import { beforeEach, describe, expect, it } from 'vite-plus/test';
import type { ChatMessage } from './chat';
import { useChatStore } from './chat';

const greeting: ChatMessage = {
    id: 'm1',
    role: 'bot',
    text: 'Zdravo! Za dva minuta procjenjujemo koliko struje može dati tvoj krov.',
    widget: null,
    replies: [{ value: 'show_map', label: 'Pokaži mi na mapi' }],
    chosen: null,
};

function stored(): {
    state: Record<string, unknown>;
} {
    return JSON.parse(sessionStorage.getItem('voltis-chat') ?? '{}');
}

beforeEach(() => {
    useChatStore.getState().reset();
    sessionStorage.clear();
});

describe('useChatStore', () => {
    it('starts at the beginning, closed', () => {
        expect(useChatStore.getState()).toMatchObject({
            messages: [],
            step: 'start',
            open: false,
            context: {},
        });
    });

    it('keeps the conversation in sessionStorage under voltis-chat', () => {
        useChatStore.getState().push(greeting);
        useChatStore.getState().setStep('address');
        useChatStore.getState().setOpen(true);

        expect(stored().state).toEqual({
            messages: [greeting],
            step: 'address',
            open: true,
            context: {},
        });
    });

    it('merges the context shallowly', () => {
        useChatStore.getState().setContext({ v: 1, meterNumber: null });
        useChatStore.getState().setContext({ meterNumber: '' });

        expect(useChatStore.getState().context).toEqual({
            v: 1,
            meterNumber: '',
        });
    });

    it('resets everything to the start', () => {
        useChatStore.getState().push(greeting);
        useChatStore.getState().setStep('roof_type');
        useChatStore.getState().setOpen(true);
        useChatStore.getState().setContext({ v: 1 });

        useChatStore.getState().reset();

        expect(useChatStore.getState()).toMatchObject({
            messages: [],
            step: 'start',
            open: false,
            context: {},
        });
        expect(stored().state).toMatchObject({ messages: [], step: 'start' });
    });
});
