import { fireEvent, render, screen, within } from '@testing-library/react';
import { motionValue } from 'motion/react';
import { describe, expect, it, vi } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ShowcaseState } from '../data/use-showcase';
import { chapterMid } from '../lib/chapters';
import { StoryContext } from '../story/story-context';
import { Realtime } from './realtime';

const showcase = fixture as unknown as ShowcaseResponse;

function renderChapter(state: ShowcaseState) {
    return render(
        <StoryContext
            value={{
                mode: 'scene',
                progress: motionValue(chapterMid(5)),
                showcase: state,
            }}
        >
            <Realtime id={5} />
        </StoryContext>,
    );
}

describe('Realtime', () => {
    it('titles the card with the roof and system size', () => {
        const { unmount } = renderChapter({ status: 'ready', data: showcase });

        expect(
            screen.getByText(
                'Podgorica, kod ugla Dositeja Obradovića i Aerodromske · sistem od 3,9 kW',
            ),
        ).toBeInTheDocument();
        expect(
            screen.getByText(
                'koliko struje dnevno, kWh · posljednjih 7 dana i sjutra',
            ),
        ).toBeInTheDocument();
        unmount();

        renderChapter({
            status: 'ready',
            data: { ...showcase, roof: { ...showcase.roof, label: null } },
        });

        expect(
            screen.getByText('Primjer krova · sistem od 3,9 kW'),
        ).toBeInTheDocument();
    });

    it('keeps the actual line in the legend only', () => {
        const { container } = renderChapter({
            status: 'ready',
            data: showcase,
        });

        expect(screen.getByText('stvarno (dodaješ ti)')).toBeInTheDocument();
        expect(container.querySelector('path[data-line="actual"]')).toBeNull();
        expect(
            container.querySelector('path[data-line="measured"]'),
        ).not.toBeNull();
    });

    it('shows a skeleton, then a message with retry on error', () => {
        const { container, unmount } = renderChapter({ status: 'loading' });

        expect(
            container.querySelector('[data-slot="skeleton"]'),
        ).not.toBeNull();
        unmount();

        const retry = vi.fn();
        const failed = renderChapter({ status: 'error', retry });

        expect(
            screen.getByText('Podaci trenutno nijesu dostupni.'),
        ).toBeInTheDocument();
        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));
        expect(retry).toHaveBeenCalledOnce();
        expect(failed.container.textContent).not.toMatch(/\d/);
    });

    it('marks a stale refresh', () => {
        const threeHoursAgo = new Date(
            Date.now() - 3 * 60 * 60 * 1000,
        ).toISOString();
        renderChapter({
            status: 'ready',
            data: {
                ...showcase,
                refreshed: {
                    forecast: threeHoursAgo,
                    satellite: threeHoursAgo,
                },
            },
        });

        expect(
            screen.getByText(/osvježeno/).closest('[data-stale]'),
        ).toHaveAttribute('data-stale', 'true');
    });

    it('cites each layer', () => {
        renderChapter({ status: 'ready', data: showcase });

        const list = screen.getByRole('list', { name: 'Izvori linija' });
        const layers: [string, string][] = [
            ['Očekivano', 'open-meteo-forecast'],
            ['Izmjereno', 'open-meteo-satellite'],
            ['Stvarno', 'user'],
        ];

        for (const [label, src] of layers) {
            const item = within(list).getByText(label).closest('li');

            expect(item?.querySelector(`[data-src="${src}"]`)).not.toBeNull();
        }
    });
});
