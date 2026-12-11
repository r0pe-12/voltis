import { Link } from '@inertiajs/react';
import { Check } from 'lucide-react';
import { Fragment } from 'react';
import { cn } from '@/lib/utils';
import { map } from '@/routes';
import { copy } from '../copy';

type Step = 1 | 2 | 3;

const STEPS: readonly Step[] = [1, 2, 3];

/** The circle of a step: a tick when done, its number otherwise. */
function StepMark({ step, current }: { step: Step; current: Step }) {
    const done = step < current;

    return (
        <span
            aria-hidden
            className={cn(
                'flex size-6.5 shrink-0 items-center justify-center rounded-full font-mono text-xs font-medium',
                done && 'bg-ink-950 text-white',
                step === current && 'bg-sun-500 text-ink-950',
                step > current && 'bg-ink-200 text-ink-600',
            )}
        >
            {done ? <Check className="size-3.5" strokeWidth={3} /> : step}
        </span>
    );
}

/**
 * Krov · Detalji · Procjena. Done steps carry a tick and Krov leads back to
 * the map; the phone writes only the name of the current step.
 */
export function AssessStepper({ current }: { current: 2 | 3 }) {
    return (
        <ol className="flex items-center gap-2 sm:gap-3">
            {STEPS.map((step, index) => {
                const label = copy.stepper[index];
                const isCurrent = step === current;
                const content = (
                    <>
                        <StepMark step={step} current={current} />
                        <span
                            className={cn(
                                'text-sm font-medium',
                                step > current
                                    ? 'text-ink-500'
                                    : 'text-ink-950',
                                !isCurrent && 'max-sm:sr-only',
                            )}
                        >
                            {label}
                        </span>
                    </>
                );

                return (
                    <Fragment key={step}>
                        {index > 0 && (
                            <li
                                aria-hidden
                                className={cn(
                                    'h-0.5 w-4 shrink-0 rounded-full sm:w-10',
                                    step <= current
                                        ? 'bg-ink-950'
                                        : 'bg-ink-200',
                                )}
                            />
                        )}
                        <li
                            aria-current={isCurrent ? 'step' : undefined}
                            className="flex items-center"
                        >
                            {step === 1 ? (
                                <Link
                                    href={map.url()}
                                    className="flex min-h-11 min-w-11 items-center justify-center gap-2.5 rounded-md focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none max-sm:-mx-2 sm:pr-1"
                                >
                                    {content}
                                </Link>
                            ) : (
                                <span className="flex min-h-11 items-center gap-2.5">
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
