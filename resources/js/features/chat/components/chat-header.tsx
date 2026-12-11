import { motion } from 'motion/react';
import { Sun, X } from 'lucide-react';
import { useRef } from 'react';
import { CHAT_COPY } from '../copy';
import { EASE_OUT, useChatReducedMotion } from '../motion';
import { headerSubtitle, stepOf } from '../progress';
import type { ChatPhase } from '../progress';
import type { ChatSurface } from '../types';

const STEPS = [1, 2, 3, 4, 5, 6] as const;

export function ChatHeader({
    variant,
    phase,
    onClose,
}: {
    variant: ChatSurface;
    phase: ChatPhase;
    onClose: () => void;
}) {
    const reducedMotion = useChatReducedMotion();
    const step = stepOf(phase);
    // Segments done at mount are drawn at once; only new ones grow.
    const doneAtMount = useRef(step);

    return (
        <header className="shrink-0 border-b border-border px-4 pt-4 pb-3">
            <div className="flex items-center gap-3">
                <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink-950">
                    <Sun className="size-5 text-sun-400" aria-hidden="true" />
                </span>
                <div className="min-w-0 flex-1">
                    <h2 className="text-base leading-tight font-semibold text-ink-950">
                        {CHAT_COPY.header.title}
                    </h2>
                    <p className="truncate text-xs text-ink-500">
                        {headerSubtitle(variant, phase)}
                    </p>
                </div>
                <button
                    type="button"
                    aria-label={CHAT_COPY.header.close}
                    onClick={onClose}
                    className="-mr-2 flex size-11 shrink-0 items-center justify-center rounded-lg text-ink-700 transition-colors hover:bg-ink-100 focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun-500"
                >
                    <X className="size-5" aria-hidden="true" />
                </button>
            </div>
            <div
                role="progressbar"
                aria-valuemin={1}
                aria-valuemax={6}
                aria-valuenow={step}
                aria-label={CHAT_COPY.header.progress(step)}
                className="mt-3 grid grid-cols-6 gap-1.5"
            >
                {STEPS.map((segment) => (
                    <span
                        key={segment}
                        className="h-1 overflow-hidden rounded-full bg-ink-200"
                    >
                        {segment <= step && (
                            <motion.span
                                data-done=""
                                className="block h-full origin-left bg-ink-950"
                                initial={
                                    reducedMotion ||
                                    segment <= doneAtMount.current
                                        ? false
                                        : { scaleX: 0 }
                                }
                                animate={{ scaleX: 1 }}
                                transition={{ duration: 0.3, ease: EASE_OUT }}
                            />
                        )}
                    </span>
                ))}
            </div>
        </header>
    );
}
