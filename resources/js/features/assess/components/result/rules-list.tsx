import { ChevronDown, CircleCheck, TriangleAlert } from 'lucide-react';
import { motion } from 'motion/react';
import { useId, useState } from 'react';
import { cn } from '@/lib/utils';
import type { AssessResponse } from '@/types/contracts';
import { copy } from '../../copy';
import { EASE_OUT, useReducedMotionPreference } from '../../lib/motion';
import { formatCompact } from '../../lib/numbers';
import { ruleStatus, rulesForDisplay } from '../../lib/result-view';
import type { RuleRow, RuleStatus } from '../../lib/result-view';

/** Rows enter one after another, 50 ms apart (MOTION.md §3.3). */
const STAGGER_SECONDS = 0.05;

/** `--duration-base` in seconds. */
const ENTER_SECONDS = 0.25;

/** kWp is shown with one decimal at most (3,9). */
const KWP_DECIMALS = 1;

const STATUS_CLASS: Record<RuleStatus, string> = {
    fired: 'text-success',
    pending: 'text-warning',
    not_fired: 'text-ink-500',
};

function StatusIcon({ status }: { status: RuleStatus }) {
    if (status === 'fired') {
        return <CircleCheck aria-hidden className="size-3.5 shrink-0" />;
    }

    if (status === 'pending') {
        return <TriangleAlert aria-hidden className="size-3.5 shrink-0" />;
    }

    return (
        <span
            aria-hidden
            className="size-3.5 shrink-0 rounded-full border-[1.5px] border-dashed border-ink-400"
        />
    );
}

function RuleItem({ rule, index }: { rule: RuleRow; index: number }) {
    const reduceMotion = useReducedMotionPreference();
    const status = ruleStatus(rule);
    const fired = status === 'fired';

    return (
        <motion.li
            initial={reduceMotion ? false : { opacity: 0, y: 8 }}
            animate={{ opacity: 1, y: 0 }}
            transition={{
                duration: ENTER_SECONDS,
                ease: EASE_OUT,
                delay: index * STAGGER_SECONDS,
            }}
            className="flex gap-3 border-b border-border px-4 py-4 sm:gap-3.5 sm:py-5"
        >
            <span
                className={cn(
                    'mt-px flex h-6 min-w-10 shrink-0 items-center justify-center rounded-sm px-1.5 font-mono text-[11px] font-semibold',
                    fired ? 'bg-ink-950 text-white' : 'bg-ink-100 text-ink-600',
                )}
            >
                {rule.id}
            </span>
            <div className="flex min-w-0 flex-1 flex-col gap-1">
                <div className="flex items-start justify-between gap-3">
                    <h3
                        className={cn(
                            'text-sm font-semibold sm:text-[15px]',
                            fired ? 'text-ink-950' : 'text-ink-700',
                        )}
                    >
                        {rule.title}
                    </h3>
                    <span
                        data-status={status}
                        className={cn(
                            'mt-0.5 flex shrink-0 items-center gap-1.5 text-xs font-medium max-sm:sr-only',
                            STATUS_CLASS[status],
                        )}
                    >
                        <StatusIcon status={status} />
                        {copy.result.rules.status[status]}
                    </span>
                </div>
                <p className="text-sm text-ink-700">{rule.explanation}</p>
                <p className="font-mono text-[11px] text-ink-500">
                    {copy.result.rules.basis(rule.basis, status === 'pending')}
                </p>
            </div>
        </motion.li>
    );
}

/**
 * Why the system has this size: the rules of the expert system, the short
 * list first (R1–R3 and what fired or waits), all rules on request.
 */
export function RulesList({ result }: { result: AssessResponse }) {
    const { rules } = copy.result;
    const [expanded, setExpanded] = useState(false);
    const rowsId = useId();
    const titleId = useId();
    const all = result.recommendation.rules;
    const shown = rulesForDisplay(all, expanded);
    const canToggle = rulesForDisplay(all, false).length < all.length;

    return (
        <section
            aria-labelledby={titleId}
            className="flex min-w-0 flex-col rounded-lg border border-border bg-card"
        >
            <header className="flex flex-col gap-0.5 border-b border-border px-4 py-4 sm:px-6 sm:py-5">
                <h2
                    id={titleId}
                    className="text-base font-semibold text-ink-950 sm:text-lg"
                >
                    {rules.title(
                        formatCompact(
                            result.production.kwp.value,
                            KWP_DECIMALS,
                        ),
                    )}
                </h2>
                <p className="text-xs text-ink-600 sm:text-sm">
                    {rules.subtitle}
                </p>
            </header>
            <ul
                id={rowsId}
                className={cn(
                    'flex flex-col',
                    !canToggle && '[&>li:last-child]:border-b-0',
                )}
            >
                {shown.map((rule, index) => (
                    <RuleItem key={rule.id} rule={rule} index={index} />
                ))}
            </ul>
            {canToggle && (
                <div className="px-2 py-1.5 sm:px-4">
                    <button
                        type="button"
                        aria-expanded={expanded}
                        aria-controls={rowsId}
                        onClick={() => setExpanded((current) => !current)}
                        className="inline-flex min-h-11 items-center gap-1.5 rounded-md px-2 text-sm font-semibold text-ink-950 transition-colors duration-(--duration-fast) hover:bg-ink-950/5 focus-visible:ring-2 focus-visible:ring-ring focus-visible:outline-none motion-reduce:transition-none"
                    >
                        {expanded ? rules.showLess : rules.showAll(all.length)}
                        <ChevronDown
                            aria-hidden
                            className={cn(
                                'size-4 transition-transform duration-(--duration-fast) motion-reduce:transition-none',
                                expanded && 'rotate-180',
                            )}
                        />
                    </button>
                </div>
            )}
        </section>
    );
}
