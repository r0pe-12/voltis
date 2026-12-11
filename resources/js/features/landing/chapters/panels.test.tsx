import { act, render, screen, within } from '@testing-library/react';
import { motionValue } from 'motion/react';
import { beforeEach, describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import { formatNumber } from '@/lib/format';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ShowcaseState } from '../data/use-showcase';
import { chapterMid } from '../lib/chapters';
import { usePanelTip } from '../lib/panel-flight';
import { StoryContext } from '../story/story-context';
import { Panels } from './panels';

const showcase = fixture as unknown as ShowcaseResponse;

function renderChapter(state: ShowcaseState) {
    return render(
        <StoryContext
            value={{
                mode: 'scene',
                progress: motionValue(chapterMid(4)),
                showcase: state,
            }}
        >
            <Panels id={4} />
        </StoryContext>,
    );
}

/** Opens the card of a panel, as the pointer over it or a tap does. */
function openPanel() {
    act(() => usePanelTip.getState().show(0));

    return screen.getByRole('group', { name: 'Panel' });
}

/** The row of the card a label is in. */
function row(card: HTMLElement, label: string): HTMLElement {
    const item = within(card).getByText(label).closest('li');

    if (item === null) {
        throw new Error(`No row for ${label}.`);
    }

    return item;
}

describe('Panels', () => {
    beforeEach(() => {
        usePanelTip.getState().hide();
    });

    it('shows panel facts with sources', () => {
        const { unmount } = renderChapter({ status: 'ready', data: showcase });
        const card = openPanel();
        const panels = row(card, 'Koliko panela staje na krov');
        const losses = row(card, 'Gubici u kablovima i pretvaraču');

        expect(panels).toHaveTextContent(
            `${formatNumber(showcase.facts.panel_wp_per_m2.value!)} Wp/m²`,
        );
        expect(
            panels.querySelector('[data-src="param:panel_wp_per_m2"]'),
        ).not.toBeNull();
        expect(panels).not.toHaveTextContent('nepotvrđeno');
        expect(losses).toHaveTextContent('14 %');
        expect(
            losses.querySelector('[data-src="param:system_loss"]'),
        ).not.toBeNull();
        expect(screen.queryByText(/PANEL · HOVER/)).toBeNull();

        unmount();
        act(() => usePanelTip.getState().hide());

        const unconfirmed: ShowcaseResponse = {
            ...showcase,
            facts: {
                ...showcase.facts,
                panel_wp_per_m2: {
                    ...showcase.facts.panel_wp_per_m2,
                    value: null,
                },
            },
            sources: {
                ...showcase.sources,
                'param:panel_wp_per_m2': {
                    ...showcase.sources['param:panel_wp_per_m2'],
                    needs_source: true,
                },
            },
        };
        renderChapter({ status: 'ready', data: unconfirmed });
        const pending = row(openPanel(), 'Koliko panela staje na krov');

        expect(pending).toHaveTextContent('nepotvrđeno');
        expect(pending).not.toHaveTextContent(/\d/);
    });

    it('renders the roof, house and grid nodes', () => {
        renderChapter({ status: 'ready', data: showcase });

        const nodes = within(
            screen.getByRole('list', { name: 'Tok struje' }),
        ).getAllByRole('listitem');

        expect(nodes.map((node) => node.textContent)).toEqual([
            'Krov · proizvodnja',
            'Kuća · potrošnja',
            'Mreža · višak',
        ]);
        expect(
            screen.getByText('Obračun je jednom godišnje, 1. aprila.'),
        ).toBeInTheDocument();
        expect(document.querySelector('[data-src="law:oie"]')).not.toBeNull();
    });
});
