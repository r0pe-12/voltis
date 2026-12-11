/**
 * The progress list of a running assessment. `POST /api/assess` is one
 * request, so before the answer the steps follow the time, not answers.
 */

import { useEffect, useState } from 'react';

export type StepState = 'done' | 'active' | 'pending';

const STEP_COUNT = 4;

/** Time is allowed to reach the third step; the last waits for the answer. */
const LAST_TIMED_STEP = 2;

/** One step of progress, in milliseconds. */
const STEP_MS = 800;

/**
 * Four steps: while `active`, every 800 ms the next one becomes active, up
 * to the third; all are done once `finished`. A new run starts from the
 * first step.
 */
export function useCalculatingSteps(
    active: boolean,
    finished: boolean,
): StepState[] {
    const [reached, setReached] = useState(0);
    const [wasActive, setWasActive] = useState(active);

    if (active !== wasActive) {
        setWasActive(active);
        setReached(0);
    }

    useEffect(() => {
        if (!active || finished) {
            return;
        }

        const timer = setInterval(() => {
            setReached((step) => Math.min(step + 1, LAST_TIMED_STEP));
        }, STEP_MS);

        return () => clearInterval(timer);
    }, [active, finished]);

    return Array.from({ length: STEP_COUNT }, (_, step): StepState => {
        if (finished) {
            return 'done';
        }

        if (!active || step > reached) {
            return 'pending';
        }

        return step < reached ? 'done' : 'active';
    });
}
