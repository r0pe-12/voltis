import { cn } from '@/lib/utils';
import type { PackResponse, PackStepKey } from '@/types/contracts';
import { copy } from '../copy';
import { formatKw } from '../lib/format';
import type { PackProgress } from '../lib/steps';
import { nextStep, PACK_STEPS, stepStatusLabel } from '../lib/steps';
import { PackCard } from './pack-card';

export type StepToggle = (
    key: PackStepKey,
    done: boolean,
    date: string | null,
) => void;

/** The seven steps of the procedure with deadlines and progress. */
export function StepsCard({
    pack,
    progress,
    children,
    renderControls,
}: {
    pack: PackResponse;
    progress: PackProgress;
    /** Under the list: where the progress is kept. */
    children?: React.ReactNode;
    /** Controls under a step (the download step marks steps done). */
    renderControls?: (key: PackStepKey) => React.ReactNode;
}) {
    const decisionDays = pack.cedis_decision_days.value;
    const noteValues = {
        decisionDays,
        installedKw:
            pack.installed_kw.value === null
                ? ''
                : formatKw(pack.installed_kw.value),
    };
    const next = nextStep(progress);

    return (
        <PackCard
            id="pack-steps"
            title={copy.steps.title}
            intro={copy.steps.intro}
        >
            <ol className="flex flex-col">
                {PACK_STEPS.map((key, index) => {
                    const item = copy.steps.items[key];
                    const note = item.note(noteValues);
                    const label = stepStatusLabel(key, progress, decisionDays);
                    const done = progress.step_status[key] === 'done';
                    const isNext = key === next;

                    return (
                        <li
                            key={key}
                            className="relative flex gap-3 pb-5 last:pb-0"
                        >
                            {index < PACK_STEPS.length - 1 && (
                                <span
                                    aria-hidden
                                    className="absolute top-7 bottom-0 left-3.25 w-px bg-ink-200"
                                />
                            )}
                            <span
                                aria-hidden
                                className={cn(
                                    'relative flex size-6.5 shrink-0 items-center justify-center rounded-full border font-mono text-xs font-medium',
                                    done &&
                                        'border-ink-950 bg-ink-950 text-white',
                                    isNext &&
                                        'border-sun-500 bg-sun-500 text-ink-950',
                                    !done &&
                                        !isNext &&
                                        'border-ink-300 bg-card text-ink-600',
                                )}
                            >
                                {index + 1}
                            </span>
                            <div className="flex min-w-0 flex-col gap-0.5">
                                <p
                                    className={cn(
                                        'font-semibold',
                                        isNext || done
                                            ? 'text-ink-950'
                                            : 'text-ink-700',
                                    )}
                                >
                                    {item.title}
                                </p>
                                {note !== '' && (
                                    <p className="text-sm text-ink-500">
                                        {note}
                                    </p>
                                )}
                                {label !== null && (
                                    <p
                                        className={cn(
                                            'font-mono text-xs',
                                            done
                                                ? 'text-ink-600'
                                                : 'text-sun-700',
                                        )}
                                    >
                                        {label}
                                    </p>
                                )}
                                {renderControls?.(key)}
                            </div>
                        </li>
                    );
                })}
            </ol>
            {children}
        </PackCard>
    );
}
