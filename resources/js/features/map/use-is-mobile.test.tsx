import { act, renderHook } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { useIsMobile } from './use-is-mobile';

/** A `matchMedia` whose answer the test can change, as a resize would. */
function controlMatchMedia(initial: boolean) {
    const listeners = new Set<() => void>();
    const queries: string[] = [];
    let matches = initial;

    vi.spyOn(window, 'matchMedia').mockImplementation((query) => {
        queries.push(query);

        return {
            get matches() {
                return matches;
            },
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: (_type: string, listener: unknown) => {
                listeners.add(listener as () => void);
            },
            removeEventListener: (_type: string, listener: unknown) => {
                listeners.delete(listener as () => void);
            },
            dispatchEvent: () => false,
        };
    });

    return {
        queries,
        listeners,
        set(next: boolean) {
            matches = next;

            for (const listener of listeners) {
                listener();
            }
        },
    };
}

afterEach(() => {
    vi.restoreAllMocks();
});

describe('useIsMobile', () => {
    it('is false on a desktop viewport', () => {
        const { result } = renderHook(() => useIsMobile());

        expect(result.current).toBe(false);
    });

    it('asks for the width below the md breakpoint', () => {
        const media = controlMatchMedia(true);
        const { result } = renderHook(() => useIsMobile());

        expect(result.current).toBe(true);
        expect(new Set(media.queries)).toEqual(new Set(['(max-width: 767px)']));
    });

    it('follows the viewport as it is resized', () => {
        const media = controlMatchMedia(false);
        const { result } = renderHook(() => useIsMobile());

        act(() => media.set(true));

        expect(result.current).toBe(true);

        act(() => media.set(false));

        expect(result.current).toBe(false);
    });

    it('stops listening when it unmounts', () => {
        const media = controlMatchMedia(false);
        const { unmount } = renderHook(() => useIsMobile());

        expect(media.listeners.size).toBe(1);

        unmount();

        expect(media.listeners.size).toBe(0);
    });
});
