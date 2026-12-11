import { vi } from 'vite-plus/test';

const PHONE = '(max-width: 767px)';

const DESKTOP = '(min-width: 768px)';

/** `motion` asks `(prefers-reduced-motion)`, the CSS `(prefers-reduced-motion: reduce)`. */
const REDUCED_MOTION = /^\(prefers-reduced-motion(: reduce)?\)$/;

/** Answers the phone and reduced-motion media queries; restore with `vi.restoreAllMocks()`. */
export function setMedia({
    phone = false,
    reducedMotion = false,
}: {
    phone?: boolean;
    reducedMotion?: boolean;
}): void {
    vi.spyOn(window, 'matchMedia').mockImplementation((query: string) => {
        const matches =
            query === PHONE
                ? phone
                : query === DESKTOP
                  ? !phone
                  : REDUCED_MOTION.test(query)
                    ? reducedMotion
                    : false;

        return {
            matches,
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        };
    });
}
