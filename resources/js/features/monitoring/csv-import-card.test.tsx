import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { apiPost } from '@/lib/api';
import { CsvImportCard } from './components/csv-import-card';
import { apiError, previewFixture } from './test-utils';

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

const csv = 'date,kWh\n2026-11-21,9.1\n';
const csvFile = new File([csv], 'proizvodnja-novembar.csv', {
    type: 'text/csv',
});

beforeEach(() => {
    vi.mocked(apiPost).mockReset();
});

it('previews before writing and writes on confirm', async () => {
    vi.mocked(apiPost)
        .mockResolvedValueOnce(previewFixture)
        .mockResolvedValueOnce({
            ...previewFixture,
            dry_run: false,
            written: 12,
        });
    const onWritten = vi.fn();
    render(<CsvImportCard roofId={8} onWritten={onWritten} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), {
        target: { files: [csvFile] },
    });
    await screen.findByText('proizvodnja-novembar.csv');
    expect(vi.mocked(apiPost)).toHaveBeenCalledWith('/api/roofs/8/production', {
        csv,
        dry_run: true,
    });
    screen.getByText('13 redova · date,kWh');
    screen.getByText('21.11.2026.');
    screen.getByText('greška: prazna vrijednost, red se preskače');
    screen.getByText('… još 8 redova');
    screen.getByText('11 novih · 1 izmjena · 1 greška');
    const write = screen.getByRole('button', { name: 'Upiši 12 dana' });
    fireEvent.click(write);
    fireEvent.click(write);
    await waitFor(() =>
        expect(onWritten).toHaveBeenCalledWith(
            expect.objectContaining({ written: 12 }),
        ),
    );
    expect(vi.mocked(apiPost)).toHaveBeenCalledTimes(2);
    expect(vi.mocked(apiPost)).toHaveBeenLastCalledWith(
        '/api/roofs/8/production',
        { csv, dry_run: false },
    );
});

it('cannot write when nothing is writable', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce({
        ...previewFixture,
        summary: { new: 0, replace: 0, unchanged: 12, error: 1 },
    });
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), {
        target: { files: [csvFile] },
    });
    expect(
        await screen.findByRole('button', { name: 'Upiši 0 dana' }),
    ).toBeDisabled();
});

it('shows why the server refused the file', async () => {
    vi.mocked(apiPost).mockRejectedValueOnce(
        apiError(422, 'Polje CSV fajl ne smije imati više od 65536 karaktera.'),
    );
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), {
        target: { files: [csvFile] },
    });
    await screen.findByText(
        'Polje CSV fajl ne smije imati više od 65536 karaktera.',
    );
});

it('clears the preview on cancel', async () => {
    vi.mocked(apiPost).mockResolvedValueOnce(previewFixture);
    render(<CsvImportCard roofId={8} onWritten={vi.fn()} />);
    fireEvent.change(screen.getByLabelText('CSV fajl'), {
        target: { files: [csvFile] },
    });
    fireEvent.click(await screen.findByRole('button', { name: 'Odustani' }));
    expect(screen.queryByText('11 novih · 1 izmjena · 1 greška')).toBeNull();
});
