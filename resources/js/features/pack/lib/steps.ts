import { addDays, format, parseISO } from 'date-fns';
import type { PackRecord, PackStepKey } from '@/types/contracts';
import { copy } from '../copy';
import { formatDotDate } from './format';

export const PACK_STEPS: readonly PackStepKey[] = [
    'submit_request',
    'technical_conditions',
    'building_notice',
    'installation',
    'completion_notice',
    'cedis_inspection',
    'supply_contract',
];

/** Steps whose date is the day of submission, not the day of completion. */
const SUBMISSION_STEPS: readonly PackStepKey[] = [
    'submit_request',
    'building_notice',
    'completion_notice',
];

export type PackProgress = Pick<PackRecord, 'step_status' | 'dates'>;

export function emptyProgress(): PackProgress {
    const progress = { step_status: {}, dates: {} } as PackProgress;

    for (const key of PACK_STEPS) {
        progress.step_status[key] = 'todo';
        progress.dates[key] = null;
    }

    return progress;
}

/** The first step still to do. */
export function nextStep(progress: PackProgress): PackStepKey | null {
    return (
        PACK_STEPS.find((key) => progress.step_status[key] === 'todo') ?? null
    );
}

/**
 * Deadline of CEDIS for the technical conditions: submission day + the
 * decision days of the law, `YYYY-MM-DD`.
 */
export function stepDeadline(
    progress: PackProgress,
    decisionDays: number | null,
): string | null {
    const submitted = progress.dates.submit_request;

    if (submitted === null || decisionDays === null) {
        return null;
    }

    return format(addDays(parseISO(submitted), decisionDays), 'yyyy-MM-dd');
}

/** The tag next to a step: done with its date, the next step, or nothing. */
export function stepStatusLabel(
    key: PackStepKey,
    progress: PackProgress,
    decisionDays: number | null,
): string | null {
    if (progress.step_status[key] === 'done') {
        const date = progress.dates[key];
        const submission = SUBMISSION_STEPS.includes(key);

        if (date === null) {
            return submission
                ? copy.steps.submittedNoDate
                : copy.steps.doneNoDate;
        }

        return submission
            ? copy.steps.submitted(formatDotDate(date))
            : copy.steps.done(formatDotDate(date));
    }

    if (nextStep(progress) !== key) {
        return null;
    }

    const deadline =
        key === 'technical_conditions'
            ? stepDeadline(progress, decisionDays)
            : null;

    return deadline === null
        ? copy.steps.next
        : copy.steps.deadline(formatDotDate(deadline));
}
