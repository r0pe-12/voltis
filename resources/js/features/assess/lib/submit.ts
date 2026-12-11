/**
 * Sends an assessment request to `POST /api/assess` and keeps the answer in
 * the store and the session, so `/procjena/{id}` shows it after a reload.
 */

import { ApiError, apiPost } from '@/lib/api';
import { assess as assessRoute } from '@/routes/api';
import { useAssessmentStore } from '@/stores/assessment';
import type { AssessRequest, AssessResponse } from '@/types/contracts';
import { rememberAssessment } from './session';

export type AssessFailureKind =
    | 'invalid'
    | 'throttled'
    | 'unavailable'
    | 'failed';

/**
 * Why an assessment did not arrive. `message` is the server's message for
 * `invalid`; `fieldErrors` holds the first message of every field of a 422.
 */
export class AssessFailure extends Error {
    constructor(
        public kind: AssessFailureKind,
        message: string,
        public fieldErrors: Record<string, string> = {},
    ) {
        super(message);
        this.name = 'AssessFailure';
    }
}

const KIND_BY_STATUS: ReadonlyMap<number, AssessFailureKind> = new Map([
    [422, 'invalid'],
    [429, 'throttled'],
    [503, 'unavailable'],
]);

function firstMessages(
    errors: Record<string, string[]>,
): Record<string, string> {
    const fieldErrors: Record<string, string> = {};

    for (const [field, messages] of Object.entries(errors)) {
        const [first] = messages;

        if (typeof first === 'string') {
            fieldErrors[field] = first;
        }
    }

    return fieldErrors;
}

/** The failure for anything an API call rejected with. */
export function toAssessFailure(error: unknown): AssessFailure {
    if (error instanceof AssessFailure) {
        return error;
    }

    if (error instanceof ApiError) {
        const kind = KIND_BY_STATUS.get(error.status) ?? 'failed';

        return new AssessFailure(
            kind,
            error.message,
            kind === 'invalid' ? firstMessages(error.errors) : {},
        );
    }

    return new AssessFailure(
        'failed',
        error instanceof Error ? error.message : 'The request failed.',
    );
}

/** Whether an API answer is an object at all, so it can be an assessment. */
export function isAssessmentResponse(value: unknown): value is AssessResponse {
    return typeof value === 'object' && value !== null;
}

/** The assessment, stored and remembered; rejects with an `AssessFailure`. */
export async function submitAssessment(
    request: AssessRequest,
): Promise<AssessResponse> {
    let result: unknown;

    try {
        result = await apiPost<unknown>(assessRoute.url(), request);
    } catch (error) {
        throw toAssessFailure(error);
    }

    if (!isAssessmentResponse(result)) {
        throw new AssessFailure('failed', 'The API returned no assessment.');
    }

    useAssessmentStore.getState().setResult(result);
    rememberAssessment(result);

    return result;
}
