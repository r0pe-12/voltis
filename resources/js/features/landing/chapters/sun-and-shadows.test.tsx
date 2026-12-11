import { render, screen } from '@testing-library/react';
import { motionValue } from 'motion/react';
import { describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ShowcaseState } from '../data/use-showcase';
import { chapterMid } from '../lib/chapters';
import { StoryContext } from '../story/story-context';
import { SunAndShadows } from './sun-and-shadows';

const showcase = fixture as unknown as ShowcaseResponse;

function renderChapter(state: ShowcaseState) {
    return render(
        <StoryContext
            value={{
                mode: 'scene',
                progress: motionValue(chapterMid(2)),
                showcase: state,
            }}
        >
            <SunAndShadows id={2} />
        </StoryContext>,
    );
}

/** The list item a text of the chapter is in. */
function row(text: string | RegExp): HTMLElement {
    const item = screen.getByText(text).closest('li');

    if (item === null) {
        throw new Error(`No row for ${String(text)}.`);
    }

    return item;
}

describe('SunAndShadows', () => {
    it('lists the three inputs with their sources', () => {
        renderChapter({ status: 'ready', data: showcase });

        const hills = row('Brda i planine oko tebe');
        const neighbours = row('Susjedne zgrade');
        const weather = row('Sunce i oblaci po satima');

        expect(hills.querySelector('[data-src="pvgis"]')).not.toBeNull();
        expect(neighbours).toHaveTextContent(
            `u krugu od ${showcase.facts.neighbor_radius.value} m`,
        );
        expect(
            neighbours.querySelector('[data-src="overture"]'),
        ).not.toBeNull();
        expect(
            weather.querySelector('[data-src="open-meteo-forecast"]'),
        ).not.toBeNull();
    });

    it('shows a skeleton instead of the radius while loading', () => {
        renderChapter({ status: 'loading' });

        const neighbours = row('Susjedne zgrade');

        expect(
            neighbours.querySelector('[data-slot="skeleton"]'),
        ).not.toBeNull();
        expect(neighbours).not.toHaveTextContent('150');
    });
});
