import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import parametersJson from '@/fixtures/parameters.json';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import PackPage from '@/pages/pack/index';
import { packFixture } from '../test/fixtures';

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    router: { visit: vi.fn() },
    usePage: vi.fn(() => ({ props: { auth: { user: null } } })),
    Head: () => null,
    Link: ({
        href,
        children,
        ...props
    }: {
        href: string;
        children: ReactNode;
    }) => (
        <a href={href} {...props}>
            {children}
        </a>
    ),
}));

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
    apiPatch: vi.fn(),
}));

beforeEach(() => {
    vi.mocked(apiGet).mockImplementation((path: string) => {
        if (path.startsWith('/api/parameters')) {
            return Promise.resolve(parametersJson);
        }

        if (path.endsWith('/pack')) {
            return Promise.resolve(packFixture());
        }

        return Promise.reject(new ApiError(401, 'Unauthenticated.'));
    });
});

afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
});

it('keeps technical values when going back and forth', async () => {
    render(<PackPage assessment={packFixture().assessment_id} />);
    fireEvent.click(await screen.findByRole('button', { name: /Dalje/ }));

    fireEvent.change(screen.getByLabelText('Prividna snaga Sng (kVA)'), {
        target: { value: '4,0' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'vođeno preko mreže' }));
    fireEvent.click(screen.getByRole('button', { name: 'Nazad' }));
    fireEvent.click(await screen.findByRole('button', { name: /Dalje/ }));

    expect(screen.getByLabelText('Prividna snaga Sng (kVA)')).toHaveValue(
        '4,0',
    );
    expect(
        screen.getByRole('radio', { name: 'vođeno preko mreže' }),
    ).toBeChecked();
    expect(screen.getByLabelText('Parcela br.')).toHaveValue('2090/144');
});

it('saves a pinned place and refreshes the pack', async () => {
    vi.mocked(apiPost).mockResolvedValue({ ok: true });
    const fixture = packFixture();

    render(<PackPage assessment={fixture.assessment_id} />);
    fireEvent.click(await screen.findByRole('button', { name: /Dalje/ }));

    fireEvent.change(screen.getByLabelText('Opština'), {
        target: { value: 'Bijelo Polje' },
    });
    fireEvent.change(
        screen.getByLabelText('Katastarska opština (K.O.)', {
            selector: '#pack-pinned-cadastral',
        }),
        { target: { value: 'Zaton' } },
    );
    fireEvent.change(screen.getByLabelText('Broj parcele'), {
        target: { value: '1846' },
    });

    const packCallsBefore = vi
        .mocked(apiGet)
        .mock.calls.filter(([path]) => path.endsWith('/pack')).length;

    fireEvent.click(screen.getByRole('button', { name: 'Sačuvaj lokaciju' }));

    await waitFor(() => {
        expect(apiPost).toHaveBeenCalledWith(
            `/api/assessments/${fixture.assessment_id}/place`,
            {
                parcel_no: '1846',
                cadastral_municipality: 'Zaton',
                municipality: 'Bijelo Polje',
            },
        );
    });

    await screen.findByText('Sačuvano.');

    await waitFor(() => {
        expect(
            vi
                .mocked(apiGet)
                .mock.calls.filter(([path]) => path.endsWith('/pack')).length,
        ).toBe(packCallsBefore + 1);
    });
});
