import { motion } from 'motion/react';
import { Check } from 'lucide-react';
import { cn } from '@/lib/utils';
import type { ChatReply } from '../copy';
import { EASE_OUT, useChatReducedMotion } from '../motion';

/** Replies enter 40 ms apart (MOTION.md §2.10). */
const STAGGER_SECONDS = 0.04;

export function QuickReplies({
    replies,
    chosen,
    active,
    onPick,
}: {
    replies: ChatReply[];
    chosen: string | null;
    active: boolean;
    onPick: (value: string) => void;
}) {
    const reducedMotion = useChatReducedMotion();

    return (
        <div className="flex flex-wrap gap-2">
            {replies.map((reply, index) => {
                const picked = chosen === reply.value;

                return (
                    <motion.button
                        key={reply.value}
                        type="button"
                        aria-pressed={picked}
                        disabled={!active}
                        onClick={() => onPick(reply.value)}
                        initial={reducedMotion ? false : { opacity: 0, y: 4 }}
                        animate={{ opacity: 1, y: 0 }}
                        transition={{
                            duration: 0.2,
                            ease: EASE_OUT,
                            delay: index * STAGGER_SECONDS,
                        }}
                        className={cn(
                            'inline-flex h-11 items-center gap-1.5 rounded-full border-2 border-ink-950 px-4 text-sm font-semibold transition-colors focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-sun-500 disabled:cursor-default',
                            picked
                                ? 'bg-ink-950 text-white'
                                : 'bg-card text-ink-950 enabled:hover:bg-ink-100',
                        )}
                    >
                        {picked && (
                            <Check className="size-4" aria-hidden="true" />
                        )}
                        {reply.label}
                    </motion.button>
                );
            })}
        </div>
    );
}
