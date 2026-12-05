import { create } from 'zustand';
import { createJSONStorage, persist } from 'zustand/middleware';

export type ChatMessage = {
    id: string;
    role: 'bot' | 'user';
    text: string;
    widget: { kind: string; data: unknown } | null;
    replies: { value: string; label: string }[];
    chosen: string | null;
};

type ChatData = {
    messages: ChatMessage[];
    step: string;
    open: boolean;
    context: Record<string, unknown>;
};

export type ChatState = ChatData & {
    push(message: ChatMessage): void;
    setStep(step: string): void;
    setOpen(open: boolean): void;
    /** Shallow merge into `context`. */
    setContext(patch: Record<string, unknown>): void;
    /** Back to the start: no messages, step `start`, closed, empty context. */
    reset(): void;
};

function initialChatData(): ChatData {
    return { messages: [], step: 'start', open: false, context: {} };
}

/**
 * The guided conversation. It lives in `sessionStorage` (`voltis-chat`),
 * so it survives the landing → `/mapa` hand-off and a reload of the tab.
 */
export const useChatStore = create<ChatState>()(
    persist(
        (set) => ({
            ...initialChatData(),
            push: (message) =>
                set((state) => ({ messages: [...state.messages, message] })),
            setStep: (step) => set({ step }),
            setOpen: (open) => set({ open }),
            setContext: (patch) =>
                set((state) => ({ context: { ...state.context, ...patch } })),
            reset: () => set(initialChatData()),
        }),
        {
            name: 'voltis-chat',
            storage: createJSONStorage(() => sessionStorage),
            partialize: ({ messages, step, open, context }): ChatData => ({
                messages,
                step,
                open,
                context,
            }),
        },
    ),
);
