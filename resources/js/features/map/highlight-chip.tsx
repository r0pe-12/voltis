import { Link2 } from 'lucide-react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import type { LngLat } from './geo';
import { useProjectedPoint } from './use-projected-point';

/** MOTION §3.2: `opacity` and `y 4 → 0` over 200 ms. */
const CHIP_S = 0.2;

/** The top of the chip above the footprint, clear of the roof standing on it. */
const RISE_PX = 150;

/** Where there is no room above the roof (the phone chat), it stays this far inside the map. */
const EDGE_PX = 12;

function useEntry() {
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
            transition: { duration: CHIP_S },
        };
    }

    return {
        initial: { opacity: 0, y: 4 },
        animate: { opacity: 1, y: 0 },
        exit: { opacity: 0 },
        transition: { duration: CHIP_S },
    };
}

/**
 * „istaknuto iz razgovora" over the centre of the roof the chat selected,
 * kept there as the map moves (`mapa-chat-otvoren-*.png`).
 */
export function HighlightChip({
    map,
    lngLat,
    visible,
}: {
    map: MapLibreMap | null;
    lngLat: LngLat | null;
    visible: boolean;
}) {
    const point = useProjectedPoint(map, visible ? lngLat : null);
    const entry = useEntry();

    return (
        <AnimatePresence>
            {visible && point !== null && (
                <div
                    key="highlight-chip"
                    className="pointer-events-none absolute -translate-x-1/2"
                    style={{
                        left: point.x,
                        top: Math.max(EDGE_PX, point.y - RISE_PX),
                    }}
                >
                    <motion.p
                        className="flex h-7.5 items-center gap-1.5 rounded-md bg-sun-400 px-2.5 text-xs font-semibold whitespace-nowrap text-ink-950 shadow-md"
                        {...entry}
                    >
                        <Link2 aria-hidden="true" className="size-3.5" />
                        istaknuto iz razgovora
                    </motion.p>
                </div>
            )}
        </AnimatePresence>
    );
}
