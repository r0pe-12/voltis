import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { apiGet } from '@/lib/api';
import Index from '@/pages/monitoring/index';
import { useChatStore } from '@/stores/chat';
import {
    badgeSources,
    fixNow,
    inertiaModuleMock,
    mockApiGet,
    roofsFixture,
} from './test-utils';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
    apiDelete: vi.fn(),
}));
vi.mock(
    '@inertiajs/react',
    async () => (await import('./test-utils')).inertiaModuleMock,
);
vi.mock(
    '@/components/source-badge',
    async () => (await import('./test-utils')).sourceBadgeMock,
);

const warning =
    'Prijava je uspjela, ali krov iz procjene nije sačuvan. Napravi procjenu ponovo.';

beforeEach(() => {
    fixNow();
    vi.mocked(apiGet).mockReset();
    inertiaModuleMock.router.visit.mockReset();
    inertiaModuleMock.usePage.mockReturnValue({
        url: '/moj-krov',
        props: {},
        flash: {},
    });
    useChatStore.getState().reset();
});

afterEach(() => {
    vi.useRealTimers();
});

it('shows the empty state without roofs', async () => {
    mockApiGet({ '/api/roofs': { roofs: [], sources: {} } });
    render(<Index />);
    await screen.findByText('Još nemaš sačuvan krov');
    screen.getByText(
        'Procijeni krov na mapi, pa ga sačuvaj da svaki dan pratiš očekivano, izmjereno i stvarno.',
    );
    expect(
        screen
            .getByRole('link', { name: /Procijeni krov na mapi/ })
            .getAttribute('href'),
    ).toBe('/mapa');
    screen.getByRole('button', { name: 'Obriši nalog' });
    expect(
        screen.queryByRole('button', { name: 'Obriši ovaj krov' }),
    ).toBeNull();
});

it('opens the assistant on the map', async () => {
    mockApiGet({ '/api/roofs': { roofs: [], sources: {} } });
    render(<Index />);
    fireEvent.click(
        await screen.findByRole('button', { name: /Pitaj Voltis asistenta/ }),
    );
    expect(useChatStore.getState().open).toBe(true);
    expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/mapa');
});

const onlyFirstRoof = { ...roofsFixture, roofs: [roofsFixture.roofs[0]] };
const syncedRoofs = {
    // primjer ima *_fetched_at null (N1); krov 9 kao poslije povlačenja u 10:25 lokalno
    ...roofsFixture,
    roofs: [
        roofsFixture.roofs[0],
        {
            ...roofsFixture.roofs[1],
            forecast_fetched_at: '2026-12-04T09:25:00Z',
            satellite_fetched_at: '2026-12-04T09:25:00Z',
        },
    ],
};

it('goes straight to the only roof', async () => {
    mockApiGet({ '/api/roofs': onlyFirstRoof });
    render(<Index />);
    await waitFor(() =>
        expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith(
            '/moj-krov/8',
            { replace: true },
        ),
    );
    expect(screen.queryByRole('button', { name: 'Obriši nalog' })).toBeNull();
});

it('stays to show a login warning', async () => {
    inertiaModuleMock.usePage.mockReturnValue({
        url: '/moj-krov',
        props: {},
        flash: { warning },
    });
    mockApiGet({ '/api/roofs': onlyFirstRoof });
    render(<Index />);
    expect(await screen.findByRole('alert')).toHaveTextContent(warning);
    screen.getByText('Parcela 2090/144, Podgorica');
    expect(inertiaModuleMock.router.visit).not.toHaveBeenCalled();
});

it('lists several roofs', async () => {
    mockApiGet({ '/api/roofs': syncedRoofs }); // krov 8 (svjež, bez povlačenja) i demo krov 9 (bez procjene, povučen)
    render(<Index />);
    await screen.findByText('Moji krovovi');
    expect(
        screen.getByRole('link', { name: /Skupština Crne Gore, Podgorica/ }),
    ).toHaveAttribute('href', '/moj-krov/9');
    screen.getByText('prognoza · čeka prvo povlačenje');
    screen.getByText('prognoza · osvježeno 4.12. u 10:25');
    expect(
        screen.getAllByTestId('roof-facts').map((p) => badgeSources(p)),
    ).toEqual([
        ['rules', 'param:default_tilt_sloped', 'voltis'],
        ['voltis', 'voltis'],
    ]); // ravan krov: bez strane
    expect(inertiaModuleMock.router.visit).not.toHaveBeenCalled();
    screen.getByRole('button', { name: 'Obriši nalog' });
    expect(
        screen.queryByRole('button', { name: 'Obriši ovaj krov' }),
    ).toBeNull();
});
