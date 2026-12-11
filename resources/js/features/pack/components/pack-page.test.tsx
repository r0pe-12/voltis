import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { afterEach, beforeEach, expect, it, vi } from 'vite-plus/test';
import parametersJson from '@/fixtures/parameters.json';
import { ApiError, apiGet } from '@/lib/api';
import PackPage from '@/pages/pack/index';
import { map } from '@/routes';
import { result as assessResult } from '@/routes/assess';
import type { PackResponse } from '@/types/contracts';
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

const apiGetMock = vi.mocked(apiGet);

function answer(
    pack: PackResponse | Error,
    parameters: unknown = parametersJson,
): void {
    apiGetMock.mockImplementation((path: string) => {
        if (path.startsWith('/api/parameters')) {
            return parameters instanceof Error
                ? Promise.reject(parameters)
                : Promise.resolve(parameters);
        }

        if (path.includes('/pack')) {
            return pack instanceof Error
                ? Promise.reject(pack)
                : Promise.resolve(pack);
        }

        return Promise.reject(new ApiError(401, 'Unauthenticated.'));
    });
}

beforeEach(() => answer(packFixture()));

afterEach(() => {
    vi.clearAllMocks();
    localStorage.clear();
});

const id = packFixture().assessment_id;

it('shows conditions and what Voltis already filled', async () => {
    render(<PackPage assessment={id} />);

    expect(
        await screen.findByText(
            'Snaga 3,9 kW je do 16 kW: pojednostavljeni postupak',
        ),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('heading', { name: 'Dokumentacija za priključenje' }),
    ).toBeInTheDocument();
    expect(screen.getByText('Paket za CEDIS · do 16 kW')).toBeInTheDocument();
    const filled = within(
        screen.getByRole('region', { name: 'Voltis je već popunio' }),
    );
    [
        '3,9 kW',
        'sunce',
        'paralelno sa mrežom',
        '0,4 kV',
        '4.994 kWh',
        '12 vrijednosti',
    ].forEach((t) => expect(filled.getByText(t)).toBeInTheDocument());
    expect(screen.getByText('sljedeći korak')).toBeInTheDocument();
    expect(screen.getByText('Najkasnije 30 dana.')).toBeInTheDocument();
});

it('explains why there is no pack', async () => {
    answer(
        packFixture({
            eligible: false,
            regime: 'net_billing',
            installed_kw: { value: 20 },
            connection_kw: { value: 22 },
        }),
    );
    const { unmount } = render(<PackPage assessment={id} />);

    expect(
        await screen.findByText('Za ovaj krov Voltis ne pravi paket'),
    ).toBeInTheDocument();
    expect(
        screen.getByText(
            'Snaga 20 kW je iznad granice pojednostavljenog postupka od 16 kW: važi redovni postupak, za koji Voltis ne pravi paket.',
        ),
    ).toBeInTheDocument();
    expect(
        screen.getByRole('link', { name: 'Nazad na procjenu' }),
    ).toHaveAttribute('href', assessResult.url(id));
    expect(
        screen.queryByRole('button', { name: /Dalje/ }),
    ).not.toBeInTheDocument();
    expect(
        screen.queryByRole('button', { name: /Napravi PDF-ove/ }),
    ).not.toBeInTheDocument();
    unmount();

    answer(
        packFixture({ eligible: false, building_type: 'apartment_building' }),
    );
    render(<PackPage assessment={id} />);
    expect(
        await screen.findByText(/Za zgradu sa više stanova/),
    ).toBeInTheDocument();
});

it('handles unknown and failed assessments', async () => {
    answer(new ApiError(404, 'Not Found'));
    const { unmount } = render(<PackPage assessment={id} />);

    expect(
        await screen.findByText('Procjena nije pronađena'),
    ).toBeInTheDocument();
    expect(screen.getByRole('link', { name: /Nova procjena/ })).toHaveAttribute(
        'href',
        map.url(),
    );
    unmount();

    answer(new ApiError(500, 'Server Error'));
    render(<PackPage assessment={id} />);
    expect(
        await screen.findByText('Podaci paketa nijesu stigli'),
    ).toBeInTheDocument();
    const callsBefore = apiGetMock.mock.calls.length;
    answer(packFixture());
    fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));
    await waitFor(() =>
        expect(apiGetMock.mock.calls.length).toBeGreaterThan(callsBefore),
    );
    expect(
        await screen.findByText('Objekat je u Crnoj Gori'),
    ).toBeInTheDocument();
});

it('works without parameters', async () => {
    answer(packFixture(), new ApiError(500, 'Server Error'));
    render(<PackPage assessment={id} />);

    expect(
        await screen.findByText(
            'Snaga 3,9 kW je u granici pojednostavljenog postupka',
        ),
    ).toBeInTheDocument();
    expect(screen.getByText('Paket za CEDIS')).toBeInTheDocument();
});

it('warns about a single-phase connection', async () => {
    answer(packFixture({ phases: 1 }));
    render(<PackPage assessment={id} />);

    expect(
        await screen.findByText(/Priključak je monofazni/),
    ).toBeInTheDocument();
});
