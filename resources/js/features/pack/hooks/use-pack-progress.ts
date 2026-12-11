import { useCallback, useEffect, useRef, useState } from 'react';
import { ApiError, apiGet, apiPatch, apiPost } from '@/lib/api';
import {
    index as packsIndex,
    store as packsStore,
    update as packsUpdate,
} from '@/routes/api/packs';
import type {
    PackRecord,
    PacksResponse,
    PackStepKey,
    PackStoreRequest,
    PackUpdateRequest,
} from '@/types/contracts';
import { copy } from '../copy';
import { loadGuestProgress, saveGuestProgress } from '../lib/progress-storage';
import type { PackProgress } from '../lib/steps';
import { emptyProgress } from '../lib/steps';

export type ProgressMode = 'loading' | 'guest' | 'account';

function progressOf(record: PackRecord): PackProgress {
    return { step_status: record.step_status, dates: record.dates };
}

/**
 * Progress through the CEDIS steps: on the account when signed in (the record
 * is made on the first change), on this device for a guest. Only step keys,
 * statuses and dates are ever sent.
 */
export function usePackProgress(assessmentId: string): {
    mode: ProgressMode;
    progress: PackProgress;
    error: string | null;
    setStep: (
        key: PackStepKey,
        done: boolean,
        date: string | null,
    ) => Promise<void>;
} {
    const [mode, setMode] = useState<ProgressMode>('loading');
    const [progress, setProgress] = useState<PackProgress>(emptyProgress);
    const [error, setError] = useState<string | null>(null);
    const recordId = useRef<number | null>(null);
    const latest = useRef<PackProgress>(progress);

    useEffect(() => {
        latest.current = progress;
    }, [progress]);

    useEffect(() => {
        let active = true;

        apiGet<PacksResponse>(packsIndex.url())
            .then((response) => {
                if (!active) {
                    return;
                }

                const record =
                    response.packs.find(
                        (pack) => pack.assessment_id === assessmentId,
                    ) ?? null;
                recordId.current = record?.id ?? null;
                setProgress(
                    record === null ? emptyProgress() : progressOf(record),
                );
                setMode('account');
            })
            .catch((reason: unknown) => {
                if (!active) {
                    return;
                }

                if (!(reason instanceof ApiError) || reason.status !== 401) {
                    setError(copy.steps.saveError);
                }

                setProgress(loadGuestProgress(assessmentId));
                setMode('guest');
            });

        return () => {
            active = false;
        };
    }, [assessmentId]);

    const setStep = useCallback(
        async (
            key: PackStepKey,
            done: boolean,
            date: string | null,
        ): Promise<void> => {
            const previous = latest.current;
            const next: PackProgress = {
                step_status: {
                    ...previous.step_status,
                    [key]: done ? 'done' : 'todo',
                },
                dates: { ...previous.dates, [key]: done ? date : null },
            };
            latest.current = next;
            setProgress(next);
            setError(null);

            if (mode !== 'account') {
                if (!saveGuestProgress(assessmentId, next)) {
                    latest.current = previous;
                    setProgress(previous);
                    setError(copy.steps.saveError);
                }

                return;
            }

            try {
                if (recordId.current === null) {
                    const body: PackStoreRequest = {
                        assessment_id: assessmentId,
                    };
                    const created = await apiPost<PackRecord>(
                        packsStore.url(),
                        body,
                    );
                    recordId.current = created.id;
                }

                const body: PackUpdateRequest = {
                    step_status: { [key]: done ? 'done' : 'todo' },
                    dates: { [key]: done ? date : null },
                };
                const updated = await apiPatch<PackRecord>(
                    packsUpdate.url(recordId.current),
                    body,
                );
                setProgress(progressOf(updated));
            } catch {
                latest.current = previous;
                setProgress(previous);
                setError(copy.steps.saveError);
            }
        },
        [assessmentId, mode],
    );

    return { mode, progress, error, setStep };
}
