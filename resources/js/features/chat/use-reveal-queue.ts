import { useEffect, useState } from 'react';
import type { ChatEntry } from './types';

/** How long the three dots show before a bot message (MOTION.md §2.10). */
const TYPING_MS = 500;

/**
 * How many messages to show. The history at mount and the user's own
 * messages show at once; each new bot message waits behind the dots.
 * With reduced motion everything shows at once.
 */
export function useRevealQueue(
    entries: ChatEntry[],
    reducedMotion: boolean,
): { visible: number; typing: boolean } {
    const [shown, setShown] = useState(entries.length);
    let visible = reducedMotion
        ? entries.length
        : Math.min(shown, entries.length);

    while (visible < entries.length && entries[visible].role === 'user') {
        visible += 1;
    }

    const typing = visible < entries.length;

    useEffect(() => {
        if (visible !== shown) {
            setShown(visible);
        }
    }, [visible, shown]);

    useEffect(() => {
        if (!typing) {
            return;
        }

        const timer = window.setTimeout(() => setShown(visible + 1), TYPING_MS);

        return () => window.clearTimeout(timer);
    }, [typing, visible]);

    return { visible, typing };
}
