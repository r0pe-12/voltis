import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import { ApiError, apiPost } from '@/lib/api';
import { assess as assessRoute } from '@/routes/api';
import { useAssessmentStore } from '@/stores/assessment';
import { SHOWCASE_REQUEST, showcaseAssessment } from '../test-support/showcase';
import { recallAssessment } from './session';
import { AssessFailure, submitAssessment } from './submit';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiGet: vi.fn(),
    apiPost: vi.fn(),
}));

beforeEach(() => {
    vi.mocked(apiPost).mockReset();
    useAssessmentStore.getState().reset();
    sessionStorage.clear();
});

describe('submitAssessment', () => {
    it('stores a successful assessment', async () => {
        vi.mocked(apiPost).mockResolvedValue(showcaseAssessment());

        const result = await submitAssessment(SHOWCASE_REQUEST);

        expect(apiPost).toHaveBeenCalledWith(
            assessRoute.url(),
            SHOWCASE_REQUEST,
        );
        expect(assessRoute.url()).toBe('/api/assess');
        expect(useAssessmentStore.getState().result?.id).toBe(result.id);
        expect(recallAssessment(result.id)).not.toBeNull();
    });

    it('sends the request once and as it is', async () => {
        const request = structuredClone(SHOWCASE_REQUEST);

        vi.mocked(apiPost).mockResolvedValue(showcaseAssessment());

        await submitAssessment(request);

        expect(apiPost).toHaveBeenCalledTimes(1);
        expect(vi.mocked(apiPost).mock.calls[0][1]).toBe(request);
        expect(request).toEqual(SHOWCASE_REQUEST);
    });

    it('resolves with the assessment the API returned', async () => {
        const assessment = showcaseAssessment();

        vi.mocked(apiPost).mockResolvedValue(assessment);

        await expect(submitAssessment(SHOWCASE_REQUEST)).resolves.toBe(
            assessment,
        );
        expect(useAssessmentStore.getState().result).toBe(assessment);
    });

    it.each([
        [422, 'invalid'],
        [429, 'throttled'],
        [503, 'unavailable'],
        [500, 'failed'],
    ])('maps HTTP %s to %s', async (status, kind) => {
        vi.mocked(apiPost).mockRejectedValue(
            new ApiError(status, 'Polje je obavezno.'),
        );

        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({
            kind,
        });
    });

    it.each([400, 401, 404, 419, 502, 504])(
        'maps any other HTTP %s to failed',
        async (status) => {
            vi.mocked(apiPost).mockRejectedValue(new ApiError(status, 'x'));

            await expect(
                submitAssessment(SHOWCASE_REQUEST),
            ).rejects.toMatchObject({ kind: 'failed' });
        },
    );

    it('keeps the server message for invalid input and maps network errors', async () => {
        vi.mocked(apiPost).mockRejectedValueOnce(
            new ApiError(422, 'Polje connection kw je obavezno.'),
        );
        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({
            kind: 'invalid',
            message: 'Polje connection kw je obavezno.',
        });

        vi.mocked(apiPost).mockRejectedValueOnce(
            new TypeError('Failed to fetch'),
        );
        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({
            kind: 'failed',
        });
    });

    it('maps a rejection that is no error at all to failed', async () => {
        vi.mocked(apiPost).mockRejectedValueOnce('offline');

        const failure = await submitAssessment(SHOWCASE_REQUEST).catch(
            (error: unknown) => error,
        );

        expect(failure).toBeInstanceOf(AssessFailure);
        expect(failure).toBeInstanceOf(Error);
        expect(failure).toMatchObject({ kind: 'failed', fieldErrors: {} });
    });

    it('keeps the field of a 422', async () => {
        const tooSmall =
            'Preporučena snaga je manja od 0,1 kWp, pa Voltis ne preporučuje sistem.';

        vi.mocked(apiPost).mockRejectedValueOnce(
            new ApiError(422, tooSmall, {
                'consumption.value': [tooSmall, 'druga'],
            }),
        );

        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({
            kind: 'invalid',
            fieldErrors: { 'consumption.value': tooSmall },
        });
    });

    it('keeps the first message of every field and skips a field without one', async () => {
        vi.mocked(apiPost).mockRejectedValueOnce(
            new ApiError(422, 'Provjeri polja.', {
                'consumption.value': ['prva', 'druga'],
                connection_kw: ['Polje connection kw je obavezno.'],
                phases: [],
            }),
        );

        const failure = await submitAssessment(SHOWCASE_REQUEST).catch(
            (error: unknown) => error,
        );

        expect(failure).toBeInstanceOf(AssessFailure);
        expect((failure as AssessFailure).fieldErrors).toEqual({
            'consumption.value': 'prva',
            connection_kw: 'Polje connection kw je obavezno.',
        });
    });

    it('gives field errors only for invalid input', async () => {
        vi.mocked(apiPost).mockRejectedValueOnce(
            new ApiError(503, 'PVGIS ne odgovara.', {
                'consumption.value': ['x'],
            }),
        );

        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({
            kind: 'unavailable',
            fieldErrors: {},
        });
    });

    it.each([
        ['an HTTP error', new ApiError(503, 'PVGIS ne odgovara.')],
        ['a network error', new TypeError('Failed to fetch')],
    ])('stores nothing after %s', async (_name, error) => {
        vi.mocked(apiPost).mockRejectedValueOnce(error);

        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toBeInstanceOf(
            AssessFailure,
        );
        expect(useAssessmentStore.getState().result).toBeNull();
        expect(recallAssessment(showcaseAssessment().id)).toBeNull();
    });

    it('fails without storing a response that is no assessment', async () => {
        vi.mocked(apiPost).mockResolvedValueOnce(undefined);

        await expect(submitAssessment(SHOWCASE_REQUEST)).rejects.toMatchObject({
            kind: 'failed',
        });
        expect(useAssessmentStore.getState().result).toBeNull();
    });
});
