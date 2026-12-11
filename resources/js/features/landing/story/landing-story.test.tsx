import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import type { Root } from 'react-dom/client';
import { hydrateRoot } from 'react-dom/client';
import { renderToString } from 'react-dom/server';
import fixture from '@/fixtures/showcase.json';
import { apiGet } from '@/lib/api';
import { useChatStore } from '@/stores/chat';
import { detectRenderMode } from '../lib/render-mode';
import { LandingStory } from './landing-story';

const canvases = vi.hoisted(() => ({
    scene: vi.fn(() => null),
    montenegro: vi.fn(() => null),
}));

// jsdom has no WebGL: the lazy canvases never render in tests.
vi.mock('../scene/scene-canvas', () => ({ default: canvases.scene }));
vi.mock('../montenegro/montenegro-canvas', () => ({
    default: canvases.montenegro,
}));
vi.mock('@/lib/api', () => ({ apiGet: vi.fn() }));
vi.mock('../lib/render-mode', () => ({
    detectRenderMode: vi.fn(),
    probeEnvironment: vi.fn(() => ({ reducedMotion: false, webgl: true })),
}));

/** jsdom has no layout: give the story the size of a 900 px viewport. */
function layOutStory(container: HTMLElement): void {
    const story = container.querySelector<HTMLElement>('[data-story]');

    if (story === null) {
        throw new Error('The scroll story is not rendered.');
    }

    Object.defineProperty(story, 'offsetTop', { value: 900 });
    Object.defineProperty(story, 'offsetHeight', { value: 6300 });
    window.innerHeight = 900;
}

function renderStory(): HTMLElement {
    const { container } = render(<LandingStory />);

    if (container.querySelector('[data-story]') !== null) {
        layOutStory(container);
    }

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
    canvases.scene.mockClear();
    canvases.montenegro.mockClear();
    vi.mocked(apiGet).mockReset().mockResolvedValue(fixture);
    vi.mocked(detectRenderMode).mockReset().mockReturnValue('scene');
    window.scrollTo = vi.fn();
});

afterEach(() => {
    vi.restoreAllMocks();
});

describe('LandingStory', () => {
    it('renders one h1 and six h2 in chapter order', () => {
        const container = renderStory();

        const h1 = screen.getAllByRole('heading', { level: 1 });
        const h2 = screen.getAllByRole('heading', { level: 2 });

        expect(h1).toHaveLength(1);
        expect(h1[0]).toHaveTextContent('Koliko struje može dati tvoj krov?');
        expect(h2).toHaveLength(6);
        expect(h2[0]).toHaveTextContent('Svaki krov ima svoje sunce');
        expect(h2[5]).toHaveTextContent('Pronađi svoj krov');
        expect(h2.map((heading) => heading.textContent)).toEqual([
            'Svaki krov ima svoje sunce',
            'Na koju stranu gleda tvoj krov?',
            'Što ne potrošiš, mreža ti vrati',
            'Očekivano, izmjereno, stvarno',
            'Manje CO2, bez papirologije',
            'Pronađi svoj krov',
        ]);

        const sections = [
            ...container.querySelectorAll<HTMLElement>('section[data-chapter]'),
        ];

        expect(sections.map((section) => section.dataset.chapter)).toEqual([
            '1',
            '2',
            '3',
            '4',
            '5',
            '6',
            '7',
        ]);
        expect(within(sections[0]).getByRole('heading')).toBe(h1[0]);
        sections.slice(1).forEach((section, index) => {
            expect(within(section).getByRole('heading')).toBe(h2[index]);
        });
    });

    it('pins the story and names every chapter by its heading', () => {
        const container = renderStory();

        expect(
            container.querySelector('[data-story] > [data-story-pinned]'),
        ).not.toBeNull();

        for (let id = 1; id <= 7; id += 1) {
            const section = chapter(container, id);
            const heading = within(section).getByRole('heading');

            expect(heading.id).not.toBe('');
            expect(section).toHaveAttribute('aria-labelledby', heading.id);
        }
    });

    it('scrolls to a chapter from the nav', () => {
        renderStory();

        fireEvent.click(
            screen.getByRole('button', { name: 'Poglavlje 3: Strana krova' }),
        );

        expect(window.scrollTo).toHaveBeenCalledTimes(1);
        expect(window.scrollTo).toHaveBeenLastCalledWith({
            top: 2412,
            behavior: 'smooth',
        });

        vi.spyOn(window, 'matchMedia').mockImplementation((query) => ({
            matches: query === '(prefers-reduced-motion: reduce)',
            media: query,
            onchange: null,
            addListener: () => {},
            removeListener: () => {},
            addEventListener: () => {},
            removeEventListener: () => {},
            dispatchEvent: () => false,
        }));

        fireEvent.click(
            screen.getByRole('button', { name: 'Poglavlje 3: Strana krova' }),
        );

        expect(window.scrollTo).toHaveBeenLastCalledWith({
            top: 2412,
            behavior: 'auto',
        });
    });

    it('has a nav button for every chapter and marks the current one', () => {
        renderStory();

        const names = [
            'Poglavlje 1: Zora',
            'Poglavlje 2: Sunce i sjenke',
            'Poglavlje 3: Strana krova',
            'Poglavlje 4: Paneli i tok energije',
            'Poglavlje 5: Realno vrijeme',
            'Poglavlje 6: Zelena agenda',
            'Poglavlje 7: Pronađi svoj krov',
        ];
        const nav = screen.getByRole('navigation', { name: 'Poglavlja' });
        const buttons = within(nav).getAllByRole('button');

        expect(
            buttons.map((button) => button.getAttribute('aria-label')),
        ).toEqual(names);
        expect(buttons[0]).toHaveAttribute('aria-current', 'step');
        buttons.slice(1).forEach((button) => {
            expect(button).not.toHaveAttribute('aria-current');
        });
        expect(screen.getByText('01 / 07 · ZORA')).toBeInTheDocument();
    });

    it('scrolls to an off-screen chapter when keyboard focus enters it', () => {
        const container = renderStory();

        act(() => {
            screen.getByRole('link', { name: 'Otvori mapu' }).focus();
        });

        expect(window.scrollTo).toHaveBeenCalledTimes(1);
        expect(window.scrollTo).toHaveBeenLastCalledWith(
            expect.objectContaining({ top: 5652 }),
        );

        // Chapter 1 is on screen at the top of the story: focus stays put.
        act(() => {
            within(chapter(container, 1))
                .getByRole('link', { name: 'Procijeni krov na mapi' })
                .focus();
        });

        expect(window.scrollTo).toHaveBeenCalledTimes(1);
    });

    it('links skip and map buttons to /mapa', () => {
        renderStory();

        expect(
            screen.getByRole('link', { name: 'Preskoči priču' }),
        ).toHaveAttribute('href', '/mapa');
        expect(
            screen.getByRole('link', { name: 'Procijeni krov na mapi' }),
        ).toHaveAttribute('href', '/mapa');
        expect(
            screen.getByRole('link', { name: 'Otvori mapu' }),
        ).toHaveAttribute('href', '/mapa');
    });

    it('opens the hero chat from the floating button and from chapter buttons', async () => {
        const container = renderStory();
        const launcher = screen.getByRole('button', { name: 'Pitaj Voltis' });

        expect(launcher).toHaveAttribute('aria-expanded', 'false');
        expect(container.querySelector('[data-slot="chat-panel"]')).toBeNull();

        fireEvent.click(launcher);

        expect(useChatStore.getState().open).toBe(true);
        expect(launcher).toHaveAttribute('aria-expanded', 'true');
        await waitFor(() => {
            expect(
                container.querySelector('[data-slot="chat-panel"]'),
            ).toHaveAttribute('data-variant', 'hero');
        });

        fireEvent.keyDown(document.body, { key: 'Escape' });

        expect(useChatStore.getState().open).toBe(false);
        await waitFor(() => {
            expect(
                container.querySelector('[data-slot="chat-panel"]'),
            ).toBeNull();
        });

        fireEvent.click(
            within(chapter(container, 1)).getByRole('button', {
                name: 'Pitaj Voltis asistenta',
            }),
        );

        expect(useChatStore.getState().open).toBe(true);

        fireEvent.click(launcher);

        expect(useChatStore.getState().open).toBe(false);

        fireEvent.click(
            within(chapter(container, 7)).getByRole('button', {
                name: 'Pitaj Voltis asistenta',
            }),
        );

        expect(useChatStore.getState().open).toBe(true);
    });

    it('loads the scene canvas only after the first scroll or an idle moment', async () => {
        renderStory();

        expect(canvases.scene).not.toHaveBeenCalled();

        fireEvent.scroll(window);

        await waitFor(() => {
            expect(canvases.scene).toHaveBeenCalled();
        });
    });

    it('asks for the showcase once and names no limit before it arrives', async () => {
        let resolve: (value: unknown) => void = () => {};

        vi.mocked(apiGet).mockReturnValue(
            new Promise((done) => {
                resolve = done;
            }),
        );

        const container = renderStory();

        expect(apiGet).toHaveBeenCalledTimes(1);
        expect(apiGet).toHaveBeenCalledWith('/api/public/showcase');
        expect(chapter(container, 6)).not.toHaveTextContent('Za sisteme do');
        expect(chapter(container, 6)).not.toHaveTextContent('kW');

        await act(async () => {
            resolve(fixture);
            await Promise.resolve();
        });

        expect(chapter(container, 6)).toHaveTextContent(
            `Za sisteme do ${fixture.facts.simplified_max_kw.value} kW`,
        );
        expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('renders the server markup on the first client render, then picks the mode', async () => {
        // The server has no window: it renders the stacked story.
        const html = renderToString(<LandingStory />);

        expect(html).toContain('data-story-static');
        expect(html).not.toContain('data-story-pinned');
        expect(detectRenderMode).not.toHaveBeenCalled();

        // A chat left open in this tab is restored only after hydration.
        useChatStore.setState({ open: true });

        const host = document.createElement('div');
        const errors: unknown[] = [];

        host.innerHTML = html;
        document.body.append(host);

        let root: Root | undefined;

        await act(async () => {
            root = hydrateRoot(host, <LandingStory />, {
                onRecoverableError: (error) => errors.push(error),
            });
        });

        expect(errors).toEqual([]);
        expect(
            host.querySelector('[data-story] > [data-story-pinned]'),
        ).not.toBeNull();
        expect(host.querySelector('[data-story-static]')).toBeNull();
        await waitFor(() => {
            expect(
                host.querySelector('[data-slot="chat-panel"]'),
            ).toHaveAttribute('data-variant', 'hero');
        });

        act(() => root?.unmount());
        host.remove();
    });

    it('renders all chapters stacked without a canvas in static mode', async () => {
        vi.mocked(detectRenderMode).mockReturnValue('static');

        const container = renderStory();

        expect(container.querySelectorAll('section')).toHaveLength(7);
        expect(container.querySelector('[data-story-pinned]')).toBeNull();
        expect(screen.getAllByRole('heading', { level: 1 })).toHaveLength(1);
        expect(screen.getAllByRole('heading', { level: 2 })).toHaveLength(6);
        expect(
            screen.getByRole('link', { name: 'Preskoči priču' }),
        ).toHaveAttribute('href', '/mapa');

        fireEvent.scroll(window);
        await act(async () => {
            await new Promise((done) => setTimeout(done, 20));
        });

        expect(canvases.scene).not.toHaveBeenCalled();
        expect(canvases.montenegro).not.toHaveBeenCalled();

        fireEvent.click(screen.getByRole('button', { name: 'Pitaj Voltis' }));

        expect(useChatStore.getState().open).toBe(true);
    });
});
