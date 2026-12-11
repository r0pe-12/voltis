import { MousePointerClick, Pointer } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { DURATION_S, EASE_OUT } from './constants';

function useEntry() {
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
            transition: { duration: DURATION_S.fast },
        };
    }

    return {
        initial: { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0, y: 8 },
        transition: { duration: DURATION_S.base, ease: EASE_OUT },
    };
}

/**
 * The dark pill at the bottom of a map nobody has clicked yet
 * (`mapa-nista-izabrano-1440.png`). The page decides when it shows.
 */
export function ClickHint({
    visible,
    isMobile,
}: {
    visible: boolean;
    isMobile: boolean;
}) {
    const entry = useEntry();
    const Icon = isMobile ? Pointer : MousePointerClick;

    return (
        <AnimatePresence>
            {visible && (
                <motion.p
                    key="click-hint"
                    className="pointer-events-none flex min-h-11 items-center gap-2.5 rounded-full bg-ink-950 py-3 pr-4.5 pl-4 text-sm leading-5 font-medium text-white shadow-lg"
                    {...entry}
                >
                    <Icon
                        aria-hidden="true"
                        className="size-4.5 shrink-0 text-sun-400"
                    />
                    {isMobile
                        ? 'Dodirni zgradu da procijeniš njen krov'
                        : 'Klikni na zgradu da procijeniš njen krov'}
                </motion.p>
            )}
        </AnimatePresence>
    );
}
