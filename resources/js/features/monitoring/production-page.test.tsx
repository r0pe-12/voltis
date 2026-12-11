import { render, screen } from '@testing-library/react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import { apiGet } from '@/lib/api';
import Production from '@/pages/monitoring/production';
import { WriteResultMessage } from './components/write-result-message';
import { dailyFixture, fixNow, mockApiGet, syncedRoof } from './test-utils';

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

beforeEach(() => {
    fixNow();
    vi.mocked(apiGet).mockReset();
    mockApiGet({
        '/api/roofs/8': syncedRoof,
        '/api/roofs/8/daily': dailyFixture,
    });
});

afterEach(() => {
    vi.useRealTimers();
});

it('names the roof the entry is for', async () => {
    render(<Production roof={8} />);
    screen.getByRole('heading', { name: 'Unos stvarne proizvodnje' });
    await screen.findByText(
        'Parcela 2090/144, Podgorica · dnevna proizvodnja sa invertera ili brojila',
    );
    expect(
        screen.getByRole('link', { name: 'Moj krov' }).getAttribute('href'),
    ).toBe('/moj-krov/8');
});

it('tells how many days were written', () => {
    const { rerender } = render(<WriteResultMessage written={1} roofId={8} />);
    screen.getByText('Upisan 1 dan proizvodnje');
    screen.getByText('Kalibracija se računa noćas u 03:00.');
    rerender(<WriteResultMessage written={3} roofId={8} />);
    screen.getByText('Upisana 3 dana proizvodnje');
    screen.getByText('Kalibracija se računa noćas u 03:00.');
    rerender(<WriteResultMessage written={13} roofId={8} />);
    screen.getByText('Upisano 13 dana proizvodnje');
    screen.getByText('Kalibracija se računa noćas u 03:00.');
    expect(
        screen
            .getByRole('link', { name: 'Pogledaj grafikon' })
            .getAttribute('href'),
    ).toBe('/moj-krov/8');
});
