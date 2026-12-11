import { MessageCircle } from 'lucide-react';
import { AnimatePresence, motion, useReducedMotion } from 'motion/react';
import { lazy, Suspense, useEffect, useRef, useSyncExternalStore } from 'react';
import { focusRingClass } from '@/components/app-header';
import { cn } from '@/lib/utils';
import { useChatStore } from '@/stores/chat';

const PANEL_ID = 'voltis-asistent';

const loadChatPanel = () => import('@/components/chat-panel');

/**
 * The chat panel (with its charts) loads when it is first wanted, not in the
 * landing's first paint (MOTION §7 budget); pointing at or focusing the
 * button starts the load early.
 */
const ChatPanel = lazy(() =>
    loadChatPanel().then((module) => ({ default: module.ChatPanel })),
);

/** The `--ease-out` token; motion takes the curve as numbers. */
const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** MOTION §2.10: the panel opens in 200 ms and closes in 150 ms. */
const OPEN_SECONDS = 0.2;

const CLOSE_SECONDS = 0.15;

const subscribeToNothing = () => () => {};

/**
 * False on the server and while the page hydrates, true afterwards. The chat
 * store reads `sessionStorage` as soon as it loads, so a panel left open in
 * this tab must wait for hydration to match the server's markup.
 */
function useHydrated(): boolean {
    return useSyncExternalStore(
        subscribeToNothing,
        () => true,
        () => false,
    );
}

/**
 * The floating „Pitaj Voltis" button of the landing (a white pill from `lg`
 * up; on a phone a small dark glass disc that does not pull the eye from the
 * scene) and the panel it opens over the scene. The panel grows
 * from the button's corner; Esc or the button closes it. It is not modal:
 * the story scrolls on under it. What is inside is `<ChatPanel>`.
 * `className` places the launcher: in a corner of the pinned frame, or
 * fixed to the viewport in the static story.
 */
export function ChatLauncher({ className }: { className?: string }) {
    const storedOpen = useChatStore((state) => state.open);
    const open = useHydrated() && storedOpen;
    const reducedMotion = useReducedMotion() === true;
    const panelRef = useRef<HTMLDivElement>(null);
    const buttonRef = useRef<HTMLButtonElement>(null);
    const wasOpen = useRef(storedOpen);

    // The focus follows the store, so a panel restored open after hydration
    // does not count as opened by the visitor.
    useEffect(() => {
        const opened = storedOpen && !wasOpen.current;
        const closed = !storedOpen && wasOpen.current;

        wasOpen.current = storedOpen;

        // A panel restored open from the session keeps the focus where it is.
        if (opened) {
            panelRef.current?.focus({ preventScroll: true });
        }

        if (
            closed &&
            (document.activeElement === document.body ||
                panelRef.current?.contains(document.activeElement) === true)
        ) {
            buttonRef.current?.focus({ preventScroll: true });
        }

        if (!storedOpen) {
            return;
        }

        const closeOnEscape = (event: KeyboardEvent) => {
            // A popover inside the panel takes its own Esc first.
            if (event.key === 'Escape' && !event.defaultPrevented) {
                useChatStore.getState().setOpen(false);
            }
        };

        document.addEventListener('keydown', closeOnEscape);

        return () => document.removeEventListener('keydown', closeOnEscape);
    }, [storedOpen]);

    const hidden = reducedMotion ? { opacity: 0 } : { opacity: 0, scale: 0.96 };

    return (
        <div className={cn('z-30', className)}>
            <AnimatePresence>
                {open && (
                    <motion.div
                        ref={panelRef}
                        id={PANEL_ID}
                        role="dialog"
                        aria-label="Voltis asistent"
                        tabIndex={-1}
                        initial={hidden}
                        animate={{
                            opacity: 1,
                            scale: 1,
                            transition: {
                                duration: OPEN_SECONDS,
                                ease: EASE_OUT,
                            },
                        }}
                        exit={{
                            ...hidden,
                            transition: {
                                duration: CLOSE_SECONDS,
                                ease: EASE_OUT,
                            },
                        }}
                        className="absolute right-0 bottom-[calc(100%+12px)] h-[min(560px,calc(100svh-10.5rem))] w-[min(420px,calc(100vw-2.5rem))] origin-bottom-right overflow-hidden rounded-xl bg-card text-card-foreground shadow-lg outline-none"
                    >
                        <Suspense fallback={null}>
                            <ChatPanel variant="hero" />
                        </Suspense>
                    </motion.div>
                )}
            </AnimatePresence>
            <button
                ref={buttonRef}
                type="button"
                aria-label="Pitaj Voltis"
                aria-expanded={open}
                aria-controls={PANEL_ID}
                onClick={() => useChatStore.getState().setOpen(!open)}
                onPointerEnter={() => void loadChatPanel()}
                onFocus={() => void loadChatPanel()}
                className={cn(
                    'flex size-12 cursor-pointer items-center justify-center gap-3 rounded-full border border-white/20 bg-ink-900/75 text-[15px] font-semibold text-sun-400 shadow-md backdrop-blur-md transition-colors duration-(--duration-fast) hover:bg-ink-800/90 lg:size-14 lg:w-auto lg:justify-start lg:border-0 lg:bg-white lg:pr-6 lg:pl-2 lg:text-ink-950 lg:shadow-lg lg:backdrop-blur-none lg:hover:bg-ink-50',
                    focusRingClass('dark'),
                )}
            >
                <span className="grid size-10 shrink-0 place-items-center rounded-full lg:bg-ink-950 lg:text-sun-500">
                    <MessageCircle aria-hidden="true" className="size-5" />
                </span>
                <span className="max-lg:hidden">Pitaj Voltis</span>
            </button>
        </div>
    );
}
