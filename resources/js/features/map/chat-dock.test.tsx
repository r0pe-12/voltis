import { fireEvent, render, screen, within } from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { ChatPanel } from '@/components/chat-panel';
import { useChatStore } from '@/stores/chat';
import { ChatDock } from './chat-dock';

vi.mock('@/components/chat-panel', async () => {
    const { createElement } = await import('react');

    return {
        ChatPanel: vi.fn(({ variant }: { variant: 'hero' | 'sidebar' }) =>
            createElement('div', {
                'data-testid': 'chat-panel',
                'data-variant': variant,
            }),
        ),
    };
});

beforeEach(() => {
    useChatStore.setState({ open: false });
    vi.mocked(ChatPanel).mockClear();
});

afterEach(() => {
    useChatStore.setState({ open: false });
});

describe('ChatDock', () => {
    it('opens the chat from the floating button', () => {
        render(<ChatDock isMobile={false} />);

        fireEvent.click(screen.getByRole('button', { name: 'Pitaj Voltis' }));

        expect(useChatStore.getState().open).toBe(true);
    });

    it('shows the chat in a sidebar while it is open', async () => {
        useChatStore.setState({ open: true });

        render(<ChatDock isMobile={false} />);

        const aside = screen.getByRole('complementary', {
            name: 'Voltis asistent',
        });

        // The panel is a lazy chunk: it shows once loaded.
        expect(
            await within(aside).findByTestId('chat-panel'),
        ).toBeInTheDocument();
        expect(vi.mocked(ChatPanel).mock.lastCall?.[0]).toEqual({
            variant: 'sidebar',
        });
        expect(
            screen.queryByRole('button', { name: 'Pitaj Voltis' }),
        ).not.toBeInTheDocument();
    });
});
