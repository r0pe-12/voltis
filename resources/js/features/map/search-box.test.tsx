import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import { afterEach, describe, expect, it, vi } from 'vite-plus/test';
import { apiGet, ApiError } from '@/lib/api';
import type { GeocodeCandidate, GeocodeResponse } from '@/types/contracts';
import { SearchBox } from './search-box';

// `ApiError` stays the real class, so `instanceof` works in the search box.
vi.mock('@/lib/api', async (original) => ({
    ...(await original<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
}));

const AERODROMSKA: GeocodeCandidate = {
    label: 'Podgorica, Aerodromska 22',
    lat: 42.431993,
    lng: 19.277539,
    source: 'emapa',
};

const OBRADOVICA: GeocodeCandidate = {
    label: 'Dositeja Obradovića 2, Podgorica',
    lat: 42.43226,
    lng: 19.27724,
    source: 'nominatim',
};

function answer(candidates: GeocodeCandidate[]): void {
    const response: GeocodeResponse = { candidates, sources: {} };

    vi.mocked(apiGet).mockResolvedValue(response);
}

function renderSearch() {
    const onPick = vi.fn();

    render(<SearchBox isMobile={false} onPick={onPick} />);

    const input = screen.getByRole('combobox', { name: 'Pretraži adresu' });

    return { onPick, input };
}

function search(input: HTMLElement, query: string): void {
    fireEvent.change(input, { target: { value: query } });
    fireEvent.keyDown(input, { key: 'Enter' });
}

afterEach(() => {
    vi.mocked(apiGet).mockReset();
});

describe('SearchBox', () => {
    it('does not search while typing', () => {
        const { input } = renderSearch();

        for (const value of ['A', 'Ae', 'Aer', 'Aero', 'Aerod']) {
            fireEvent.change(input, { target: { value } });
        }

        expect(apiGet).not.toHaveBeenCalled();
    });

    it('needs three letters', () => {
        const { input } = renderSearch();

        fireEvent.change(input, { target: { value: 'Ae' } });
        fireEvent.click(screen.getByRole('button', { name: 'Traži' }));

        expect(apiGet).not.toHaveBeenCalled();
        expect(screen.getByText('Upiši bar 3 slova.')).toBeInTheDocument();
    });

    it('searches on submit', () => {
        answer([AERODROMSKA]);
        const { input } = renderSearch();

        search(input, ' Aerodromska 22 ');

        expect(apiGet).toHaveBeenCalledTimes(1);
        expect(apiGet).toHaveBeenCalledWith('/api/geocode', {
            q: 'Aerodromska 22',
        });
    });

    it('picks a single result directly', async () => {
        answer([AERODROMSKA]);
        const { input, onPick } = renderSearch();

        search(input, 'Aerodromska 22');

        await waitFor(() => expect(onPick).toHaveBeenCalledWith(AERODROMSKA));
        expect(
            screen.queryByRole('listbox', { name: 'Rezultati pretrage' }),
        ).not.toBeInTheDocument();
        expect(input).toHaveValue('Podgorica, Aerodromska 22');
    });

    it('lists several results', async () => {
        answer([AERODROMSKA, OBRADOVICA]);
        const { input, onPick } = renderSearch();

        search(input, 'Podgorica');

        const list = await screen.findByRole('listbox', {
            name: 'Rezultati pretrage',
        });

        expect(screen.getAllByRole('option')).toHaveLength(2);
        expect(list).toHaveTextContent('eMapa');
        expect(list).toHaveTextContent('OpenStreetMap');

        fireEvent.keyDown(input, { key: 'ArrowDown' });
        fireEvent.keyDown(input, { key: 'Enter' });

        expect(onPick).toHaveBeenCalledWith(AERODROMSKA);
        expect(apiGet).toHaveBeenCalledTimes(1);
    });

    it('says when nothing was found', async () => {
        answer([]);
        const { input } = renderSearch();

        search(input, 'Nepostojeća 999');

        expect(
            await screen.findByText(
                'Nema rezultata za „Nepostojeća 999". Probaj ulicu i broj ili klikni na zgradu na mapi.',
            ),
        ).toBeInTheDocument();
    });

    it('explains throttling', async () => {
        vi.mocked(apiGet).mockRejectedValueOnce(
            new ApiError(429, 'Too Many Requests'),
        );
        const { input } = renderSearch();

        search(input, 'Aerodromska 22');

        expect(
            await screen.findByText(
                'Previše pretraga u kratkom roku. Sačekaj minut.',
            ),
        ).toBeInTheDocument();

        vi.mocked(apiGet).mockRejectedValueOnce(
            new ApiError(503, 'Service Unavailable'),
        );
        search(input, 'Aerodromska 22');

        expect(
            await screen.findByText(
                'Pretraga trenutno ne radi. Pokušaj ponovo ili pronađi zgradu na mapi.',
            ),
        ).toBeInTheDocument();
    });
});
