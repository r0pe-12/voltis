import { render, screen } from '@testing-library/react';
import { expect, it, vi } from 'vite-plus/test';
import { CalibrationCard } from './components/calibration-card';
import { badgeSources, dailyFixture } from './test-utils';

vi.mock(
    '@inertiajs/react',
    async () => (await import('./test-utils')).inertiaModuleMock,
);
vi.mock(
    '@/components/source-badge',
    async () => (await import('./test-utils')).sourceBadgeMock,
);

const base = dailyFixture.calibration;
const ready = {
    ...base,
    k: { value: 0.92, src: 'voltis' },
    window_days: 21,
    usable_days: 21,
    computed_at: '2026-12-04T02:00:00Z',
    deviation_before_pct: { value: 9.1, unit: '%', src: 'voltis' },
    deviation_after_pct: { value: 2.4, unit: '%', src: 'voltis' },
};

it('collects days while k is missing', () => {
    render(
        <CalibrationCard
            roofId={8}
            calibration={base}
            sources={dailyFixture.sources}
        />,
    );
    screen.getByText('Kalibracija ovog krova');
    screen.getByText('Koliko se tvoj krov razlikuje od modela.');
    screen.getByText('Nema dovoljno podataka');
    screen.getByText(
        'Faktor k poredi tvoju stvarnu proizvodnju sa satelitskim mjerenjem i tako prilagođava prognozu tvom krovu. Treba najmanje 14 dana unosa.',
    );
    screen.getByText('uneseno 0 od 14 dana');
    screen.getByText('granice k: 0,6–1,1');
    expect(
        screen
            .getByRole('link', { name: /Unesi proizvodnju/ })
            .getAttribute('href'),
    ).toBe('/moj-krov/8/unos');
    expect(badgeSources()).toEqual([
        'param:calibration_min_days',
        'param:calibration_k_min',
        'param:calibration_k_max',
    ]);
});

it('explains a ready factor', () => {
    render(
        <CalibrationCard
            roofId={8}
            calibration={ready}
            sources={dailyFixture.sources}
        />,
    );
    screen.getByText('0,92');
    screen.getByText(
        'Krov daje oko 8 % manje od modela. Faktor se računa naspram satelita, da greška prognoze ne uđe u njega.',
    );
    screen.getByText('Odstupanje prije kalibracije');
    screen.getByText('9,1 %');
    screen.getByText('Odstupanje poslije');
    screen.getByText('2,4 %');
    screen.getByText('Prozor');
    screen.getByText('21 dan');
    screen.getByText('Granice faktora');
    screen.getByText('0,6–1,1');
    screen.getByText('Sljedeći račun');
    screen.getByText('noćas u 03:00');
    expect(badgeSources()).toEqual([
        'voltis',
        'voltis',
        'voltis',
        'voltis',
        'param:calibration_k_min',
        'param:calibration_k_max',
    ]);
});

it('waits for tonight once enough days exist', () => {
    render(
        <CalibrationCard
            roofId={8}
            calibration={{ ...base, usable_days: 15 }}
            sources={dailyFixture.sources}
        />,
    );
    screen.getByText('Dovoljno podataka — faktor se računa noćas u 03:00.');
});
