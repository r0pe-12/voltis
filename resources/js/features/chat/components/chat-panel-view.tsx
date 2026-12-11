import { useEffect, useMemo, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { cn } from '@/lib/utils';
import { useChatStore } from '@/stores/chat';
import { chatEngine } from '../engine';
import type { ChatEngine } from '../engine';
import { activeReplies } from '../machine';
import { ensureMapSync } from '../map-sync';
import { useChatReducedMotion } from '../motion';
import { readSnapshot } from '../transcript';
import type { ChatSurface } from '../types';
import { useRevealQueue } from '../use-reveal-queue';
import { ChatHeader } from './chat-header';
import { Composer } from './composer';
import { MessageList } from './message-list';

const DESKTOP = '(min-width: 768px)';

function close(): void {
    useChatStore.getState().setOpen(false);
}

/** The guided conversation in the landing hero or next to the map. */
export function ChatPanelView({
    variant,
    engine = chatEngine,
}: {
    variant: ChatSurface;
    engine?: Pick<ChatEngine, 'open' | 'dispatch'>;
}) {
    const messages = useChatStore((state) => state.messages);
    const step = useChatStore((state) => state.step);
    const context = useChatStore((state) => state.context);
    const snapshot = useMemo(
        () => readSnapshot({ messages, step, context }, variant),
        [messages, step, context, variant],
    );
    const reducedMotion = useChatReducedMotion();
    const { visible, typing } = useRevealQueue(snapshot.entries, reducedMotion);
    const [focusInput] = useState(() => window.matchMedia(DESKTOP).matches);
    const busy = snapshot.context.pending !== null;

    useEffect(() => {
        ensureMapSync(engine);
        engine.open(variant);
    }, [engine, variant]);

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
        if (event.key === 'Escape') {
            close();
        }
    }

    return (
        <div
            data-slot="chat-panel"
            data-variant={variant}
            onKeyDown={onKeyDown}
            className={cn(
                'flex min-h-0 flex-col overflow-hidden bg-card',
                variant === 'hero'
                    ? 'max-h-[min(640px,80svh)] w-[420px] max-w-[calc(100vw-2rem)] rounded-xl shadow-lg'
                    : 'h-full w-full max-md:rounded-t-xl',
            )}
        >
            <ChatHeader
                variant={variant}
                phase={snapshot.phase}
                onClose={close}
            />
            <MessageList
                entries={snapshot.entries}
                visible={visible}
                typing={typing || (busy && !reducedMotion)}
                activeReplies={activeReplies(snapshot)}
                onPick={(value) => engine.dispatch({ type: 'reply', value })}
            />
            <Composer
                variant={variant}
                phase={snapshot.phase}
                disabled={busy}
                autoFocus={focusInput}
                textKeyboard={
                    snapshot.context.consumptionKind === 'kwh_monthly'
                }
                onSend={(text) => engine.dispatch({ type: 'text', text })}
                onContinueMap={() =>
                    engine.dispatch({ type: 'reply', value: 'continue_map' })
                }
            />
        </div>
    );
}
