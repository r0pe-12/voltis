import { motion } from 'motion/react';
import { useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import type { FreshnessState } from '../freshness';
import { freshnessChip } from '../freshness';
import { useReducedMotionPreference } from '../motion';

type FreshnessChipsProps = {
    forecastAt: string | null;
    satelliteAt: string | null;
    now: Date;
};

const DOT: Record<FreshnessState, string> = {
    fresh: 'bg-success',
    stale: 'bg-sun-500',
    waiting: 'bg-ink-300',
};

function Chip({
    layer,
    fetchedAt,
    now,
}: {
    layer: 'prognoza' | 'satelit';
    fetchedAt: string | null;
    now: Date;
}) {
    const reduceMotion = useReducedMotionPreference();
    const chip = freshnessChip(layer, fetchedAt, now);
    const previous = useRef(fetchedAt);
    const [pulse, setPulse] = useState(0);

    useEffect(() => {
        if (previous.current !== fetchedAt) {
            previous.current = fetchedAt;
            setPulse((count) => count + 1);
        }
    }, [fetchedAt]);

    return (
        <li className="inline-flex items-center gap-2 rounded-full border bg-card px-3 py-1 font-mono text-xs text-ink-700">
            <motion.span
                key={pulse}
                aria-hidden
                className={cn('size-2 rounded-full', DOT[chip.state])}
                initial={false}
                animate={
                    pulse > 0 && !reduceMotion
                        ? { scale: [1, 1.6, 1] }
                        : { scale: 1 }
                }
                transition={{ duration: 0.4 }}
            />
            <span>{chip.text}</span>
        </li>
    );
}

/** When the forecast and the satellite layers were last fetched. */
export function FreshnessChips({
    forecastAt,
    satelliteAt,
    now,
}: FreshnessChipsProps) {
    return (
        <ul className="flex flex-wrap gap-2">
            <Chip layer="prognoza" fetchedAt={forecastAt} now={now} />
            <Chip layer="satelit" fetchedAt={satelliteAt} now={now} />
        </ul>
    );
}
