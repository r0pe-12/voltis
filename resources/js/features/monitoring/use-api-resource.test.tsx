import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import { apiError, inertiaModuleMock } from './test-utils';
import { useApiResource } from './use-api-resource';

vi.mock(
    '@inertiajs/react',
    async () => (await import('./test-utils')).inertiaModuleMock,
);

afterEach(() => {
    vi.useRealTimers();
    Reflect.deleteProperty(document, 'visibilityState');
});

it('loads and reloads', async () => {
    const load = vi.fn().mockResolvedValueOnce(1).mockResolvedValueOnce(2);
    const { result } = renderHook(() => useApiResource(load, []));
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.data).toBe(2));
});

it('keeps old data when a reload fails', async () => {
    const load = vi
        .fn()
        .mockResolvedValueOnce(1)
        .mockRejectedValueOnce(new Error('x'));
    const { result } = renderHook(() => useApiResource(load, []));
    await waitFor(() => expect(result.current.data).toBe(1));
    act(() => result.current.reload());
    await waitFor(() => expect(result.current.error).not.toBeNull());
    expect(result.current.data).toBe(1);
});

it('sends an expired session to login', async () => {
    const load = vi.fn().mockRejectedValue(apiError(401, 'Unauthenticated'));
    renderHook(() => useApiResource(load, []));
    await waitFor(() =>
        expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/prijava'),
    );
});

it('refreshes only while visible', () => {
    vi.useFakeTimers();
    const load = vi.fn().mockResolvedValue(1);
    renderHook(() => useApiResource(load, [], { refreshMs: 600000 }));
    expect(load).toHaveBeenCalledTimes(1);
    act(() => {
        vi.advanceTimersByTime(600000);
    });
    expect(load).toHaveBeenCalledTimes(2);
    Object.defineProperty(document, 'visibilityState', {
        configurable: true,
        get: () => 'hidden',
    });
    act(() => {
        vi.advanceTimersByTime(600000);
    });
    expect(load).toHaveBeenCalledTimes(2);
});
