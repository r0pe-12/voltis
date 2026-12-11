import { usePage } from '@inertiajs/react';
import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { formatDateTime } from '@/features/assess/lib/datetime';
import {
    SHOWCASE_REQUEST,
    showcaseAssessment,
} from '@/features/assess/test-support/showcase';
import overture from '@/fixtures/buildings-at.overture.json';
import roofFixture from '@/fixtures/roof.json';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { login, map, pack } from '@/routes';
import { store as storeRoof } from '@/routes/api/roofs';
import { details as assessDetails } from '@/routes/assess';
import { show as showRoof } from '@/routes/roofs';
import { useAssessmentStore } from '@/stores/assessment';
import { useMapStore } from '@/stores/map';
import type { BuildingAtResponse } from '@/types/contracts';
import Result from '@/pages/assess/result';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
}));

const { visit } = vi.hoisted(() => ({ visit: vi.fn() }));

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    router: { visit },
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

const id = showcaseAssessment().id;

beforeEach(() => {
    sessionStorage.clear();
    useMapStore.getState().clear();
    useAssessmentStore.getState().reset();
    vi.mocked(apiGet).mockReset();
    vi.mocked(apiPost).mockReset();
    vi.mocked(usePage).mockReturnValue({
        props: { auth: { user: null } },
    } as never);
    visit.mockClear();
});

describe('Procjena', () => {
    it('renders the assessment from memory', async () => {
        useAssessmentStore.getState().setResult(showcaseAssessment());
        render(<Result assessment={id} />);
        expect(
            await screen.findByRole('heading', {
                name: 'Procjena za tvoj krov',
            }),
        ).toBeInTheDocument();
        expect(screen.getByText(/u 10:45/)).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: /Pripremi dokumentaciju/ }),
        ).toHaveAttribute('href', pack.url(id));
        expect(apiGet).not.toHaveBeenCalledWith(
            expect.stringContaining('/api/assessments/'),
        );
    });

    it('explains an unknown assessment', async () => {
        vi.mocked(apiGet).mockRejectedValue(new ApiError(404, 'Not Found'));
        render(<Result assessment="8f0c7c1e-0000-4000-8000-000000000000" />);
        expect(
            await screen.findByText('Ova procjena nije dostupna'),
        ).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: 'Nova procjena' }),
        ).toHaveAttribute('href', map.url());
    });

    it('warns about a stale result with its date', async () => {
        useAssessmentStore.getState().setResult(
            showcaseAssessment({
                stale: true,
                fetched_at: '2026-11-20T08:00:00Z',
            }),
        );
        render(<Result assessment={id} />);
        expect(
            await screen.findByText('PVGIS trenutno ne odgovara'),
        ).toBeInTheDocument();
        // The date is in the banner (and in the eyebrow of the header).
        expect(
            within(screen.getByRole('status')).getByText(
                new RegExp(formatDateTime('2026-11-20T08:00:00Z')),
            ),
        ).toBeInTheDocument();
    });

    it('offers no documents outside Montenegro', async () => {
        useAssessmentStore.getState().setResult({
            ...showcaseAssessment({
                roof: { in_montenegro: false },
                recommendation: {
                    regime: 'out_of_scope',
                    pack_eligible: false,
                },
            }),
            economics: null,
        });
        render(<Result assessment={id} />);
        expect(
            await screen.findAllByText('ne važi van Crne Gore'),
        ).toHaveLength(4);
        expect(
            screen.queryByRole('link', { name: /Pripremi dokumentaciju/ }),
        ).toBeNull();
    });

    it('sends a guest to login with the assessment and saves for a signed-in user', async () => {
        useAssessmentStore.getState().setResult(showcaseAssessment());
        const { unmount } = render(<Result assessment={id} />);
        expect(
            await screen.findByRole('link', { name: /Sačuvaj i prati/ }),
        ).toHaveAttribute('href', login.url({ query: { assessment: id } }));
        unmount();
        vi.mocked(usePage).mockReturnValue({
            props: { auth: { user: { id: 1, email: 'demo@voltis.test' } } },
        } as never);
        vi.mocked(apiPost).mockResolvedValue({ ...roofFixture, id: 7 });
        render(<Result assessment={id} />);
        fireEvent.click(
            await screen.findByRole('button', { name: /Sačuvaj i prati/ }),
        );
        await waitFor(() =>
            expect(visit).toHaveBeenCalledWith(showRoof.url(7)),
        );
        expect(apiPost).toHaveBeenCalledWith(storeRoof.url(), {
            assessment_id: id,
        });
    });

    it('goes back to the details with the inputs, even if the map now holds another building', async () => {
        useMapStore.getState().select(overture as BuildingAtResponse);
        useAssessmentStore.getState().setDraft({
            building_id: (overture as BuildingAtResponse).building_id,
            emapa_building_id: null,
            polygon: null,
            roof_type: 'flat',
            aspect_deg: null,
        });
        useAssessmentStore.getState().setResult(showcaseAssessment());
        render(<Result assessment={id} />);
        fireEvent.click(
            await screen.findByRole('button', { name: /Izmijeni podatke/ }),
        );
        expect(useAssessmentStore.getState().draft).toEqual(SHOWCASE_REQUEST);
        expect(visit).toHaveBeenCalledWith(assessDetails.url());
    });
});
