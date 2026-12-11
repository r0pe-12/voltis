import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import { apiGet } from '@/lib/api';
import { useShowcase } from './use-showcase';

vi.mock('@/lib/api', () => ({ apiGet: vi.fn() }));

beforeEach(() => {
    vi.mocked(apiGet).mockReset();
});

describe('useShowcase', () => {
    it('loads the showcase once', async () => {
        vi.mocked(apiGet).mockResolvedValue(fixture);

        const { result, rerender } = renderHook(() => useShowcase());

        expect(result.current).toEqual({ status: 'loading' });

        await waitFor(() => {
            expect(result.current.status).toBe('ready');
        });

        expect(result.current).toEqual({ status: 'ready', data: fixture });

        rerender();

        expect(apiGet).toHaveBeenCalledTimes(1);
        expect(apiGet).toHaveBeenCalledWith('/api/public/showcase');
    });

    it('reports a failure without data and loads again on retry', async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new Error('Not Implemented'));
        vi.mocked(apiGet).mockResolvedValueOnce(fixture);

        const { result } = renderHook(() => useShowcase());

        await waitFor(() => {
            expect(result.current.status).toBe('error');
        });

        expect(result.current).not.toHaveProperty('data');

        const failed = result.current;

        if (failed.status !== 'error') {
            throw new Error('Expected the error state.');
        }

        act(() => {
            failed.retry();
        });

        expect(result.current).toEqual({ status: 'loading' });

        await waitFor(() => {
            expect(result.current.status).toBe('ready');
        });

        expect(apiGet).toHaveBeenCalledTimes(2);
    });

    it('ignores an answer that arrives after the page is gone', async () => {
        let resolve: (value: unknown) => void = () => {};

        vi.mocked(apiGet).mockReturnValue(
            new Promise((done) => {
                resolve = done;
            }),
        );

        const { result, unmount } = renderHook(() => useShowcase());

        unmount();

        await act(async () => {
            resolve(fixture);
            await Promise.resolve();
        });

        expect(result.current).toEqual({ status: 'loading' });
    });
});
