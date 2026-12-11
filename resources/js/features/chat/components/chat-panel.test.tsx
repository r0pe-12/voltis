import {
    cleanup,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { ChatPanel } from '@/components/chat-panel';
import { apiPost } from '@/lib/api';
import { map, pack } from '@/routes';
import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';
import { resetChatWorld } from '../test-support/engine';
import { EMAPA_BUILDING, found } from '../test-support/fixtures';
import { setMedia } from '../test-support/media';
import { SHOWCASE_REQUEST, showcaseAssessment } from '../test-support/showcase';
import { writeSnapshot } from '../transcript';

vi.mock('@/lib/api', async (importOriginal) => {
    const actual = await importOriginal<typeof import('@/lib/api')>();
    const { geocode, parameters } = await import('@/routes/api');
    const { at } = await import('@/routes/api/buildings');
    const geocodeFixture = (await import('@/fixtures/geocode.json')).default;
    const buildingFixture = (await import('@/fixtures/buildings-at.emapa.json'))
        .default;
    const parametersFixture = (await import('@/fixtures/parameters.json'))
        .default;
    const { showcaseAssessment: assessment } =
        await import('../test-support/showcase');
    const answers: Record<string, unknown> = {
        [geocode.url()]: geocodeFixture,
        [at.url()]: buildingFixture,
        [parameters.url()]: parametersFixture,
    };

    return {
        ...actual,
        apiGet: vi.fn(async (path: string) => structuredClone(answers[path])),
        apiPost: vi.fn(async () => assessment()),
    };
});

const visit = vi.hoisted(() => vi.fn());

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    router: { visit },
}));

beforeEach(() => {
    resetChatWorld();
    vi.mocked(apiPost).mockClear();
    visit.mockClear();
    setMedia({ reducedMotion: true });
});

afterEach(() => {
    vi.restoreAllMocks();
});

const sendAddress = (text: string) => {
    const input = screen.getByPlaceholderText('Ulica i broj, mjesto');

    fireEvent.change(input, { target: { value: text } });
    fireEvent.submit(input.closest('form')!);
};

describe('ChatPanel', () => {
    it('greets on the landing and hands over to the map after the address', async () => {
        // On the landing the chat launcher opens the panel.
        useChatStore.getState().setOpen(true);
        render(<ChatPanel variant="hero" />);
        expect(
            screen.getByText('vođen razgovor · korak 1 od 6 · adresa'),
        ).toBeInTheDocument();
        expect(screen.getByText(/^Zdravo! Za dva minuta/)).toBeInTheDocument();
        expect(
            screen.getByText(
                'Odgovori dolaze iz proračuna i propisa, ne iz nagađanja.',
            ),
        ).toBeInTheDocument();
        sendAddress('Aerodromska 22 Podgorica');
        expect(
            screen.getByText('Aerodromska 22 Podgorica'),
        ).toBeInTheDocument();
        await waitFor(() => expect(visit).toHaveBeenCalledWith(map.url()));
        // The visit to /mapa keeps the panel open.
        expect(useChatStore.getState().open).toBe(true);
    });

    it('continues in the sidebar with the found roof', async () => {
        render(<ChatPanel variant="hero" />);
        sendAddress('Aerodromska 22');
        await waitFor(() =>
            expect(useChatStore.getState().step).toBe('roof_confirm'),
        );
        cleanup();
        render(<ChatPanel variant="sidebar" />);
        expect(screen.getByText('korak 2 od 6 · krov')).toBeInTheDocument();
        expect(
            screen.getByText(
                'Našao sam tu adresu i istakao najbližu zgradu na mapi (parcela 2090/144). Je li ovo tvoj krov?',
            ),
        ).toBeInTheDocument();
        expect(screen.getByText('159,93 m²')).toBeInTheDocument();
        fireEvent.click(
            screen.getByRole('button', { name: 'Da, to je moj krov' }),
        );
        expect(
            screen.getByText(/^Odlično\. Kakav je krov\?/),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('button', { name: /Da, to je moj krov/ }),
        ).toHaveAttribute('aria-pressed', 'true');
    });

    it('closes with the X and with Escape', () => {
        useChatStore.getState().setOpen(true);
        render(<ChatPanel variant="sidebar" />);
        fireEvent.click(
            screen.getByRole('button', { name: 'Zatvori razgovor' }),
        );
        expect(useChatStore.getState().open).toBe(false);
        useChatStore.getState().setOpen(true);
        fireEvent.keyDown(screen.getByRole('log'), { key: 'Escape' });
        expect(useChatStore.getState().open).toBe(false);
    });

    it('restores the conversation after a reload', () => {
        writeSnapshot(found().snapshot);
        render(<ChatPanel variant="sidebar" />);
        expect(
            screen.getAllByRole('button', { name: 'Nacrtaću krov' }),
        ).toHaveLength(1);
        expect(
            screen.queryByRole('status', { name: 'Voltis piše…' }),
        ).toBeNull();
        // The roof of the conversation is back on the empty map.
        expect(useMapStore.getState().selection).toEqual({
            kind: 'building',
            building: EMAPA_BUILDING,
        });
    });

    it('runs the whole conversation to the documents', async () => {
        writeSnapshot(found().snapshot);
        render(<ChatPanel variant="sidebar" />);

        for (const name of [
            'Da, to je moj krov',
            'Dvovodni',
            'Da, tako gleda',
            'Porodična kuća',
            'Trofazni',
        ]) {
            fireEvent.click(screen.getByRole('button', { name }));
        }

        const send = (text: string) => {
            fireEvent.change(screen.getByRole('textbox'), {
                target: { value: text },
            });
            fireEvent.submit(screen.getByRole('textbox').closest('form')!);
        };

        send('11');
        fireEvent.click(screen.getByRole('button', { name: 'Preskoči' }));
        fireEvent.click(
            await screen.findByRole('button', { name: 'Godišnje (kWh)' }),
        );
        send('5.000');
        fireEvent.click(screen.getByRole('button', { name: 'Ne' }));
        expect(
            await screen.findByText('Preporučujem sistem od 3,9 kWp.'),
        ).toBeInTheDocument();
        expect(apiPost).toHaveBeenCalledTimes(1);
        expect(vi.mocked(apiPost).mock.calls[0][1]).toEqual({
            ...SHOWCASE_REQUEST,
            aspect_deg: useMapStore.getState().aspectDeg,
        });
        // The confirmed side.
        expect(useMapStore.getState().aspectDeg).not.toBeNull();
        fireEvent.click(
            screen.getByRole('button', { name: 'Pripremi dokumentaciju' }),
        );
        expect(visit).toHaveBeenCalledWith(pack.url(showcaseAssessment().id));
        expect(
            screen.getByText('korak 6 od 6 · dokumentacija'),
        ).toBeInTheDocument();
    });
});
