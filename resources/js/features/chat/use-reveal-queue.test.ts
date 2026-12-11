import { act, renderHook } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import type { ChatEntry } from './types';
import { useRevealQueue } from './use-reveal-queue';

const bot = (id: string): ChatEntry => ({
    id,
    role: 'bot',
    text: id,
    widget: null,
    replies: [],
    chosen: null,
});

const user = (id: string): ChatEntry => ({ ...bot(id), role: 'user' });

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('useRevealQueue', () => {
    it('shows the history at once and types new bot messages', () => {
        const { result, rerender } = renderHook(
            ({ e }) => useRevealQueue(e, false),
            { initialProps: { e: [bot('m1'), user('m2')] } },
        );

        expect(result.current).toEqual({ visible: 2, typing: false });
        rerender({ e: [bot('m1'), user('m2'), bot('m3'), bot('m4')] });
        expect(result.current).toEqual({ visible: 2, typing: true });
        act(() => {
            vi.advanceTimersByTime(500);
        });
        expect(result.current.visible).toBe(3);
        act(() => {
            vi.advanceTimersByTime(500);
        });
        expect(result.current).toEqual({ visible: 4, typing: false });
    });

    it('shows user messages at once and everything with reduced motion', () => {
        const { result, rerender } = renderHook(
            ({ e, r }) => useRevealQueue(e, r),
            { initialProps: { e: [bot('m1')], r: false } },
        );

        rerender({ e: [bot('m1'), user('m2')], r: false });
        expect(result.current).toEqual({ visible: 2, typing: false });
        rerender({ e: [bot('m1'), user('m2'), bot('m3')], r: true });
        expect(result.current).toEqual({ visible: 3, typing: false });
    });
});
