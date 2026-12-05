type ChatPanelProps = {
    /** `hero` on the landing, `sidebar` next to the map. */
    variant: 'hero' | 'sidebar';
};

/**
 * The guided conversation (SPEC §12.3). An empty shell here; the `chat`
 * stream fills it.
 */
export function ChatPanel({ variant }: ChatPanelProps) {
    return (
        <div
            data-slot="chat-panel"
            data-variant={variant}
            className="flex h-full min-h-0 flex-col"
        />
    );
}
