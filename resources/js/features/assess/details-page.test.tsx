import {
    act,
    fireEvent,
    render,
    renderHook,
    screen,
    waitFor,
} from '@testing-library/react';
import type * as GeoJSON from 'geojson';
import type { ReactNode } from 'react';
import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { emptyDetailsForm } from '@/features/assess/lib/details-form';
import { resetParametersCache } from '@/features/assess/lib/parameters';
import { saveDetailsSession } from '@/features/assess/lib/session';
import { useCalculatingSteps } from '@/features/assess/lib/use-calculating-steps';
import {
    SHOWCASE_REQUEST,
    showcaseAssessment,
    showcaseTarget,
} from '@/features/assess/test-support/showcase';
import emapa from '@/fixtures/buildings-at.emapa.json';
import overture from '@/fixtures/buildings-at.overture.json';
import parameters from '@/fixtures/parameters.json';
import { ApiError, apiGet, apiPost } from '@/lib/api';
import { map } from '@/routes';
import { assess as assessApi } from '@/routes/api';
import { result as assessResult } from '@/routes/assess';
import { useAssessmentStore } from '@/stores/assessment';
import { useMapStore } from '@/stores/map';
import type { AssessResponse, BuildingAtResponse } from '@/types/contracts';
import Details from '@/pages/assess/details';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
}));

const { visit } = vi.hoisted(() => ({ visit: vi.fn() }));

vi.mock('@inertiajs/react', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@inertiajs/react')>()),
    router: { visit },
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

const SHOWCASE_POLYGON = SHOWCASE_REQUEST.polygon as GeoJSON.Polygon;

/** As the map does it: after `select` the side is null until turned. */
const selectShowcase = (aspect: number | null = null) => {
    useMapStore.getState().select(emapa as BuildingAtResponse);
    useMapStore.getState().setAspect(aspect);
};

const fillShowcase = () => {
    fireEvent.click(screen.getByRole('radio', { name: /Dvovodni/ }));
    fireEvent.change(screen.getByLabelText('Godišnja potrošnja'), {
        target: { value: '5.000' },
    });
    fireEvent.change(screen.getByLabelText('Priključna snaga'), {
        target: { value: '11' },
    });
    fireEvent.click(screen.getByRole('radio', { name: 'Trofazni' }));
};

beforeEach(() => {
    sessionStorage.clear();
    useMapStore.getState().clear();
    useAssessmentStore.getState().reset();
    resetParametersCache();
    vi.mocked(apiGet).mockReset().mockResolvedValue(parameters);
    vi.mocked(apiPost).mockReset();
    visit.mockClear();
});

describe('Detalji krova', () => {
    it('asks for a roof first', () => {
        render(<Details />);
        expect(screen.getByText('Prvo izaberi krov')).toBeInTheDocument();
        expect(
            screen.getByRole('link', { name: 'Otvori mapu' }),
        ).toHaveAttribute('href', map.url());
    });

    it('submits the showcase request once and opens the result', async () => {
        selectShowcase();
        let resolve!: (assessment: AssessResponse) => void;
        vi.mocked(apiPost).mockReturnValue(
            new Promise((done) => {
                resolve = done;
            }),
        );
        render(<Details />);
        fillShowcase();
        await waitFor(() =>
            expect(screen.getByRole('radio', { name: /30°/ })).toBeChecked(),
        );
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        expect(screen.getByText('Računam procjenu…')).toBeInTheDocument();
        expect(apiPost).toHaveBeenCalledTimes(1);
        // tilt_deg and aspect_deg are null: the user touched neither.
        expect(apiPost).toHaveBeenCalledWith(assessApi.url(), SHOWCASE_REQUEST);
        resolve(showcaseAssessment());
        await waitFor(() =>
            expect(visit).toHaveBeenCalledWith(
                assessResult.url(showcaseAssessment().id),
            ),
        );
    });

    it('sends a tilt the user picked and a side the user turned on the map', () => {
        selectShowcase(70);
        useAssessmentStore.getState().setDraft({
            building_id: null,
            emapa_building_id: 173393,
            polygon: SHOWCASE_REQUEST.polygon,
            roof_type: 'gable',
            aspect_deg: 70,
        });
        vi.mocked(apiPost).mockReturnValue(new Promise(() => {}));
        render(<Details />);
        // 70° is nearer west than south-west (aspectLabel, Task 2).
        expect(screen.getByText('zapad · 70°')).toBeInTheDocument();
        fillShowcase();
        fireEvent.click(screen.getByRole('radio', { name: /20°/ }));
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        expect(apiPost).toHaveBeenCalledWith(assessApi.url(), {
            ...SHOWCASE_REQUEST,
            tilt_deg: 20,
            aspect_deg: 70,
        });
    });

    it('edits an older assessment on its own roof, not on the building now chosen on the map', () => {
        useMapStore.getState().select(overture as BuildingAtResponse);
        useMapStore.getState().setAspect(10);
        // „Izmijeni podatke" writes result.inputs.
        useAssessmentStore.getState().setDraft(SHOWCASE_REQUEST);
        vi.mocked(apiPost).mockReturnValue(new Promise(() => {}));
        render(<Details />);
        expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue(
            '5.000',
        );
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        expect(apiPost).toHaveBeenCalledWith(assessApi.url(), SHOWCASE_REQUEST);
    });

    it('blocks submit with field errors and focuses the first one', () => {
        useMapStore.getState().finishDrawing(SHOWCASE_POLYGON);
        render(<Details />);
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        expect(screen.getByText('Izaberi tip krova.')).toBeInTheDocument();
        expect(document.activeElement).toBe(
            screen.getAllByRole('radio', {
                name: /Ravan|Jednovodni|Dvovodni/,
            })[0],
        );
        expect(apiPost).not.toHaveBeenCalled();
    });

    it('keeps the input and explains a PVGIS outage', async () => {
        selectShowcase();
        vi.mocked(apiPost)
            .mockRejectedValueOnce(new ApiError(503, 'x'))
            .mockResolvedValueOnce(showcaseAssessment());
        render(<Details />);
        fillShowcase();
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        expect(
            await screen.findByText('Procjena trenutno nije moguća'),
        ).toBeInTheDocument();
        expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue(
            '5.000',
        );
        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));
        await waitFor(() => expect(apiPost).toHaveBeenCalledTimes(2));
    });

    it('restores the roof and form after a reload', () => {
        saveDetailsSession({
            target: showcaseTarget(),
            form: {
                ...emptyDetailsForm(showcaseTarget(), 30),
                roofType: 'gable',
                consumptionText: '5.000',
            },
        });
        render(<Details />);
        expect(screen.getByRole('radio', { name: /Dvovodni/ })).toBeChecked();
        expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue(
            '5.000',
        );
    });

    it('takes the roof type the map chose, also for another building', () => {
        saveDetailsSession({
            target: showcaseTarget(),
            form: {
                ...emptyDetailsForm(showcaseTarget(), 30),
                roofType: 'gable',
                consumptionText: '5.000',
            },
        });
        useMapStore.getState().select(overture as BuildingAtResponse);
        useMapStore.getState().setAspect(10);
        useAssessmentStore.getState().setDraft({
            building_id: (overture as BuildingAtResponse).building_id,
            emapa_building_id: null,
            polygon: null,
            roof_type: 'mono',
            aspect_deg: 10,
        });
        const { unmount } = render(<Details />);
        expect(screen.getByRole('radio', { name: /Jednovodni/ })).toBeChecked();
        expect(screen.getByLabelText('Godišnja potrošnja')).toHaveValue(
            '5.000',
        );
        unmount();
        sessionStorage.clear();
        useAssessmentStore.getState().reset();
        selectShowcase();
        useAssessmentStore.getState().setDraft({
            building_id: null,
            emapa_building_id: 173393,
            polygon: SHOWCASE_REQUEST.polygon,
            roof_type: 'flat',
            aspect_deg: null,
        });
        render(<Details />);
        expect(screen.getByRole('radio', { name: /Ravan/ })).toBeChecked();
    });

    it('shows a 422 on consumption at the field and offers kWh', async () => {
        // T1 of pvgis-assess / design spec §6.3 (decision N21).
        const t1 =
            'Iznos računa još ne možemo pretvoriti u kWh — unesite potrošnju u kWh.';
        selectShowcase();
        vi.mocked(apiPost).mockRejectedValueOnce(
            new ApiError(422, t1, { 'consumption.value': [t1] }),
        );
        render(<Details />);
        fillShowcase();
        fireEvent.click(screen.getByRole('radio', { name: /Mjesečni račun/ }));
        fireEvent.change(screen.getByLabelText('Prosječan mjesečni račun'), {
            target: { value: '50' },
        });
        fireEvent.click(
            screen.getByRole('button', { name: /Izračunaj procjenu/ }),
        );
        expect(await screen.findByText(t1)).toBeInTheDocument();
        expect(screen.queryByText('Provjeri unesene podatke')).toBeNull();
        expect(apiPost).toHaveBeenCalledWith(
            assessApi.url(),
            expect.objectContaining({
                consumption: {
                    kind: 'bill_monthly_eur',
                    value: 50,
                    values: null,
                },
            }),
        );
        fireEvent.click(screen.getByRole('button', { name: 'Unesi u kWh' }));
        expect(screen.getByLabelText('Godišnja potrošnja')).toHaveFocus();
        expect(screen.queryByText(t1)).toBeNull();
    });

    it('mirrors the form into the assessment draft', () => {
        selectShowcase();
        render(<Details />);
        fireEvent.change(screen.getByLabelText('Godišnja potrošnja'), {
            target: { value: '5.000' },
        });
        expect(useAssessmentStore.getState().draft).toMatchObject({
            consumption: { kind: 'kwh_year', value: 5000, values: null },
            tilt_deg: null,
            aspect_deg: null,
        });
    });

    it('advances the calculating steps over time', () => {
        vi.useFakeTimers();

        try {
            const { result, rerender } = renderHook(
                ({ active, finished }) => useCalculatingSteps(active, finished),
                { initialProps: { active: true, finished: false } },
            );
            act(() => {
                vi.advanceTimersByTime(5000);
            });
            expect(result.current).toEqual([
                'done',
                'done',
                'active',
                'pending',
            ]);
            rerender({ active: true, finished: true });
            expect(result.current).toEqual(['done', 'done', 'done', 'done']);
        } finally {
            vi.useRealTimers();
        }
    });
});
