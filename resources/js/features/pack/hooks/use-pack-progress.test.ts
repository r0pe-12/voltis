import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, expect, it, vi } from 'vite-plus/test';
import packRecordJson from '@/fixtures/pack-record.json';
import { ApiError, apiGet, apiPatch, apiPost } from '@/lib/api';
import { store as packsStore, update as packsUpdate } from '@/routes/api/packs';
import type { PackRecord } from '@/types/contracts';
import { emptyProgress } from '../lib/steps';
import { usePackProgress } from './use-pack-progress';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
    apiPatch: vi.fn(),
}));

const id = packRecordJson.assessment_id;
const record = packRecordJson as PackRecord;

function doneRecord(): PackRecord {
    const updated = structuredClone(record);
    updated.step_status.submit_request = 'done';
    updated.dates.submit_request = '2026-12-04';

    return updated;
}

afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
});

it('stores guest progress on this device', async () => {
    vi.mocked(apiGet).mockRejectedValue(new ApiError(401, 'Unauthenticated.'));
    const { result } = renderHook(() => usePackProgress(id));
    await waitFor(() => expect(result.current.mode).toBe('guest'));

    await act(() =>
        result.current.setStep('submit_request', true, '2026-12-04'),
    );

    expect(localStorage.getItem(`voltis-pack-progress:${id}`)).toContain(
        '2026-12-04',
    );
    expect(result.current.progress.step_status.submit_request).toBe('done');
    expect(apiPost).not.toHaveBeenCalled();
    expect(apiPatch).not.toHaveBeenCalled();
});

it('creates the record on the first change and patches it', async () => {
    vi.mocked(apiGet).mockResolvedValue({ packs: [] });
    vi.mocked(apiPost).mockResolvedValue(record);
    vi.mocked(apiPatch).mockResolvedValue(doneRecord());
    const { result } = renderHook(() => usePackProgress(id));
    await waitFor(() => expect(result.current.mode).toBe('account'));

    await act(() =>
        result.current.setStep('submit_request', true, '2026-12-04'),
    );

    expect(apiPost).toHaveBeenCalledWith(packsStore.url(), {
        assessment_id: id,
    });
    expect(apiPatch).toHaveBeenCalledWith(packsUpdate.url(1), {
        step_status: { submit_request: 'done' },
        dates: { submit_request: '2026-12-04' },
    });
    expect(result.current.progress.dates.submit_request).toBe('2026-12-04');
});

it('patches an existing record only', async () => {
    vi.mocked(apiGet).mockResolvedValue({ packs: [record] });
    vi.mocked(apiPatch).mockResolvedValue(doneRecord());
    const { result } = renderHook(() => usePackProgress(id));
    await waitFor(() => expect(result.current.mode).toBe('account'));

    await act(() =>
        result.current.setStep('submit_request', true, '2026-12-04'),
    );

    expect(apiPost).not.toHaveBeenCalled();
    expect(apiPatch).toHaveBeenCalledTimes(1);
});

it('rolls back on a failed save', async () => {
    vi.mocked(apiGet).mockResolvedValue({ packs: [record] });
    vi.mocked(apiPatch).mockRejectedValue(new ApiError(500, 'Server Error'));
    const { result } = renderHook(() => usePackProgress(id));
    await waitFor(() => expect(result.current.mode).toBe('account'));

    await act(() =>
        result.current.setStep('submit_request', true, '2026-12-04'),
    );

    expect(result.current.progress).toEqual(emptyProgress());
    expect(result.current.error).toBe('Napredak nije sačuvan. Pokušaj ponovo.');
});
