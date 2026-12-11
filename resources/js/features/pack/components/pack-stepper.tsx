import { Check } from 'lucide-react';
import { motion, useReducedMotion } from 'motion/react';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { copy } from '../copy';

export type WizardStep = 1 | 2 | 3 | 4;

const STEPS: readonly WizardStep[] = [1, 2, 3, 4];

/**
 * Uslovi · Tehnički podaci · Lični podaci · Preuzimanje. Done steps are
 * buttons back; the phone writes only the name of the current step.
 */
export function PackStepper({
    step,
    onBack,
}: {
    step: WizardStep;
    onBack: (step: WizardStep) => void;
}) {
    const reduceMotion = useReducedMotion() ?? false;

    return (
        <ol className="flex flex-wrap items-center gap-2 sm:gap-3">
            {STEPS.map((item, index) => {
                const done = item < step;
                const current = item === step;
                const content = (
                    <>
                        <span
                            aria-hidden
                            className={cn(
                                'flex size-6.5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-medium',
                                done && 'bg-ink-950 text-white',
                                current && 'bg-sun-500 text-ink-950',
                                item > step && 'bg-ink-200 text-ink-600',
                            )}
                        >
                            {done ? (
                                <Check className="size-3.5" strokeWidth={3} />
                            ) : (
                                item
                            )}
                        </span>
                        <span
                            className={cn(
                                'text-sm font-medium',
                                item > step ? 'text-ink-500' : 'text-ink-950',
                                !current && 'max-sm:sr-only',
                            )}
                        >
                            {copy.stepper[index]}
                        </span>
                    </>
                );

                return (
                    <Fragment key={item}>
                        {index > 0 && (
                            <li
                                aria-hidden
                                className="relative h-0.5 w-4 shrink-0 overflow-hidden rounded-full bg-ink-200 sm:w-10"
                            >
                                {item <= step && (
                                    <motion.span
                                        className="absolute inset-0 origin-left bg-ink-950"
                                        initial={
                                            reduceMotion ? false : { scaleX: 0 }
                                        }
                                        animate={{ scaleX: 1 }}
                                        transition={{ duration: 0.3 }}
                                    />
                                )}
                            </li>
                        )}
                        <li
                            aria-current={current ? 'step' : undefined}
                            className="flex items-center"
                        >
                            {done ? (
                                <button
                                    type="button"
                                    onClick={() => onBack(item)}
                                    className="flex min-h-11 min-w-11 items-center justify-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-sm:-mx-2 sm:pr-1"
                                >
                                    {content}
                                </button>
                            ) : (
                                <span
                                    aria-disabled={!current || undefined}
                                    className="flex min-h-11 items-center gap-2.5"
                                >
                                    {content}
                                </span>
                            )}
                        </li>
                    </Fragment>
                );
            })}
        </ol>
    );
}
