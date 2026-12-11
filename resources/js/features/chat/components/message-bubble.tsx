import { motion } from 'motion/react';
import type { ReactNode } from 'react';
import { EASE_OUT, useChatReducedMotion } from '../motion';
import type { ChatEntry } from '../types';
import { BotAvatar } from './bot-avatar';

export function MessageBubble({
    entry,
    children,
}: {
    entry: ChatEntry;
    children?: ReactNode;
}) {
    const reducedMotion = useChatReducedMotion();
    const enter = {
        initial: reducedMotion ? false : { opacity: 0, y: 8 },
        animate: { opacity: 1, y: 0 },
        transition: { duration: 0.2, ease: EASE_OUT },
    } as const;

    if (entry.role === 'user') {
        return (
            <motion.div {...enter} className="flex justify-end">
                <p className="max-w-[85%] rounded-lg bg-ink-950 px-4 py-2.5 text-[15px] leading-relaxed text-white">
                    {entry.text}
                </p>
            </motion.div>
        );
    }

    return (
        <motion.div {...enter} className="flex items-start gap-2.5">
            <BotAvatar />
            <div className="flex max-w-[85%] min-w-0 flex-1 flex-col items-start gap-3">
                <p className="rounded-lg bg-ink-100 px-4 py-3 text-[15px] leading-relaxed text-ink-950">
                    {entry.text}
                </p>
                {children}
            </div>
        </motion.div>
    );
}
