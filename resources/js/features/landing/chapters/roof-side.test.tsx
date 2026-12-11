import { act, fireEvent, render, screen, within } from '@testing-library/react';
import type { MotionValue } from 'motion/react';
import { motionValue } from 'motion/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ShowcaseState } from '../data/use-showcase';
import { chapterMid } from '../lib/chapters';
import { useRoofSide } from '../lib/roof-side';
import { StoryContext } from '../story/story-context';
import { RoofSide } from './roof-side';

const showcase = fixture as unknown as ShowcaseResponse;

function story(state: ShowcaseState, progress: MotionValue<number>) {
    return (
        <StoryContext value={{ mode: 'scene', progress, showcase: state }}>
            <RoofSide id={3} />
        </StoryContext>
    );
}

function renderChapter(
    state: ShowcaseState,
    progress = motionValue(chapterMid(3)),
) {
    return render(story(state, progress));
}

const radio = (name: string) => screen.getByRole('radio', { name });

beforeEach(() => {
    vi.useFakeTimers();
    useRoofSide.getState().reset();
});

afterEach(() => {
    vi.useRealTimers();
});

describe('RoofSide', () => {
    it('is a radio group that changes side with arrow keys', () => {
        const { container } = renderChapter(
            { status: 'ready', data: showcase },
            motionValue(0.3),
        );

        const group = screen.getByRole('radiogroup', { name: 'Strana krova' });

        expect(within(group).getAllByRole('radio')).toHaveLength(4);
        expect(radio('Jug')).toBeChecked();

        fireEvent.keyDown(radio('Jug'), { key: 'ArrowRight' });

        expect(radio('Jugoistok')).toBeChecked();
        expect(radio('Jugoistok')).toHaveFocus();
        expect(
            container.querySelector('[aria-live="polite"]'),
        ).toHaveTextContent('95 %');

        const bars = within(
            screen.getByRole('list', { name: 'Struja po strani krova' }),
        ).getAllByRole('listitem');

        expect(bars.map((bar) => bar.textContent)).toEqual([
            'Jug100 %',
            'Jugoistok95 %',
            'Istok80 %',
            'Sjever55 %',
        ]);
    });

    it('shows a skeleton while loading and a message without numbers on error', () => {
        const progress = motionValue(chapterMid(3));
        const { container, rerender } = renderChapter(
            { status: 'loading' },
            progress,
        );

        expect(
            container.querySelector('[data-slot="skeleton"]'),
        ).not.toBeNull();
        expect(container.textContent).not.toMatch(/\d+ %/);

        const retry = vi.fn();
        rerender(story({ status: 'error', retry }, progress));

        expect(
            screen.getByText('Podaci trenutno nijesu dostupni.'),
        ).toBeInTheDocument();
        expect(container.textContent).not.toMatch(/\d+ %/);

        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));

        expect(retry).toHaveBeenCalledOnce();

        fireEvent.click(radio('Istok'));

        expect(radio('Istok')).toBeChecked();
    });

    it('turns with the scroll, not with time, and keeps the visitor turn', () => {
        const at = (t: number) => 0.28 + 0.16 * t;
        const progress = motionValue(at(0.1));
        renderChapter({ status: 'ready', data: showcase }, progress);

        act(() => {
            vi.advanceTimersByTime(10_000);
        });

        expect(radio('Jug')).toBeChecked();

        act(() => {
            progress.set(at(0.36));
        });

        expect(radio('Jugoistok')).toBeChecked();

        act(() => {
            progress.set(at(0.62));
        });

        expect(radio('Istok')).toBeChecked();

        act(() => {
            progress.set(at(0.95));
        });

        expect(radio('Sjever')).toBeChecked();

        act(() => {
            progress.set(at(0.36));
        });

        expect(radio('Jugoistok')).toBeChecked();

        vi.spyOn(window, 'matchMedia').mockReturnValue({
            matches: true,
        } as MediaQueryList);
        fireEvent.click(radio('Jug'));
        vi.restoreAllMocks();

        expect(radio('Jug')).toBeChecked();

        act(() => {
            progress.set(at(0.62));
        });

        expect(radio('Jugoistok')).toBeChecked();
    });

    it('cites the source table under the bars', () => {
        const data = structuredClone(showcase);
        const table = data.sources['param:orientation_yield_south_30'];
        table.date = '2026-11-26';
        renderChapter({ status: 'ready', data });

        expect(screen.getByText(/^Izvor:/)).toHaveTextContent(
            `Izvor: ${table.label} · 26.11.2026.`,
        );
    });
});
