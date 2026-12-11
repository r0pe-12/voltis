import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vite-plus/test';
import { HourlyForecastCard } from './components/hourly-forecast-card';
import { badgeSources, forecastFixture, NOW } from './test-utils';

vi.mock(
    '@inertiajs/react',
    async () => (await import('./test-utils')).inertiaModuleMock,
);
vi.mock(
    '@/components/source-badge',
    async () => (await import('./test-utils')).sourceBadgeMock,
);

it('shows best hours and day totals', () => {
    render(<HourlyForecastCard forecast={forecastFixture} now={NOW} />);
    screen.getByText('Prognoza proizvodnje po satima');
    screen.getByText('kWh po satu · još nije prilagođeno tvom krovu');
    screen.getByText('11–14 h');
    screen.getByText(
        'Uključi bojler, veš-mašinu ili punjenje auta u ovom periodu.',
    );
    screen.getByText('9,95 kWh');
    screen.getByText('10,72 kWh');
    screen.getByText(
        'Prognoza za 4.12.: ukupno 9,95 kWh, najbolji sati 11–14 h.',
    );
});

it('switches to tomorrow', () => {
    render(<HourlyForecastCard forecast={forecastFixture} now={NOW} />);
    fireEvent.click(screen.getByRole('tab', { name: 'Sjutra' }));
    screen.getByText(
        'Prognoza za 5.12.: ukupno 10,72 kWh, najbolji sati 11–14 h.',
    );
});

it('says when the forecast is corrected by k', () => {
    render(
        <HourlyForecastCard
            forecast={{
                ...forecastFixture,
                calibration_k: { value: 0.92, src: 'voltis' },
            }}
            now={NOW}
        />,
    );
    screen.getByText('kWh po satu · korigovano faktorom k');
    expect(badgeSources()).toEqual([
        'open-meteo-forecast',
        'voltis',
        'open-meteo-forecast',
        'open-meteo-forecast',
    ]);
});

it('cites a source for the bars and both totals', () => {
    render(<HourlyForecastCard forecast={forecastFixture} now={NOW} />);
    expect(badgeSources()).toEqual([
        'open-meteo-forecast',
        'open-meteo-forecast',
        'open-meteo-forecast',
    ]); // stubići, danas, sjutra
});

it('marks a stale forecast', () => {
    const refreshed_at = {
        ...forecastFixture.refreshed_at,
        forecast: '2026-12-03T13:25:00Z',
    };
    render(
        <HourlyForecastCard
            forecast={{ ...forecastFixture, refreshed_at }}
            now={NOW}
        />,
    );
    screen.getByText('Zastarjelo');
    screen.getByText('podatak od 3.12.2026. u 14:25');
});

it('explains an empty day instead of drawing nothing', () => {
    const empty = {
        ...forecastFixture.days[0],
        hours: [],
        best_hours: null,
        total_kwh: { value: null, unit: 'kWh', src: 'open-meteo-forecast' },
    };
    render(
        <HourlyForecastCard
            forecast={{
                ...forecastFixture,
                days: [empty, { ...empty, day: '2026-12-05' }],
                refreshed_at: { forecast: null, satellite: null },
            }}
            now={NOW}
        />,
    );
    screen.getByText('Prognoza stiže u roku od sat vremena od čuvanja krova.');
    expect(screen.getAllByText('—').length).toBeGreaterThanOrEqual(2);
});
