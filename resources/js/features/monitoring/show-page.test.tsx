import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { apiGet } from '@/lib/api';
import Show from '@/pages/monitoring/show';
import {
    apiError,
    badgeSources,
    dailyFixture,
    fixNow,
    forecastFixture,
    mockApiGet,
    roofFixture,
    syncedRoof,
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

const api = (
    roof: unknown = syncedRoof,
    forecast: unknown = forecastFixture,
    daily: unknown = dailyFixture,
) =>
    mockApiGet({
        '/api/roofs/8': roof,
        '/api/roofs/8/forecast': forecast,
        '/api/roofs/8/daily': daily,
    });

beforeEach(() => {
    fixNow();
    vi.mocked(apiGet).mockReset();
    api();
});

afterEach(() => {
    vi.useRealTimers();
});

it('renders the monitored roof', async () => {
    render(<Show roof={8} />);
    await screen.findByText('Parcela 2090/144, Podgorica');
    expect(screen.getByTestId('roof-facts')).toHaveTextContent(
        '3,9 kWp · dvovodni krov, nagib 30°, gleda na jugozapad',
    );
    expect(badgeSources(screen.getByTestId('roof-facts'))).toEqual([
        'rules',
        'param:default_tilt_sloped',
        'voltis',
    ]);
    screen.getByText('prognoza · osvježeno 4.12. u 10:45');
    screen.getByText('satelit · osvježeno 4.12. u 10:45');
    await screen.findByText('11–14 h');
    await screen.findByText('uneseno 0 od 14 dana');
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', {
        from: '2026-11-22',
        to: '2026-12-05',
    });
    expect(
        screen
            .getByRole('link', { name: 'Dokumentacija' })
            .getAttribute('href'),
    ).toBe('/dokumentacija/0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61');
    expect(
        screen
            .getAllByRole('link', { name: /Unesi proizvodnju/ })[0]
            .getAttribute('href'),
    ).toBe('/moj-krov/8/unos');
});

it('loads 30 days on request', async () => {
    render(<Show roof={8} />);
    fireEvent.click(await screen.findByRole('tab', { name: '30 dana' }));
    await waitFor(() =>
        expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', {
            from: '2026-11-06',
            to: '2026-12-05',
        }),
    );
});

it('hides Dokumentacija without an assessment', async () => {
    api({ ...syncedRoof, assessment: null });
    render(<Show roof={8} />);
    await screen.findByText('Parcela 2090/144, Podgorica');
    expect(screen.queryByRole('link', { name: 'Dokumentacija' })).toBeNull();
});

it('warns when the forecast source is stale', async () => {
    api({ ...syncedRoof, forecast_fetched_at: '2026-12-03T13:25:00Z' });
    render(<Show roof={8} />);
    await screen.findByText('Open-Meteo trenutno ne odgovara');
    screen.getByText(
        'Prikazujemo posljednji podatak od 3.12.2026. u 14:25. Pokušavamo ponovo svakog sata i ništa ne izmišljamo.',
    );
    screen.getByText('prognoza · posljednji podatak 3.12. u 14:25');
});

it('waits for the first fetch of a new roof', async () => {
    const empty = {
        ...forecastFixture.days[0],
        hours: [],
        best_hours: null,
        total_kwh: { value: null, unit: 'kWh', src: 'open-meteo-forecast' },
    };
    api(
        { ...roofFixture, assessment: null }, // primjer: *_fetched_at su null
        {
            ...forecastFixture,
            refreshed_at: { forecast: null, satellite: null },
            days: [empty, { ...empty, day: '2026-12-05' }],
        },
        {
            ...dailyFixture,
            days: dailyFixture.days.map((d) => ({
                ...d,
                expected_kwh: null,
                measured_kwh: null,
                in_progress: false,
                measured_until: null,
            })),
        },
    );
    render(<Show roof={8} />);
    await screen.findByText('prognoza · čeka prvo povlačenje');
    await screen.findByText(
        'Još nema dnevnih podataka. Prvi stižu u roku od sat vremena.',
    );
    expect(document.body.textContent).not.toContain('NaN');
});

it('says when the roof is not yours', async () => {
    const missing = apiError(404, 'Not Found');
    api(missing, missing, missing);
    render(<Show roof={8} />);
    await screen.findByText('Ovaj krov ne postoji ili nije tvoj.');
    expect(
        screen.getByRole('link', { name: 'Moji krovovi' }).getAttribute('href'),
    ).toBe('/moj-krov');
});

it('offers deleting the roof and the account', async () => {
    render(<Show roof={8} />);
    await screen.findByText('Parcela 2090/144, Podgorica');
    await screen.findByRole('button', { name: 'Obriši ovaj krov' });
    screen.getByRole('button', { name: 'Obriši nalog' });
});
