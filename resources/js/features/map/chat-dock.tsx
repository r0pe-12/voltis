import { MessageCircle } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { ChatPanel } from '@/components/chat-panel';
import { cn } from '@/lib/utils';
import { useChatStore } from '@/stores/chat';
import { DURATION_S, EASE_OUT } from './constants';

/** The chat slides in over 300 ms (MOTION §3.2), the controls move with it. */
const SLIDE_S = 0.3;

function useEntry(isMobile: boolean) {
    const reducedMotion = useReducedMotion();

    if (reducedMotion) {
        return {
            initial: { opacity: 0 },
            animate: { opacity: 1 },
            exit: { opacity: 0 },
            transition: { duration: DURATION_S.fast },
        };
    }

    const away = isMobile ? { y: '100%' } : { x: '100%' };

    return {
        initial: away,
        animate: isMobile ? { y: 0 } : { x: 0 },
        exit: away,
        transition: { duration: SLIDE_S, ease: EASE_OUT },
    };
}

/** The dark disc with the speech bubble, in both shapes of the button. */
function ChatIcon() {
    return (
        <span className="flex size-10 shrink-0 items-center justify-center rounded-full bg-ink-950">
            <MessageCircle aria-hidden="true" className="size-5 text-sun-400" />
        </span>
    );
}

/**
 * The way into the chat and the chat itself. Closed: the floating „Pitaj
 * Voltis" (a pill on desktop, a 56 px disc on a phone); its place above the
 * credits and beside the roof panel comes from the page (`--map-credits`,
 * `--map-covered`). Open: a 400 px sidebar on the right, on a phone a sheet
 * over 76 % of the map. `ChatPanel` closes it through `setOpen(false)`.
 */
export function ChatDock({ isMobile }: { isMobile: boolean }) {
    const open = useChatStore((state) => state.open);
    const entry = useEntry(isMobile);

    return (
        <>
            {!open && (
                <button
                    type="button"
                    aria-label={isMobile ? 'Pitaj Voltis' : undefined}
                    onClick={() => useChatStore.getState().setOpen(true)}
                    className={cn(
                        'pointer-events-auto absolute right-4 bottom-[calc(var(--map-credits,0px)+1rem)] flex items-center rounded-full border border-ink-100 bg-card shadow-lg outline-none hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-ring',
                        isMobile
                            ? 'size-14 justify-center'
                            : 'h-14 gap-3 pr-5 pl-2 text-[15px] font-semibold text-ink-950 md:right-[calc(var(--map-covered,0px)+1.5rem)]',
                    )}
                >
                    <ChatIcon />
                    {!isMobile && 'Pitaj Voltis'}
                </button>
            )}
            <AnimatePresence>
                {open && (
                    <motion.aside
                        key="chat"
                        aria-label="Voltis asistent"
                        className={cn(
                            'pointer-events-auto absolute z-30 flex flex-col bg-card',
                            isMobile
                                ? 'inset-x-0 bottom-0 h-[76%] rounded-t-xl shadow-lg'
                                : 'inset-y-0 right-0 w-100 border-l border-ink-100',
                        )}
                        {...entry}
                    >
                        <ChatPanel variant="sidebar" />
                    </motion.aside>
                )}
            </AnimatePresence>
        </>
    );
}
