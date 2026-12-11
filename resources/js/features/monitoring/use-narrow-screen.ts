import { useEffect, useState } from 'react';

const NARROW_QUERY = '(max-width: 639px)';

/** Whether the viewport is phone-wide (below Tailwind's `sm`). */
export function useNarrowScreen(): boolean {
    const [narrow, setNarrow] = useState(
        () =>
            typeof window !== 'undefined' &&
            window.matchMedia(NARROW_QUERY).matches,
    );

    useEffect(() => {
        const query = window.matchMedia(NARROW_QUERY);
        const update = () => setNarrow(query.matches);
        update();
        query.addEventListener('change', update);

        return () => query.removeEventListener('change', update);
    }, []);

    return narrow;
}
