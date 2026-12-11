import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { beforeEach, expect, it, vi } from 'vite-plus/test';
import { apiDelete } from '@/lib/api';
import { DeleteSection } from './components/delete-section';
import { apiError, inertiaModuleMock } from './test-utils';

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

beforeEach(() => {
    inertiaModuleMock.router.visit.mockReset();
    vi.mocked(apiDelete).mockReset();
});

const roof = { id: 8, label: 'Parcela 2090/144, Podgorica' };

it('deletes the roof only after confirmation, once', async () => {
    vi.mocked(apiDelete).mockResolvedValue(undefined);
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši ovaj krov' }));
    const dialog = await screen.findByRole('dialog');
    within(dialog).getByText('Obrisati krov „Parcela 2090/144, Podgorica"?');
    within(dialog).getByText(
        'Brišu se krov i svi njegovi podaci: prognoza, satelitska mjerenja, tvoj unos proizvodnje i kalibracija. Ovo se ne može vratiti.',
    );
    expect(vi.mocked(apiDelete)).not.toHaveBeenCalled();
    const confirm = within(dialog).getByRole('button', {
        name: 'Da, obriši krov',
    });
    fireEvent.click(confirm);
    fireEvent.click(confirm);
    await waitFor(() =>
        expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith(
            '/moj-krov',
            { replace: true },
        ),
    );
    expect(vi.mocked(apiDelete)).toHaveBeenCalledTimes(1);
    expect(vi.mocked(apiDelete)).toHaveBeenCalledWith('/api/roofs/8');
});

it('keeps everything on cancel', async () => {
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši nalog' }));
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
            name: 'Odustani',
        }),
    );
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
    expect(vi.mocked(apiDelete)).not.toHaveBeenCalled();
});

it('deletes the account and goes home', async () => {
    vi.mocked(apiDelete).mockResolvedValue(undefined);
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši nalog' }));
    const dialog = await screen.findByRole('dialog');
    within(dialog).getByText('Obrisati nalog?');
    within(dialog).getByText(
        'Brišu se tvoj nalog, svi sačuvani krovovi sa svim podacima i procjene na kojima su napravljeni. Poslije toga se odjavljuješ. Ovo se ne može vratiti.',
    );
    fireEvent.click(
        within(dialog).getByRole('button', { name: 'Da, obriši nalog' }),
    );
    await waitFor(() =>
        expect(inertiaModuleMock.router.visit).toHaveBeenCalledWith('/', {
            replace: true,
        }),
    );
    expect(vi.mocked(apiDelete)).toHaveBeenCalledWith('/api/account');
});

it('explains why the showcase roof stays', async () => {
    vi.mocked(apiDelete).mockRejectedValue(
        apiError(403, 'Krov sa naslovne strane se ne može obrisati.'),
    );
    render(<DeleteSection roof={roof} />);
    fireEvent.click(screen.getByRole('button', { name: 'Obriši ovaj krov' }));
    fireEvent.click(
        within(await screen.findByRole('dialog')).getByRole('button', {
            name: 'Da, obriši krov',
        }),
    );
    expect(await screen.findByRole('alert')).toHaveTextContent(
        'Krov sa naslovne strane se ne može obrisati.',
    );
    screen.getByRole('dialog');
    expect(inertiaModuleMock.router.visit).not.toHaveBeenCalled();
});

it('offers only the account without a roof', () => {
    render(<DeleteSection />);
    screen.getByRole('heading', { name: 'Brisanje podataka' });
    screen.getByRole('button', { name: 'Obriši nalog' });
    expect(
        screen.queryByRole('button', { name: 'Obriši ovaj krov' }),
    ).toBeNull();
});
