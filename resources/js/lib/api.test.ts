import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import assess from '@/fixtures/assess.json';
import buildingsAtEmapa from '@/fixtures/buildings-at.emapa.json';
import daily from '@/fixtures/daily.json';
import forecast from '@/fixtures/forecast.json';
import geocode from '@/fixtures/geocode.json';
import packRecord from '@/fixtures/pack-record.json';
import pack from '@/fixtures/pack.json';
import packs from '@/fixtures/packs.json';
import parameters from '@/fixtures/parameters.json';
import productionPreview from '@/fixtures/production-preview.json';
import roof from '@/fixtures/roof.json';
import roofs from '@/fixtures/roofs.json';
import showcase from '@/fixtures/showcase.json';
import { ApiError, apiDelete, apiGet, apiPatch, apiPost } from './api';

const fetchMock = vi.fn<typeof fetch>();

function jsonResponse(body: unknown, status = 200): Response {
    return new Response(JSON.stringify(body), {
        status,
        headers: { 'Content-Type': 'application/json' },
    });
}

function sentRequest(call = 0): { url: string; init: RequestInit } {
    const [url, init] = fetchMock.mock.calls[call];

    return {
        url: url instanceof Request ? url.url : url.toString(),
        init: init ?? {},
    };
}

function sentHeader(name: string, call = 0): string | null {
    return new Headers(sentRequest(call).init.headers).get(name);
}

beforeEach(() => {
    fetchMock.mockReset();
    vi.stubGlobal('fetch', fetchMock);
});

afterEach(() => {
    vi.unstubAllGlobals();
    vi.unstubAllEnvs();
    document.cookie =
        'XSRF-TOKEN=; expires=Thu, 01 Jan 1970 00:00:00 GMT; path=/';
});

describe('apiPost', () => {
    it('sends the XSRF token from the cookie', async () => {
        document.cookie = 'XSRF-TOKEN=eyJpdiI6Ik1h%3D%3D; path=/';
        fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

        await expect(
            apiPost('/api/roofs', { assessment_id: 'a1' }),
        ).resolves.toEqual({ ok: true });

        const { url, init } = sentRequest();
        expect(url).toBe('/api/roofs');
        expect(init.method).toBe('POST');
        expect(init.credentials).toBe('same-origin');
        expect(init.body).toBe('{"assessment_id":"a1"}');
        expect(sentHeader('X-XSRF-TOKEN')).toBe('eyJpdiI6Ik1h==');
        expect(sentHeader('Accept')).toBe('application/json');
        expect(sentHeader('Content-Type')).toBe('application/json');
    });

    it('throws ApiError with the status of a 501 response', async () => {
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ message: 'Nije implementirano' }, 501),
        );

        const error = await apiPost('/api/assess', {}).catch(
            (caught: unknown) => caught,
        );

        expect(error).toBeInstanceOf(ApiError);
        expect(error).toMatchObject({
            status: 501,
            message: 'Nije implementirano',
            errors: {},
        });
    });

    it('carries validation errors of a 422 response', async () => {
        const errors = { 'consumption.value': ['Polje je obavezno.'] };
        fetchMock.mockResolvedValueOnce(
            jsonResponse({ message: 'Polje je obavezno.', errors }, 422),
        );

        await expect(apiPost('/api/assess', {})).rejects.toMatchObject({
            status: 422,
            message: 'Polje je obavezno.',
            errors,
        });
    });

    it('keeps errors empty outside 422 and survives a body that is not JSON', async () => {
        fetchMock.mockResolvedValueOnce(
            new Response('<html>Server Error</html>', {
                status: 500,
                statusText: 'Internal Server Error',
            }),
        );

        await expect(apiPost('/api/assess', {})).rejects.toMatchObject({
            status: 500,
            message: 'Internal Server Error',
            errors: {},
        });
    });
});

describe('apiGet, apiPatch and apiDelete', () => {
    it('adds query parameters to the path', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(geocode));

        await apiGet('/api/buildings/at', { lat: 42.43223, lng: 19.27727 });
        fetchMock.mockResolvedValueOnce(jsonResponse(geocode));
        await apiGet('/api/geocode?limit=5', { q: 'Aerodromska 22' });

        expect(sentRequest(0).url).toBe(
            '/api/buildings/at?lat=42.43223&lng=19.27727',
        );
        expect(sentRequest(0).init.method).toBe('GET');
        expect(sentRequest(0).init.body).toBeUndefined();
        expect(sentHeader('Accept', 0)).toBe('application/json');
        expect(sentRequest(1).url).toBe(
            '/api/geocode?limit=5&q=Aerodromska+22',
        );
    });

    it('patches with a JSON body', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse(packRecord));

        await expect(
            apiPatch('/api/packs/1', { step_status: { installation: 'done' } }),
        ).resolves.toEqual(packRecord);
        expect(sentRequest().init.method).toBe('PATCH');
        expect(sentHeader('Content-Type')).toBe('application/json');
    });

    it('resolves a 204 delete without a body', async () => {
        fetchMock.mockResolvedValueOnce(new Response(null, { status: 204 }));

        await expect(apiDelete('/api/roofs/7')).resolves.toBeUndefined();
        expect(sentRequest().init.method).toBe('DELETE');
    });

    it('lets a network failure through as it is', async () => {
        fetchMock.mockRejectedValueOnce(new TypeError('Failed to fetch'));

        const error = await apiGet('/api/parameters').catch(
            (caught: unknown) => caught,
        );

        expect(error).toBeInstanceOf(TypeError);
        expect(error).not.toBeInstanceOf(ApiError);
    });
});

describe('VITE_USE_FIXTURES', () => {
    beforeEach(() => {
        vi.stubEnv('VITE_USE_FIXTURES', 'true');
    });

    it.each([
        ['GET', '/api/geocode', geocode],
        ['GET', '/api/parameters', parameters],
        ['GET', '/api/buildings/at', buildingsAtEmapa],
        ['POST', '/api/assess', assess],
        ['GET', '/api/assessments/9a1b-uuid', assess],
        ['GET', '/api/assessments/9a1b-uuid/pack', pack],
        ['POST', '/api/roofs', roof],
        ['GET', '/api/roofs', roofs],
        ['GET', '/api/roofs/7', roof],
        ['GET', '/api/roofs/7/forecast', forecast],
        ['GET', '/api/roofs/12/daily', daily],
        ['POST', '/api/roofs/7/production', productionPreview],
        ['GET', '/api/packs', packs],
        ['POST', '/api/packs', packRecord],
        ['PATCH', '/api/packs/3', packRecord],
        ['GET', '/api/public/showcase', showcase],
    ])('answers %s %s from the fixtures', async (method, path, fixture) => {
        const call: Record<string, () => Promise<unknown>> = {
            GET: () => apiGet(path, { q: 'x' }),
            POST: () => apiPost(path, {}),
            PATCH: () => apiPatch(path, {}),
        };

        await expect(call[method]()).resolves.toEqual(fixture);
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('deletes without the network', async () => {
        await expect(apiDelete('/api/roofs/7')).resolves.toBeUndefined();
        await expect(apiDelete('/api/account')).resolves.toBeUndefined();
        expect(fetchMock).not.toHaveBeenCalled();
    });

    it('hands out a copy, so a caller cannot change the fixture', async () => {
        const first = await apiGet<typeof roof>('/api/roofs/7');
        first.label = 'promijenjeno';

        await expect(apiGet('/api/roofs/7')).resolves.toEqual(roof);
    });

    it('sends the magic-link request to the server', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

        await apiPost('/auth/magic-link', { email: 'ime@primjer.me' });

        expect(fetchMock).toHaveBeenCalledTimes(1);
        expect(sentRequest().url).toBe('/auth/magic-link');
        expect(sentRequest().init.method).toBe('POST');
    });

    it('goes to the network for a path without a fixture', async () => {
        fetchMock.mockResolvedValueOnce(jsonResponse({ ok: true }));

        await expect(apiGet('/api/nepoznato')).resolves.toEqual({ ok: true });
        expect(fetchMock).toHaveBeenCalledTimes(1);
    });
});
