import { useSyncExternalStore } from 'react';

/** Below Tailwind's `md` breakpoint, where the header and the panels change. */
const MOBILE_QUERY = '(max-width: 767px)';

function subscribe(onChange: () => void): () => void {
    const query = window.matchMedia(MOBILE_QUERY);

    query.addEventListener('change', onChange);

    return () => query.removeEventListener('change', onChange);
}

function isMobile(): boolean {
    return window.matchMedia(MOBILE_QUERY).matches;
}

/** Whether the viewport is phone-sized; follows resizing and rotation. */
export function useIsMobile(): boolean {
    return useSyncExternalStore(subscribe, isMobile, () => false);
}
