import { beforeEach, describe, expect, it, vi } from 'vite-plus/test';
import roof from '@/fixtures/roof.json';
import { ApiError, apiPost } from '@/lib/api';
import { continueSignedIn, pendingAssessmentId } from './continue-signed-in';

vi.mock('@/lib/api', async (importOriginal) => ({
    ...(await importOriginal<typeof import('@/lib/api')>()),
    apiPost: vi.fn(),
}));

const apiPostMock = vi.mocked(apiPost);

const ASSESSMENT_ID = '0b8f6a52-3d0e-4c1a-9a43-7d1f0e2c5b61';

describe('continueSignedIn', () => {
    beforeEach(() => {
        apiPostMock.mockReset();
    });

    it('goes to my roofs when no roof is pending', async () => {
        await expect(continueSignedIn(null)).resolves.toBe('/moj-krov');
        expect(apiPostMock).not.toHaveBeenCalled();
    });

    it('saves the pending roof and opens it', async () => {
        apiPostMock.mockResolvedValue({ ...roof, id: 7 });

        await expect(continueSignedIn(ASSESSMENT_ID)).resolves.toBe(
            '/moj-krov/7',
        );
        expect(apiPostMock).toHaveBeenCalledTimes(1);
        expect(apiPostMock).toHaveBeenCalledWith('/api/roofs', {
            assessment_id: ASSESSMENT_ID,
        });
    });

    it('goes to my roofs when the roof cannot be saved', async () => {
        apiPostMock.mockRejectedValue(
            new ApiError(422, 'Ova procjena ne može da se sačuva kao krov.', {
                assessment_id: ['Ova procjena ne može da se sačuva kao krov.'],
            }),
        );

        await expect(continueSignedIn(ASSESSMENT_ID)).resolves.toBe(
            '/moj-krov',
        );
    });

    it('goes to my roofs when the network fails', async () => {
        apiPostMock.mockRejectedValue(new TypeError('Failed to fetch'));

        await expect(continueSignedIn(ASSESSMENT_ID)).resolves.toBe(
            '/moj-krov',
        );
    });
});

describe('pendingAssessmentId', () => {
    it('reads the assessment from the query', () => {
        expect(
            pendingAssessmentId(`/prijava?assessment=${ASSESSMENT_ID}`),
        ).toBe(ASSESSMENT_ID);
        expect(
            pendingAssessmentId(`/prijava?x=1&assessment=${ASSESSMENT_ID}#top`),
        ).toBe(ASSESSMENT_ID);
    });

    it.each([
        ['no query', '/prijava'],
        ['an empty value', '/prijava?assessment='],
        ['a value that is no UUID', '/prijava?assessment=abc'],
        ['a UUID with extra text', `/prijava?assessment=${ASSESSMENT_ID}x`],
    ])('has no pending assessment for %s', (_case, url) => {
        expect(pendingAssessmentId(url)).toBeNull();
    });
});
