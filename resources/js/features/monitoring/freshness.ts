import { formatDayMonth } from '@/lib/format';
import { instantTime } from './format';

/**
 * A layer counts as stale when its last fetch is older than this: the job
 * runs every hour at :25, so two missed runs. A display rule, not a tariff
 * or a factor.
 */
export const STALE_AFTER_MINUTES = 120;

export type FreshnessState = 'fresh' | 'stale' | 'waiting';

export function isStale(fetchedAt: string | null, now: Date): boolean {
    if (fetchedAt === null) {
        return false;
    }

    return (
        now.getTime() - new Date(fetchedAt).getTime() >
        STALE_AFTER_MINUTES * 60_000
    );
}

/** The text of a freshness chip („prognoza · osvježeno 4.12. u 10:45"). */
export function freshnessChip(
    layer: 'prognoza' | 'satelit',
    fetchedAt: string | null,
    now: Date,
): { state: FreshnessState; text: string } {
    if (fetchedAt === null) {
        return { state: 'waiting', text: `${layer} · čeka prvo povlačenje` };
    }

    const at = `${formatDayMonth(fetchedAt)} u ${instantTime(fetchedAt)}`;

    return isStale(fetchedAt, now)
        ? { state: 'stale', text: `${layer} · posljednji podatak ${at}` }
        : { state: 'fresh', text: `${layer} · osvježeno ${at}` };
}

/** The oldest stale moment among the layers, or null when none is stale. */
export function staleSince(times: (string | null)[], now: Date): string | null {
    const stale = times
        .filter((time): time is string => time !== null && isStale(time, now))
        .sort((a, b) => new Date(a).getTime() - new Date(b).getTime());

    return stale[0] ?? null;
}
