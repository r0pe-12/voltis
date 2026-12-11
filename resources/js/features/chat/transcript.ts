/**
 * The only place that knows how the conversation sits in `useChatStore`
 * (`ChatMessage`, `step`, `context`, kept in `sessionStorage`).
 */

import { useChatStore } from '@/stores/chat';
import type { ChatMessage } from '@/stores/chat';
import { initialSnapshot } from './machine';
import { isChatPhase } from './progress';
import type {
    ChatContext,
    ChatEntry,
    ChatSnapshot,
    ChatSurface,
    ChatWidget,
} from './types';

const WIDGET_KINDS: readonly string[] = ['roof', 'result'];

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function isReply(value: unknown): value is { value: string; label: string } {
    return (
        isRecord(value) &&
        typeof value.value === 'string' &&
        typeof value.label === 'string'
    );
}

export function toStoreMessage(entry: ChatEntry): ChatMessage {
    return {
        id: entry.id,
        role: entry.role,
        text: entry.text,
        widget: entry.widget,
        replies: entry.replies,
        chosen: entry.chosen,
    };
}

/** The entry of a stored message; null for an unknown widget or a broken shape. */
export function fromStoreMessage(message: ChatMessage): ChatEntry | null {
    const raw: unknown = message;

    if (
        !isRecord(raw) ||
        typeof raw.id !== 'string' ||
        (raw.role !== 'bot' && raw.role !== 'user') ||
        typeof raw.text !== 'string' ||
        !Array.isArray(raw.replies) ||
        !raw.replies.every(isReply) ||
        (raw.chosen !== null && typeof raw.chosen !== 'string')
    ) {
        return null;
    }

    const { widget } = raw;

    if (
        widget !== null &&
        !(
            isRecord(widget) &&
            typeof widget.kind === 'string' &&
            WIDGET_KINDS.includes(widget.kind) &&
            isRecord(widget.data)
        )
    ) {
        return null;
    }

    return {
        id: raw.id,
        role: raw.role,
        text: raw.text,
        widget: widget as ChatWidget | null,
        replies: raw.replies.map(({ value, label }) => ({ value, label })),
        chosen: raw.chosen,
    };
}

function isChatContext(value: unknown): value is ChatContext {
    return (
        isRecord(value) &&
        value.v === 1 &&
        (value.surface === 'hero' || value.surface === 'sidebar') &&
        typeof value.seq === 'number'
    );
}

/** The stored conversation; a broken or old one starts over. */
export function readSnapshot(
    state: {
        messages: ChatMessage[];
        step: string;
        context: Record<string, unknown>;
    },
    surface: ChatSurface,
): ChatSnapshot {
    const { step, context } = state;
    const messages: unknown = state.messages;

    if (
        !isChatPhase(step) ||
        !isChatContext(context) ||
        !Array.isArray(messages)
    ) {
        return initialSnapshot(surface);
    }

    const entries = (messages as ChatMessage[]).map(fromStoreMessage);

    if (entries.some((entry) => entry === null)) {
        return initialSnapshot(surface);
    }

    return { phase: step, context, entries: entries as ChatEntry[] };
}

export function writeSnapshot(snapshot: ChatSnapshot): void {
    useChatStore.setState({
        messages: snapshot.entries.map(toStoreMessage),
        step: snapshot.phase,
        context: snapshot.context,
    });
}
