import { render, screen, waitFor } from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import assess from '@/fixtures/assess.json';
import roof from '@/fixtures/roof.json';
import { apiPost } from '@/lib/api';
import Login from '@/pages/auth/login';
import { useAssessmentStore } from '@/stores/assessment';
import type { User } from '@/types/auth';
import type { AssessResponse } from '@/types/contracts';

const inertia = vi.hoisted(() => ({
    page: {
        url: '/prijava',
        flash: {} as Record<string, unknown>,
        props: { auth: { user: null as User | null } },
    },
    visit: vi.fn(),
}));

vi.mock('@inertiajs/react', () => ({
    Head: () => null,
    router: { visit: inertia.visit },
    usePage: () => inertia.page,
}));

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiPost: vi.fn(),
}));

const apiPostMock = vi.mocked(apiPost);

const ASSESSMENT_ID = '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61';

const result = { ...assess, id: ASSESSMENT_ID } as unknown as AssessResponse;

describe('Login page', () => {
    beforeEach(() => {
        apiPostMock.mockReset();
        inertia.visit.mockReset();
        inertia.page.url = `/prijava?assessment=${ASSESSMENT_ID}`;
        inertia.page.flash = {};
        inertia.page.props.auth.user = null;
        useAssessmentStore.getState().reset();
    });

    it('replaces itself in the history when it sends a signed-in user on', async () => {
        inertia.page.props.auth.user = {
            id: 1,
            email: 'ime@primjer.me',
            name: null,
        };
        apiPostMock.mockResolvedValue({ ...roof, id: 7 });

        render(<Login />);

        await waitFor(() => {
            expect(inertia.visit).toHaveBeenCalledWith('/moj-krov/7', {
                replace: true,
            });
        });
        expect(apiPostMock).toHaveBeenCalledWith('/api/roofs', {
            assessment_id: ASSESSMENT_ID,
        });
        expect(
            screen.queryByRole('heading', {
                name: 'Sačuvaj krov i prati proizvodnju',
            }),
        ).not.toBeInTheDocument();
    });

    it('puts the form before the roof card in the reading order', () => {
        useAssessmentStore.getState().setResult(result);

        render(<Login />);

        const heading = screen.getByRole('heading', {
            name: 'Sačuvaj krov i prati proizvodnju',
        });
        const card = screen.getByText('KROV KOJI ČUVAŠ');

        expect(
            heading.compareDocumentPosition(card) &
                Node.DOCUMENT_POSITION_FOLLOWING,
        ).toBeTruthy();
        expect(
            screen.getByText('3,9 kWp · 4.994 kWh godišnje · PVGIS'),
        ).toBeInTheDocument();
        expect(inertia.visit).not.toHaveBeenCalled();
    });

    it('shows no roof card for another assessment', () => {
        useAssessmentStore.getState().setResult({
            ...result,
            id: '9b1c7c1e-3f0a-4c1e-9a52-2f1d0c8e7a10',
        });

        render(<Login />);

        expect(screen.queryByText('KROV KOJI ČUVAŠ')).not.toBeInTheDocument();
    });
});
