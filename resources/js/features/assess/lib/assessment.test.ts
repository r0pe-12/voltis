import { act, renderHook, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { ApiError, apiGet } from '@/lib/api';
import { show as showAssessmentRoute } from '@/routes/api/assessments';
import { useAssessmentStore } from '@/stores/assessment';
import type { AssessResponse } from '@/types/contracts';
import { showcaseAssessment } from '../test-support/showcase';
import { loadAssessment, useAssessment } from './assessment';
import { recallAssessment, rememberAssessment } from './session';
import { AssessFailure } from './submit';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
}));

const UNKNOWN_ID = '8f0c7c1e-0000-4000-8000-000000000000';

const FAILING_ID = '8f0c7c1e-0000-4000-8000-000000000001';

const OTHER_ID = '8f0c7c1e-0000-4000-8000-000000000002';

/** A promise the test settles itself. */
function deferred<T>(): {
    promise: Promise<T>;
    resolve: (value: T) => void;
} {
    let resolve: (value: T) => void = () => {};
    const promise = new Promise<T>((settle) => {
        resolve = settle;
    });

    return { promise, resolve };
}

beforeEach(() => {
    vi.mocked(apiGet).mockReset();
    useAssessmentStore.getState().reset();
    sessionStorage.clear();
});

describe('loadAssessment', () => {
    it('loads from memory, then session, then the API', async () => {
        const a = showcaseAssessment();

        useAssessmentStore.getState().setResult(a);
        expect(await loadAssessment(a.id)).toBe(a);

        useAssessmentStore.getState().reset();
        rememberAssessment(a);
        expect((await loadAssessment(a.id))?.id).toBe(a.id);

        sessionStorage.clear();
        vi.mocked(apiGet).mockResolvedValue(a);
        expect((await loadAssessment(a.id))?.id).toBe(a.id);
        expect(apiGet).toHaveBeenCalledWith(showAssessmentRoute.url(a.id));
        expect(showAssessmentRoute.url(a.id)).toBe(`/api/assessments/${a.id}`);
        expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('puts an assessment of the API in the store and the session', async () => {
        const a = showcaseAssessment();

        vi.mocked(apiGet).mockResolvedValue(a);

        await expect(loadAssessment(a.id)).resolves.toBe(a);
        expect(useAssessmentStore.getState().result).toBe(a);
        expect(recallAssessment(a.id)).toEqual(a);
    });

    it('ignores a result in memory or the session that has another id', async () => {
        const other = showcaseAssessment({ id: OTHER_ID });
        const wanted = showcaseAssessment();

        useAssessmentStore.getState().setResult(other);
        rememberAssessment(other);
        vi.mocked(apiGet).mockResolvedValue(wanted);

        await expect(loadAssessment(wanted.id)).resolves.toBe(wanted);
        expect(apiGet).toHaveBeenCalledWith(showAssessmentRoute.url(wanted.id));
    });

    it('returns null for an assessment the API does not know', async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(404, 'Not Found'));

        await expect(loadAssessment(UNKNOWN_ID)).resolves.toBeNull();
        expect(useAssessmentStore.getState().result).toBeNull();
        expect(recallAssessment(UNKNOWN_ID)).toBeNull();
    });

    it.each([
        ['an HTTP error', new ApiError(500, 'x')],
        ['a throttled API', new ApiError(429, 'Too Many Attempts.')],
        ['a network error', new TypeError('Failed to fetch')],
        ['a rejection that is no error', 'offline'],
    ])('fails for %s', async (_name, error) => {
        vi.mocked(apiGet).mockRejectedValueOnce(error);

        const failure = await loadAssessment(FAILING_ID).catch(
            (reason: unknown) => reason,
        );

        expect(failure).toBeInstanceOf(AssessFailure);
        expect(failure).toMatchObject({ kind: 'failed' });
        expect(useAssessmentStore.getState().result).toBeNull();
    });

    it('fails for an answer that is no assessment', async () => {
        vi.mocked(apiGet).mockResolvedValueOnce(undefined);

        await expect(loadAssessment(FAILING_ID)).rejects.toMatchObject({
            kind: 'failed',
        });
        expect(useAssessmentStore.getState().result).toBeNull();
    });
});

describe('useAssessment', () => {
    it('returns not_found for an unknown id and error for a failing API', async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(404, 'Not Found'));

        const { result } = renderHook(() => useAssessment(UNKNOWN_ID));

        await waitFor(() => expect(result.current.status).toBe('not_found'));
        expect(result.current.assessment).toBeNull();

        vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(500, 'x'));

        const failing = renderHook(() => useAssessment(FAILING_ID));

        await waitFor(() =>
            expect(failing.result.current.status).toBe('error'),
        );
        expect(failing.result.current.assessment).toBeNull();
    });

    it('is loading, then ready with the assessment in memory', async () => {
        const a = showcaseAssessment();

        useAssessmentStore.getState().setResult(a);

        const { result } = renderHook(() => useAssessment(a.id));

        expect(result.current.status).toBe('loading');
        expect(result.current.assessment).toBeNull();

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current.assessment).toBe(a);
        expect(apiGet).not.toHaveBeenCalled();
    });

    it('reaches ready when a retry after an error succeeds', async () => {
        const a = showcaseAssessment();

        vi.mocked(apiGet).mockRejectedValueOnce(new ApiError(500, 'x'));

        const { result } = renderHook(() => useAssessment(a.id));

        await waitFor(() => expect(result.current.status).toBe('error'));

        vi.mocked(apiGet).mockResolvedValueOnce(a);
        act(() => result.current.retry());

        expect(result.current.status).toBe('loading');
        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current.assessment).toBe(a);
        expect(apiGet).toHaveBeenCalledTimes(2);
    });

    it('loads the new id and ignores the late answer for the old one', async () => {
        const old = showcaseAssessment({ id: OTHER_ID });
        const current = showcaseAssessment();
        const late = deferred<AssessResponse>();

        vi.mocked(apiGet)
            .mockReturnValueOnce(late.promise)
            .mockResolvedValueOnce(current);

        const { result, rerender } = renderHook(
            ({ id }: { id: string }) => useAssessment(id),
            { initialProps: { id: old.id } },
        );

        rerender({ id: current.id });

        await waitFor(() => expect(result.current.status).toBe('ready'));
        expect(result.current.assessment).toBe(current);

        await act(async () => {
            late.resolve(old);
            await late.promise;
        });

        expect(result.current.assessment).toBe(current);
    });

    it('shows loading again while a new id loads', async () => {
        const first = showcaseAssessment({ id: OTHER_ID });
        const second = showcaseAssessment();
        const pending = deferred<AssessResponse>();

        useAssessmentStore.getState().setResult(first);
        vi.mocked(apiGet).mockReturnValueOnce(pending.promise);

        const { result, rerender } = renderHook(
            ({ id }: { id: string }) => useAssessment(id),
            { initialProps: { id: first.id } },
        );

        await waitFor(() => expect(result.current.status).toBe('ready'));

        rerender({ id: second.id });
        expect(result.current).toMatchObject({
            status: 'loading',
            assessment: null,
        });

        await act(async () => {
            pending.resolve(second);
            await pending.promise;
        });

        expect(result.current.status).toBe('ready');
        expect(result.current.assessment).toBe(second);
    });
});
