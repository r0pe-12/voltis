import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { formatNumber } from '@/lib/format';
import { EASE_OUT, useReducedMotionPreference } from '../lib/motion';

type CountUpProps = {
    value: number;
    decimals: number;
    durationMs: number;
};

/**
 * A number that counts up from 0 once (MOTION.md §3.3). Screen readers get
 * the final number at once from a visually hidden text; the counting copy
 * is `aria-hidden`. With reduced motion it shows the final number at once.
 */
export function CountUp({ value, decimals, durationMs }: CountUpProps) {
    const reduceMotion = useReducedMotionPreference();
    const count = useMotionValue(reduceMotion ? value : 0);
    const shown = useTransform(count, (latest) =>
        formatNumber(latest, decimals),
    );

    useEffect(() => {
        if (reduceMotion) {
            count.jump(value);

            return;
        }

        const controls = animate(count, value, {
            duration: durationMs / 1000,
            ease: EASE_OUT,
        });

        return () => controls.stop();
    }, [count, reduceMotion, value, durationMs]);

    return (
        <span className="tabular-nums">
            <span className="sr-only">{formatNumber(value, decimals)}</span>
            <motion.span aria-hidden>{shown}</motion.span>
        </span>
    );
}
