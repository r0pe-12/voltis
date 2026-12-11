import { useEffect, useState } from 'react';

/** How long a building keeps its „istaknuto iz razgovora" chip (MOTION §3.2). */
const CHIP_MS = 4000;

/**
 * Whether the chip over a building the chat highlighted shows: for 4 s after
 * every change of `highlightedId` to a building, never for `null`.
 */
export function useHighlightChip(highlightedId: string | null): boolean {
    const [previous, setPrevious] = useState(highlightedId);
    // The highlight the chip is shown for; `null` once its time is up.
    const [shown, setShown] = useState<string | null>(null);

    if (highlightedId !== previous) {
        setPrevious(highlightedId);
        setShown(highlightedId);
    }

    useEffect(() => {
        if (shown === null) {
            return;
        }

        const timer = window.setTimeout(() => setShown(null), CHIP_MS);

        return () => window.clearTimeout(timer);
    }, [shown]);

    return shown !== null && shown === highlightedId;
}
