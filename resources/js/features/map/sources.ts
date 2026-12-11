import { sources as sourcesPage } from '@/routes';
import type { SourceInfo } from '@/types/contracts';

/** What the browser measured from the outline itself (area, shown roof side). */
export const VOLTIS_SOURCE: SourceInfo = {
    label: 'Voltis — proračun iz obrisa (naša metoda)',
    url: sourcesPage.url(),
    date: null,
    needs_source: false,
};

/** What the user set on the map (the roof side they turned). */
export const USER_SOURCE: SourceInfo = {
    label: 'Tvoj izbor na mapi',
    url: null,
    date: null,
    needs_source: false,
};

/**
 * One dictionary for `SourceBadge`: our own two sources first, then the
 * given ones in order, so what the API says about a key wins.
 */
export function mergeSources(
    ...dicts: Array<Record<string, SourceInfo> | undefined>
): Record<string, SourceInfo> {
    const merged: Record<string, SourceInfo> = {
        voltis: VOLTIS_SOURCE,
        user: USER_SOURCE,
    };

    for (const dict of dicts) {
        Object.assign(merged, dict);
    }

    return merged;
}
