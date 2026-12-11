import { ChatPanelView } from '@/features/chat';

type ChatPanelProps = {
    /** `hero` on the landing, `sidebar` next to the map. */
    variant: 'hero' | 'sidebar';
};

/** The guided conversation (SPEC §12.3), in both layouts. */
export function ChatPanel({ variant }: ChatPanelProps) {
    return <ChatPanelView variant={variant} />;
}
