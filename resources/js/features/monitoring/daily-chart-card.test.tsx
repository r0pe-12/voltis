import { fireEvent, render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vite-plus/test';
import { DailyChartCard } from './components/daily-chart-card';
import { badgeSources, dailyFixture, dailyWithActual, NOW } from './test-utils';

vi.mock(
    '@inertiajs/react',
    async () => (await import('./test-utils')).inertiaModuleMock,
);
vi.mock(
    '@/components/source-badge',
    async () => (await import('./test-utils')).sourceBadgeMock,
);

it('cites a source for every layer and the day in progress', () => {
    render(
        <DailyChartCard
            roofId={8}
            daily={dailyFixture}
            range={14}
            onRangeChange={vi.fn()}
            now={NOW}
        />,
    );
    expect(badgeSources()).toEqual([
        'open-meteo-forecast',
        'open-meteo-satellite',
        'user',
        'open-meteo-satellite',
    ]); // legenda × 3, napomena o 4.12.
});

it('invites the first entry while there is none', () => {
    render(
        <DailyChartCard
            roofId={8}
            daily={dailyFixture}
            range={14}
            onRangeChange={vi.fn()}
            now={NOW}
        />,
    );
    screen.getByText('Očekivano, izmjereno, stvarno');
    screen.getByText('stvarno (još nema unosa)');
    screen.getByText(
        '4.12. je dan u toku: izmjereno 1,69 kWh je zbir do 10:00. Za 5.12. postoji samo prognoza.',
    );
    screen.getByText('Još nema unosa stvarne proizvodnje');
    expect(
        screen
            .getByRole('link', { name: 'Unesi proizvodnju' })
            .getAttribute('href'),
    ).toBe('/moj-krov/8/unos');
    expect(screen.getAllByRole('row')).toHaveLength(15); // sr-only tabela: zaglavlje + 14 dana
});

it('points at a missing day once entries exist', () => {
    render(
        <DailyChartCard
            roofId={8}
            daily={dailyWithActual()}
            range={14}
            onRangeChange={vi.fn()}
            now={NOW}
        />,
    );
    screen.getByText('stvarno (tvoj unos)');
    screen.getByText('Za 27.11. nema unosa stvarne proizvodnje.');
    expect(
        screen.getByRole('link', { name: 'Unesi' }).getAttribute('href'),
    ).toBe('/moj-krov/8/unos?dan=2026-11-27');
    expect(screen.queryByText('Još nema unosa stvarne proizvodnje')).toBeNull();
});

it('asks for the 30 day range', () => {
    const onRangeChange = vi.fn();
    render(
        <DailyChartCard
            roofId={8}
            daily={dailyFixture}
            range={14}
            onRangeChange={onRangeChange}
            now={NOW}
        />,
    );
    fireEvent.click(screen.getByRole('tab', { name: '30 dana' }));
    expect(onRangeChange).toHaveBeenCalledWith(30);
});
