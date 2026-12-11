import { animate, motion, useMotionValue, useTransform } from 'motion/react';
import { useEffect } from 'react';
import { formatDecimal } from '../format';
import { EASE_OUT, useReducedMotionPreference } from '../motion';

type CountUpProps = {
    value: number;
    from: number;
    decimals: number;
    durationMs: number;
};

/**
 * A number that counts from `from` to `value` once (MOTION.md §3.4).
 * Screen readers get the final number from a visually hidden text; the
 * counting copy is `aria-hidden`. Reduced motion shows the final number.
 */
export function CountUp({ value, from, decimals, durationMs }: CountUpProps) {
    const reduceMotion = useReducedMotionPreference();
    const count = useMotionValue(reduceMotion ? value : from);
    const shown = useTransform(count, (latest) =>
        formatDecimal(latest, decimals, decimals),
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
            <span className="sr-only">
                {formatDecimal(value, decimals, decimals)}
            </span>
            <motion.span aria-hidden>{shown}</motion.span>
        </span>
    );
}
