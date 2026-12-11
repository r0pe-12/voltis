import { act, renderHook } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { useHighlightChip } from './use-highlight-chip';

beforeEach(() => {
    vi.useFakeTimers();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('useHighlightChip', () => {
    it('shows the chip for 4 s after the chat highlights a building', () => {
        const { result, rerender } = renderHook(
            ({ id }: { id: string | null }) => useHighlightChip(id),
            { initialProps: { id: null as string | null } },
        );

        expect(result.current).toBe(false);

        rerender({ id: '173393' });
        expect(result.current).toBe(true);

        act(() => {
            vi.advanceTimersByTime(3999);
        });
        expect(result.current).toBe(true);

        act(() => {
            vi.advanceTimersByTime(1);
        });
        expect(result.current).toBe(false);

        rerender({ id: '173394' });
        expect(result.current).toBe(true);
    });
});
