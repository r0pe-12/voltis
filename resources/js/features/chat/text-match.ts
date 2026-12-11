import { REPLY_ALIASES } from './copy';
import type { ChatReply, StaticReplyValue } from './copy';

const LETTERS: Record<string, string> = {
    č: 'c',
    ć: 'c',
    š: 's',
    ž: 'z',
    đ: 'dj',
};

/** The shortest typed start of a label that still picks it. */
const MIN_PREFIX = 3;

/**
 * Lower case, Montenegrin letters without marks (`đ` → `dj`), anything but
 * letters, digits and spaces as a space, single spaces, trimmed.
 */
export function foldText(text: string): string {
    return text
        .toLocaleLowerCase('sr-Latn-ME')
        .replace(/[čćšžđ]/g, (letter) => LETTERS[letter] ?? letter)
        .normalize('NFD')
        .replace(/\p{M}/gu, '')
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .replace(/\s+/g, ' ')
        .trim();
}

function aliasesOf(reply: ChatReply): string[] {
    return REPLY_ALIASES[reply.value as StaticReplyValue] ?? [];
}

/**
 * The reply typed text stands for. `exact`: only the whole label. `loose`:
 * also a synonym, then the one label that starts with the text (3+ letters).
 */
export function matchReply(
    text: string,
    replies: ChatReply[],
    mode: 'exact' | 'loose',
): ChatReply | null {
    const folded = foldText(text);

    if (folded === '') {
        return null;
    }

    const exact = replies.find((reply) => foldText(reply.label) === folded);

    if (exact !== undefined || mode === 'exact') {
        return exact ?? null;
    }

    const alias = replies.find((reply) => aliasesOf(reply).includes(folded));

    if (alias !== undefined) {
        return alias;
    }

    if (folded.length < MIN_PREFIX) {
        return null;
    }

    const starts = replies.filter((reply) =>
        foldText(reply.label).startsWith(folded),
    );

    return starts.length === 1 ? starts[0] : null;
}
