import type { PackProgress } from './steps';
import { emptyProgress, PACK_STEPS } from './steps';

function progressKey(assessmentId: string): string {
    return `voltis-pack-progress:${assessmentId}`;
}

/** Progress of a guest, kept only on this device. */
export function saveGuestProgress(
    assessmentId: string,
    progress: PackProgress,
): boolean {
    try {
        localStorage.setItem(
            progressKey(assessmentId),
            JSON.stringify(normalize(progress)),
        );

        return true;
    } catch {
        return false;
    }
}

export function loadGuestProgress(assessmentId: string): PackProgress {
    try {
        const raw = localStorage.getItem(progressKey(assessmentId));

        return raw === null ? emptyProgress() : normalize(JSON.parse(raw));
    } catch {
        return emptyProgress();
    }
}

/** All seven steps; unknown keys dropped, missing or wrong values `todo`/`null`. */
function normalize(stored: unknown): PackProgress {
    const progress = emptyProgress();
    const record =
        typeof stored === 'object' && stored !== null
            ? (stored as Record<string, unknown>)
            : {};
    const status = (record.step_status ?? {}) as Record<string, unknown>;
    const dates = (record.dates ?? {}) as Record<string, unknown>;

    for (const key of PACK_STEPS) {
        progress.step_status[key] = status[key] === 'done' ? 'done' : 'todo';
        const date = dates[key];
        progress.dates[key] =
            typeof date === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(date)
                ? date
                : null;
    }

    return progress;
}
