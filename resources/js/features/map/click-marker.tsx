import type { Map as MapLibreMap } from 'maplibre-gl';
import { motion } from 'motion/react';
import { prefersReducedMotion } from './camera';
import { DURATION_S, EASE_OUT } from './constants';
import type { LngLat } from './geo';
import { useProjectedPoint } from './use-projected-point';

/**
 * The dot where the user clicked, kept on that place as the map moves. With
 * `ring` a ring spreads from it once: nothing was found here (MOTION §3.1).
 */
export function ClickMarker({
    map,
    lngLat,
    ring,
}: {
    map: MapLibreMap | null;
    lngLat: LngLat;
    ring: boolean;
}) {
    const point = useProjectedPoint(map, lngLat);
    // Read on every render: motion's hook caches the first answer.
    const reducedMotion = prefersReducedMotion();

    if (point === null) {
        return null;
    }

    return (
        <div
            data-testid="click-marker"
            aria-hidden="true"
            className="pointer-events-none absolute top-0 left-0 size-0"
            style={{ transform: `translate(${point.x}px, ${point.y}px)` }}
        >
            {ring && !reducedMotion && (
                <motion.span
                    data-testid="click-marker-ring"
                    className="absolute -top-6.5 -left-6.5 size-13 rounded-full border-[1.5px] border-ink-950 bg-ink-950/10"
                    initial={{ scale: 0.6, opacity: 0.5 }}
                    animate={{ scale: 1.6, opacity: 0 }}
                    transition={{ duration: DURATION_S.slow, ease: EASE_OUT }}
                />
            )}
            <span className="absolute -top-2.5 -left-2.5 size-5 rounded-full border-[3px] border-ink-950 bg-white" />
        </div>
    );
}
