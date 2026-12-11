import { useEffect, useState } from 'react';
import { apiGet } from '@/lib/api';
import { showcase } from '@/routes/api/public';
import type { ShowcaseResponse } from '@/types/contracts';

export type ShowcaseState =
    | { status: 'loading' }
    | { status: 'ready'; data: ShowcaseResponse }
    | { status: 'error'; retry: () => void };

/** The answer to one attempt; `data` is null when the attempt failed. */
type Attempt = { attempt: number; data: ShowcaseResponse | null };

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

/**
 * True for an answer with every top-level part of the contract. The shape
 * inside is the contract test's job; this only keeps an error page or an
 * empty body from reaching the chapters as data.
 */
function isShowcase(value: unknown): value is ShowcaseResponse {
    return (
        isRecord(value) &&
        isRecord(value.roof) &&
        isRecord(value.refreshed) &&
        Array.isArray(value.days) &&
        Array.isArray(value.orientation) &&
        isRecord(value.yearly) &&
        isRecord(value.facts) &&
        isRecord(value.sources)
    );
}

/**
 * Every number on the landing, from `GET /api/public/showcase`: one request
 * per page load, plus one for each `retry` after a failure. There is no
 * fallback data: while it loads the chapters show a skeleton, after a failure
 * a message.
 */
export function useShowcase(): ShowcaseState {
    const [attempt, setAttempt] = useState(0);
    const [answer, setAnswer] = useState<Attempt | null>(null);

    useEffect(() => {
        let ignore = false;

        apiGet<unknown>(showcase.url()).then(
            (data) => {
                if (!ignore) {
                    setAnswer({
                        attempt,
                        data: isShowcase(data) ? data : null,
                    });
                }
            },
            () => {
                if (!ignore) {
                    setAnswer({ attempt, data: null });
                }
            },
        );

        return () => {
            ignore = true;
        };
    }, [attempt]);

    if (answer === null || answer.attempt !== attempt) {
        return { status: 'loading' };
    }

    if (answer.data === null) {
        return {
            status: 'error',
            retry: () => setAttempt((current) => current + 1),
        };
    }

    return { status: 'ready', data: answer.data };
}
