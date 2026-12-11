/**
 * The assessment of `/procjena/{id}`: from memory, from the session or from
 * `GET /api/assessments/{id}`, so a reload or a shared link still shows it.
 */

import { useEffect, useState } from 'react';
import { ApiError, apiGet } from '@/lib/api';
import { show as showAssessmentRoute } from '@/routes/api/assessments';
import { useAssessmentStore } from '@/stores/assessment';
import type { AssessResponse } from '@/types/contracts';
import { recallAssessment, rememberAssessment } from './session';
import { AssessFailure, isAssessmentResponse, toAssessFailure } from './submit';

export type AssessmentStatus = 'loading' | 'ready' | 'not_found' | 'error';

export type AssessmentLoad = {
    status: AssessmentStatus;
    assessment: AssessResponse | null;
    retry: () => void;
};

/** What one load of one id and attempt ended with. */
type Settled = {
    id: string;
    attempt: number;
    status: Exclude<AssessmentStatus, 'loading'>;
    assessment: AssessResponse | null;
};

const NOT_FOUND = 404;

async function fetchAssessment(id: string): Promise<AssessResponse | null> {
    let result: unknown;

    try {
        result = await apiGet<unknown>(showAssessmentRoute.url(id));
    } catch (error) {
        if (error instanceof ApiError && error.status === NOT_FOUND) {
            return null;
        }

        throw new AssessFailure('failed', toAssessFailure(error).message);
    }

    if (!isAssessmentResponse(result)) {
        throw new AssessFailure('failed', 'The API returned no assessment.');
    }

    useAssessmentStore.getState().setResult(result);
    rememberAssessment(result);

    return result;
}

/**
 * The assessment with this id, looked up in the store, then the session,
 * then the API; null when the API does not know it (404). Any other failure
 * rejects with `AssessFailure('failed')`.
 */
export async function loadAssessment(
    id: string,
): Promise<AssessResponse | null> {
    const inMemory = useAssessmentStore.getState().result;

    if (inMemory !== null && inMemory.id === id) {
        return inMemory;
    }

    return recallAssessment(id) ?? fetchAssessment(id);
}

/**
 * Loads the assessment of `id` whenever `id` changes; an answer for an
 * earlier id or attempt is dropped. `retry` loads it again.
 */
export function useAssessment(id: string): AssessmentLoad {
    const [attempt, setAttempt] = useState(0);
    const [settled, setSettled] = useState<Settled | null>(null);

    useEffect(() => {
        let cancelled = false;

        loadAssessment(id).then(
            (assessment) => {
                if (!cancelled) {
                    setSettled({
                        id,
                        attempt,
                        status: assessment === null ? 'not_found' : 'ready',
                        assessment,
                    });
                }
            },
            () => {
                if (!cancelled) {
                    setSettled({
                        id,
                        attempt,
                        status: 'error',
                        assessment: null,
                    });
                }
            },
        );

        return () => {
            cancelled = true;
        };
    }, [id, attempt]);

    const retry = (): void => setAttempt((current) => current + 1);

    if (settled === null || settled.id !== id || settled.attempt !== attempt) {
        return { status: 'loading', assessment: null, retry };
    }

    return { status: settled.status, assessment: settled.assessment, retry };
}
