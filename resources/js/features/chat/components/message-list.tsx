import { useEffect, useRef } from 'react';
import { CHAT_COPY } from '../copy';
import type { ChatReply } from '../copy';
import type { ChatEntry } from '../types';
import { MessageBubble } from './message-bubble';
import { QuickReplies } from './quick-replies';
import { ResultCard } from './result-card';
import { RoofCard } from './roof-card';
import { TypingDots } from './typing-dots';

function sameReplies(a: ChatReply[], b: ChatReply[]): boolean {
    return (
        a.length === b.length &&
        a.every((reply, index) => reply.value === b[index]?.value)
    );
}

export function MessageList({
    entries,
    visible,
    typing,
    activeReplies,
    onPick,
}: {
    entries: ChatEntry[];
    visible: number;
    typing: boolean;
    activeReplies: ChatReply[];
    onPick: (value: string) => void;
}) {
    const endRef = useRef<HTMLDivElement>(null);
    const shown = entries.slice(0, visible);

    useEffect(() => {
        endRef.current?.scrollIntoView({ block: 'end' });
    }, [visible, typing]);

    return (
        <div
            role="log"
            aria-live="polite"
            aria-label={CHAT_COPY.composer.log}
            className="min-h-0 flex-1 overflow-y-auto overscroll-contain px-4 py-4"
        >
            <div className="flex flex-col gap-4">
                {shown.map((entry, index) => {
                    const last = index === entries.length - 1;

                    return (
                        <MessageBubble key={entry.id} entry={entry}>
                            {entry.widget?.kind === 'roof' && (
                                <RoofCard data={entry.widget.data} />
                            )}
                            {entry.widget?.kind === 'result' && (
                                <ResultCard data={entry.widget.data} />
                            )}
                            {entry.replies.length > 0 && (
                                <QuickReplies
                                    replies={entry.replies}
                                    chosen={entry.chosen}
                                    active={
                                        last &&
                                        sameReplies(
                                            activeReplies,
                                            entry.replies,
                                        )
                                    }
                                    onPick={onPick}
                                />
                            )}
                        </MessageBubble>
                    );
                })}
                {typing && <TypingDots />}
                <div ref={endRef} />
            </div>
        </div>
    );
}
