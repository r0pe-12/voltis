import {
    fireEvent,
    render,
    screen,
    waitFor,
    within,
} from '@testing-library/react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { ApiError, apiGet } from '@/lib/api';
import type {
    ParameterItem,
    ParametersResponse,
    SourceInfo,
} from '@/types/contracts';
import { DATA_SOURCES } from './data-sources';
import { SourcesPage } from './sources-page';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
}));

const apiGetMock = vi.mocked(apiGet);

const PVGIS_URL =
    'https://joint-research-centre.ec.europa.eu/photovoltaic-geographical-information-system-pvgis_en';

const pvgis: SourceInfo = {
    label: 'PVGIS 5.3',
    url: PVGIS_URL,
    date: '2026-11-26',
    needs_source: false,
};

const assumption: SourceInfo = {
    label: 'Pretpostavka P+1',
    url: null,
    date: '2026-12-04',
    needs_source: true,
};

const teamRule: SourceInfo = {
    label: 'SPEC §6.5',
    url: 'docs/SPEC.md',
    date: '2026-12-04',
    needs_source: false,
};

function item(
    key: string,
    value: number | null,
    unit: string | null,
    source: SourceInfo,
): ParameterItem {
    return {
        key,
        value,
        unit,
        valid_from: '2026-01-01',
        valid_to: null,
        source,
    };
}

const response: ParametersResponse = {
    parameters: [
        item('system_loss', 0.14, 'fraction', pvgis),
        item('assumed_building_height', 6, 'm', assumption),
        item('calibration_k_min', 0.6, null, teamRule),
        item('calibration_k_max', 1.1, null, teamRule),
    ],
};

describe('SourcesPage', () => {
    beforeEach(() => {
        apiGetMock.mockReset();
        apiGetMock.mockResolvedValue(response);
    });

    it('shows a skeleton while loading', () => {
        apiGetMock.mockReturnValue(new Promise(() => {}));

        render(<SourcesPage />);

        expect(screen.getByTestId('parameters-loading')).toBeInTheDocument();
        expect(
            screen.getByText('Odakle dolazi svaki broj'),
        ).toBeInTheDocument();
    });

    it('renders parameter rows with value, source, date and status', async () => {
        render(<SourcesPage />);

        expect(await screen.findByText('Gubici sistema')).toBeInTheDocument();
        expect(screen.getByText('14 %')).toBeInTheDocument();
        expect(screen.getByText('6 m')).toBeInTheDocument();
        expect(screen.getByText('0,6–1,1')).toBeInTheDocument();
        expect(screen.getByText('26.11.2026.')).toBeInTheDocument();
        expect(screen.getAllByText('nepotvrđeno')).toHaveLength(1);
        expect(screen.getAllByText('potvrđeno')).toHaveLength(2);
        expect(
            within(
                screen.getByRole('table', { name: 'Parametri proračuna' }),
            ).getAllByRole('row'),
        ).toHaveLength(4);
        expect(apiGetMock).toHaveBeenCalledTimes(1);
        expect(apiGetMock.mock.calls[0]?.[0]).toMatch(/\/api\/parameters$/);
    });

    it('links only real web sources', async () => {
        render(<SourcesPage />);

        const link = await screen.findByRole('link', { name: /PVGIS 5\.3/ });

        expect(link).toHaveAttribute('href', PVGIS_URL);
        expect(link).toHaveAttribute('target', '_blank');
        expect(link).toHaveAttribute('rel', 'noopener noreferrer');
        expect(
            screen.queryByRole('link', { name: /naše pravilo/ }),
        ).not.toBeInTheDocument();
        expect(
            screen.queryByRole('link', { name: /Pretpostavka/ }),
        ).not.toBeInTheDocument();
    });

    it('shows a dash for a missing value and date', async () => {
        apiGetMock.mockResolvedValue({
            parameters: [
                item('vat_rate', null, 'fraction', {
                    label: 'Zakon o PDV-u',
                    url: null,
                    date: null,
                    needs_source: true,
                }),
            ],
        } satisfies ParametersResponse);

        render(<SourcesPage />);

        const row = (await screen.findByText('PDV na struju')).closest('tr');

        expect(row).not.toBeNull();
        expect(within(row as HTMLElement).getAllByText('—')).toHaveLength(2);
        expect(
            within(row as HTMLElement).getByText('nepotvrđeno'),
        ).toBeInTheDocument();
    });

    it('offers a retry when parameters fail to load', async () => {
        apiGetMock
            .mockRejectedValueOnce(new ApiError(500, 'Server Error'))
            .mockResolvedValueOnce(response);

        render(<SourcesPage />);

        expect(
            await screen.findByText('Parametri trenutno nijesu dostupni'),
        ).toBeInTheDocument();
        expect(
            screen.queryByRole('table', { name: 'Parametri proračuna' }),
        ).not.toBeInTheDocument();

        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));

        expect(await screen.findByText('Gubici sistema')).toBeInTheDocument();
        expect(
            screen.queryByText('Parametri trenutno nijesu dostupni'),
        ).not.toBeInTheDocument();
        expect(apiGetMock).toHaveBeenCalledTimes(2);
    });

    it('treats a malformed response as an error', async () => {
        apiGetMock.mockResolvedValue({});

        render(<SourcesPage />);

        await waitFor(() => {
            expect(
                screen.getByText('Parametri trenutno nijesu dostupni'),
            ).toBeInTheDocument();
        });
    });

    it('lists data sources and attributions', () => {
        render(<SourcesPage />);

        expect(DATA_SOURCES).toHaveLength(11);

        for (const source of DATA_SOURCES) {
            expect(screen.getByText(source.name)).toBeInTheDocument();
        }

        expect(
            screen.getByText(
                '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
            ),
        ).toBeInTheDocument();
        expect(
            screen.getByText(/^Relief: produced using Copernicus WorldDEM-30/),
        ).toBeInTheDocument();
        expect(
            screen.getByText(/^© ESA WorldCover project 2021/),
        ).toBeInTheDocument();
    });
});
