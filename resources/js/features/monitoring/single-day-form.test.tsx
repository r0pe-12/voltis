import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { apiGet, apiPost } from '@/lib/api';
import type { ProductionPreviewResponse } from '@/types/contracts';
import { SingleDayForm } from './components/single-day-form';
import { badgeSources, dailyFixture, mockApiGet, NOW } from './test-utils';
import type { PreviewRow } from './types';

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
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPost).mockReset();
    mockApiGet({ '/api/roofs/8/daily': dailyFixture });
});

const manualResponse = (
    changes: Partial<PreviewRow> = {},
    dryRun = true,
): ProductionPreviewResponse => {
    const row: PreviewRow = {
        line: null,
        input: null,
        day: '2026-12-03',
        kwh: 3.2,
        status: 'new',
        previous_kwh: null,
        error: null,
        ...changes,
    };
    const count = (status: PreviewRow['status']) =>
        row.status === status ? 1 : 0;

    return {
        dry_run: dryRun,
        source: 'manual',
        rows: [row],
        summary: {
            new: count('new'),
            replace: count('replace'),
            unchanged: count('unchanged'),
            error: count('error'),
        },
        written:
            !dryRun && (row.status === 'new' || row.status === 'replace')
                ? 1
                : 0,
    };
};
const typeKwh = (value: string) =>
    fireEvent.change(screen.getByLabelText('Proizvodnja tog dana'), {
        target: { value },
    });

it('compares with expected and measured for the chosen day', async () => {
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    await screen.findByText('10,84 kWh');
    screen.getByText('11,8 kWh');
    expect(badgeSources()).toEqual([
        'open-meteo-forecast',
        'open-meteo-satellite',
    ]);
    expect(vi.mocked(apiGet)).toHaveBeenCalledWith('/api/roofs/8/daily', {
        from: '2026-12-03',
        to: '2026-12-03',
    });
});

it('previews the day before writing it, one request per step', async () => {
    let resolvePreview!: (v: ProductionPreviewResponse) => void;
    vi.mocked(apiPost)
        .mockReturnValueOnce(
            new Promise((r) => {
                resolvePreview = r;
            }),
        )
        .mockResolvedValueOnce(manualResponse({}, false));
    const onWritten = vi.fn();
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={onWritten}
        />,
    );
    typeKwh('3,2');
    const preview = screen.getByRole('button', { name: 'Pregledaj unos' });
    fireEvent.click(preview);
    fireEvent.click(preview);
    expect(preview).toBeDisabled();
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiPost)).toHaveBeenCalledWith('/api/roofs/8/production', {
        day: '2026-12-03',
        kwh: 3.2,
        dry_run: true,
    });
    resolvePreview(manualResponse());
    await screen.findByText('novo');
    screen.getByText('3.12.2026.');
    screen.getByText('3,2 kWh');
    expect(onWritten).not.toHaveBeenCalled();
    const write = screen.getByRole('button', { name: 'Upiši dan' });
    fireEvent.click(write);
    fireEvent.click(write);
    await waitFor(() =>
        expect(onWritten).toHaveBeenCalledWith(
            expect.objectContaining({ written: 1 }),
        ),
    );
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(apiPost)).toHaveBeenLastCalledWith(
        '/api/roofs/8/production',
        { day: '2026-12-03', kwh: 3.2, dry_run: false },
    );
});

it('shows a replacement in the preview', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(
        manualResponse({ kwh: 3.0, status: 'replace', previous_kwh: 3.2 }),
    );
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    typeKwh('3,0');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('zamjenjuje raniji unos (3,2 kWh)');
    screen.getByRole('button', { name: 'Upiši dan' });
});

it('drops the preview when the value changes', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(manualResponse());
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    typeKwh('3,2');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('novo');
    typeKwh('3,4');
    expect(screen.queryByText('novo')).toBeNull();
    expect(screen.queryByRole('button', { name: 'Upiši dan' })).toBeNull();
    screen.getByRole('button', { name: 'Pregledaj unos' });
});

it('explains bad input without sending', () => {
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    typeKwh('1.234,5');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    screen.getByText('Upiši broj, npr. 9,1.');
    expect(vi.mocked(apiPost)).not.toHaveBeenCalled();
});

it('shows the server verdict on a refused day and offers no write', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(
        manualResponse({ kwh: 94, status: 'error', error: 'exceeds_capacity' }),
    );
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    typeKwh('94');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText(
        'To je više nego što sistem može proizvesti za jedan dan. Provjeri da li je vrijednost u kWh, a ne u Wh.',
    );
    expect(screen.queryByRole('button', { name: 'Upiši dan' })).toBeNull();
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(1);
});

it('has nothing to write when the day is unchanged', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(
        manualResponse({ status: 'unchanged', previous_kwh: 3.2 }),
    );
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    typeKwh('3,2');
    fireEvent.click(screen.getByRole('button', { name: 'Pregledaj unos' }));
    await screen.findByText('Za 3.12. je već upisano 3,2 kWh.');
    expect(screen.queryByRole('button', { name: 'Upiši dan' })).toBeNull();
});

it('warns before replacing an earlier entry', async () => {
    const daily = {
        ...dailyFixture,
        days: dailyFixture.days.map((d) =>
            d.day === '2026-12-03' ? { ...d, actual_kwh: 3.2 } : d,
        ),
    };
    mockApiGet({ '/api/roofs/8/daily': daily });
    render(
        <SingleDayForm
            roofId={8}
            now={NOW}
            initialDay="2026-12-03"
            onWritten={vi.fn()}
        />,
    );
    await screen.findByText('Već uneseno: 3,2 kWh. Novi unos ga zamjenjuje.');
    expect(badgeSources()).toContain('user');
});
