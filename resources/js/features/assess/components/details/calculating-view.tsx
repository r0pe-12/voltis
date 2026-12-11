import { CircleCheck, LoaderCircle } from 'lucide-react';
import { motion } from 'motion/react';
import { useEffect, useRef } from 'react';
import { cn } from '@/lib/utils';
import { useReducedMotionPreference } from '../../lib/motion';
import { copy } from '../../copy';
import type { StepState } from '../../lib/use-calculating-steps';

/** The skeleton pulses `opacity 1 ↔ 0,55` in 1,2 s (MOTION.md §3.3). */
const PULSE = { opacity: [1, 0.55, 1] };

const PULSE_TRANSITION = {
    duration: 1.2,
    ease: 'easeInOut',
    repeat: Infinity,
} as const;

/** The skeleton tiles; the phone shows the first two. */
const TILE_COUNT = 5;

const PHONE_TILES = 2;

function StepIcon({ state }: { state: StepState }) {
    if (state === 'done') {
        return <CircleCheck aria-hidden className="size-4.5 text-success" />;
    }

    if (state === 'active') {
        return (
            <LoaderCircle
                aria-hidden
                className="size-4.5 text-sun-500 motion-safe:animate-spin"
            />
        );
    }

    return (
        <span
            aria-hidden
            className="size-4 rounded-full border-[1.5px] border-dashed border-ink-400"
        />
    );
}

function Block({ className }: { className: string }) {
    const reduceMotion = useReducedMotionPreference();

    return (
        <motion.div
            aria-hidden
            animate={reduceMotion ? undefined : PULSE}
            transition={PULSE_TRANSITION}
            className={cn('rounded-lg bg-muted', className)}
        />
    );
}

/**
 * The pulsing skeleton of a result: hero, five tiles (two on the phone)
 * and the chart. It does not pulse with reduced motion.
 */
export function ResultSkeleton({ className }: { className?: string }) {
    return (
        <div className={cn('flex flex-col gap-5 sm:gap-7', className)}>
            <Block className="h-37.5 sm:h-45" />
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-3 sm:gap-4 lg:grid-cols-5">
                {Array.from({ length: TILE_COUNT }, (_, tile) => (
                    <Block
                        key={tile}
                        className={cn(
                            'h-32.5',
                            tile >= PHONE_TILES && 'max-sm:hidden',
                        )}
                    />
                ))}
            </div>
            <Block className="h-50 sm:h-70" />
        </div>
    );
}

type CalculatingViewProps = {
    subtitle: string;
    steps: StepState[];
};

/**
 * While the assessment runs: the steps of the calculation and a skeleton
 * of the result (hero, five tiles, chart). The heading takes the focus,
 * so the view is announced and in sight.
 */
export function CalculatingView({ subtitle, steps }: CalculatingViewProps) {
    const headingRef = useRef<HTMLHeadingElement>(null);

    useEffect(() => {
        headingRef.current?.focus();
    }, []);

    return (
        <section aria-labelledby="calculating-title" className="flex flex-col">
            <h1
                id="calculating-title"
                ref={headingRef}
                tabIndex={-1}
                className="font-display text-2xl font-bold tracking-tighter text-ink-950 outline-none sm:text-3xl"
            >
                {copy.calculating.title}
            </h1>
            <p className="mt-2 text-sm text-ink-600 sm:text-base">{subtitle}</p>
            <ol
                aria-live="polite"
                className="mt-6 flex flex-col gap-2.5 rounded-xl border border-border bg-card px-4 py-4 sm:mt-8 sm:px-6 sm:py-6"
            >
                {copy.calculating.steps.map((label, index) => {
                    const state = steps[index] ?? 'pending';

                    return (
                        <li
                            key={label}
                            data-state={state}
                            className={cn(
                                'flex items-center gap-3 text-sm',
                                state === 'done' && 'text-ink-950',
                                state === 'active' &&
                                    'font-semibold text-ink-950',
                                state === 'pending' && 'text-ink-500',
                            )}
                        >
                            <span className="flex size-5 shrink-0 items-center justify-center">
                                <StepIcon state={state} />
                            </span>
                            {label}
                        </li>
                    );
                })}
            </ol>
            <ResultSkeleton className="mt-5 sm:mt-7" />
            <p className="mt-5 font-mono text-xs text-ink-500 sm:mt-7">
                {copy.calculating.note}
            </p>
        </section>
    );
}
