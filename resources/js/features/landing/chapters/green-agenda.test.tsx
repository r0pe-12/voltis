import { act, render, screen, within } from '@testing-library/react';
import { motionValue } from 'motion/react';
import { describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import { formatNumber } from '@/lib/format';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ShowcaseState } from '../data/use-showcase';
import { chapterMid, CHAPTERS } from '../lib/chapters';
import { factorText } from '../lib/green-agenda';
import { StoryContext } from '../story/story-context';
import { GreenAgenda } from './green-agenda';

const showcase = fixture as unknown as ShowcaseResponse;

const { start, end } = CHAPTERS[5];

/** Story progress at local progress `t` of chapter 6. */
const at = (t: number) => start + t * (end - start);

function renderChapter(state: ShowcaseState, progress = chapterMid(6)) {
    const p = motionValue(progress);
    const view = render(
        <StoryContext value={{ mode: 'scene', progress: p, showcase: state }}>
            <GreenAgenda id={6} />
        </StoryContext>,
    );

    return { ...view, progress: p };
}

const co2Card = () => screen.getByRole('group', { name: 'Ušteda CO₂' });

describe('GreenAgenda', () => {
    it('shows yearly CO2 for the example roof with its source', () => {
        renderChapter({ status: 'ready', data: showcase });

        expect(
            screen.getByText(
                `${formatNumber(showcase.yearly.co2_kg_year.value!)} kg`,
            ),
        ).toBeInTheDocument();
        expect(screen.getByText('manje CO₂ godišnje')).toBeInTheDocument();
        expect(screen.getByText('sistem od 3,9 kW')).toBeInTheDocument();
        expect(
            co2Card().querySelector('[data-src="param:emission_factor_ifi"]'),
        ).not.toBeNull();
        expect(screen.queryByText(/nepotvrđeno/)).toBeNull();
    });

    it('falls back to the factor and to unconfirmed', () => {
        const yearlyKg = formatNumber(showcase.yearly.co2_kg_year.value!);
        const { unmount } = renderChapter({
            status: 'ready',
            data: {
                ...showcase,
                yearly: {
                    ...showcase.yearly,
                    co2_kg_year: {
                        ...showcase.yearly.co2_kg_year,
                        value: null,
                    },
                },
            },
        });

        expect(
            screen.getByText(
                `${factorText(showcase.facts.emission_factor.value!)} kg CO₂ manje za svaki kWh sa krova`,
            ),
        ).toBeInTheDocument();
        expect(co2Card().textContent).not.toContain(yearlyKg);
        unmount();

        renderChapter({
            status: 'ready',
            data: {
                ...showcase,
                facts: {
                    ...showcase.facts,
                    emission_factor: {
                        ...showcase.facts.emission_factor,
                        value: null,
                    },
                },
            },
        });

        expect(within(co2Card()).getByText('nepotvrđeno')).toBeInTheDocument();
        expect(co2Card().textContent).not.toMatch(/\d/);
    });

    it('reads limits from parameters', () => {
        const { progress } = renderChapter(
            { status: 'ready', data: showcase },
            at(0.45),
        );

        expect(screen.getByText(/Za sisteme do 16 kW/)).toBeInTheDocument();
        const deadline = screen.getByText('CEDIS odlučuje u roku od 30 dana');
        expect(
            deadline.parentElement?.querySelector(
                '[data-src="param:cedis_decision_days"]',
            ),
        ).not.toBeNull();

        const cedis = screen.getByRole('group', { name: 'Paket za CEDIS' });
        expect(
            within(cedis).getByRole('button', { name: /^Izvor: CEDIS/ }),
        ).toHaveAttribute('data-src', 'law:153-dev');
        expect(within(cedis).getByText('153-DEV v1')).toBeInTheDocument();

        const papers = within(cedis).getAllByRole('listitem');
        const statuses = () =>
            papers.map((row) => row.lastElementChild?.textContent);
        expect(statuses()).toEqual(['popunjeno', 'popunjava se…', 'čeka']);

        act(() => progress.set(at(0.2)));
        expect(statuses()).toEqual(['čeka', 'čeka', 'čeka']);

        act(() => progress.set(at(0.85)));
        expect(statuses()).toEqual(['popunjeno', 'popunjeno', 'popunjeno']);
    });
});
