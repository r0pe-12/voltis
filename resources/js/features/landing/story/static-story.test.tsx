import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import { useChatStore } from '@/stores/chat';
import type { ShowcaseResponse } from '@/types/contracts';
import { useRoofSide } from '../lib/roof-side';
import { StaticStory } from './static-story';

const showcase = fixture as unknown as ShowcaseResponse;

function renderStatic(): HTMLElement {
    const { container } = render(
        <StaticStory showcase={{ status: 'ready', data: showcase }} />,
    );

    return container;
}

function chapter(container: HTMLElement, id: number): HTMLElement {
    const section = container.querySelector<HTMLElement>(
        `section[data-chapter="${id}"]`,
    );

    if (section === null) {
        throw new Error(`Chapter ${id} is not rendered.`);
    }

    return section;
}

beforeEach(() => {
    useChatStore.getState().reset();
    useRoofSide.getState().reset();
});

describe('StaticStory', () => {
    it('renders seven sections with images and working text', () => {
        const container = renderStatic();

        expect(container.querySelectorAll('section')).toHaveLength(7);
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6);

        const pictures = container.querySelectorAll('picture');
        expect(pictures).toHaveLength(7);

        pictures.forEach((picture) => {
            expect(picture.querySelector('img[width][height]')).not.toBeNull();
        });

        expect(pictures[0].querySelector('img')).not.toHaveAttribute(
            'loading',
            'lazy',
        );
    });

    it('switches the chapter 3 image and percent instantly', async () => {
        const container = renderStatic();
        const roof = chapter(container, 3);

        fireEvent.click(within(roof).getByRole('radio', { name: 'Istok' }));

        expect(
            roof.querySelector('picture img')?.getAttribute('src'),
        ).toContain('ch3-east');
        const live = roof.querySelector('[aria-live="polite"]');
        expect(live).toHaveTextContent('80 %');

        // The visible number is there on the next frame, without counting.
        await act(
            () =>
                new Promise((done) => requestAnimationFrame(() => done(null))),
        );
        expect(live?.nextElementSibling).toHaveTextContent('80 %');
    });

    it('keeps every button and link', () => {
        renderStatic();

        expect(
            screen.getByRole('link', { name: 'Procijeni krov na mapi' }),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: 'Otvori mapu' }),
        ).toBeInTheDocument();
        expect(
            screen.getAllByRole('button', { name: 'Pitaj Voltis asistenta' }),
        ).toHaveLength(2);
        expect(
            screen.getByRole('button', { name: 'Pitaj Voltis' }),
        ).toBeInTheDocument();
    });
});
