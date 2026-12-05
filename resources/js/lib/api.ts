/**
 * The only way the browser talks to the Voltis API (SPEC §5: never to
 * public sources directly). Paths are full (`/api/roofs`, `/auth/…`),
 * usually from Wayfinder's `.url()`.
 *
 * With `VITE_USE_FIXTURES=true` every `/api/*` route of the contract table
 * answers with its JSON example from `resources/js/fixtures/`, without
 * the network. The auth routes (`/auth/*`) always reach the server, so the
 * magic link is really sent and the session stays real.
 */

type Method = 'GET' | 'POST' | 'PATCH' | 'DELETE';

/** `fixture` is null for a route that answers 204 without a body. */
type FixtureRoute = { method: Method; path: string; fixture: string | null };

/** A non-2xx response. `errors` holds the validation errors of a 422. */
export class ApiError extends Error {
    constructor(
        public status: number,
        message: string,
        public errors: Record<string, string[]> = {},
    ) {
        super(message);
        this.name = 'ApiError';
    }
}

/**
 * Every `/api/*` route of the contract table and its example; no auth
 * route. A `:name` segment matches any value.
 */
const FIXTURE_ROUTES: FixtureRoute[] = [
    { method: 'GET', path: '/api/geocode', fixture: 'geocode.json' },
    { method: 'GET', path: '/api/parameters', fixture: 'parameters.json' },
    {
        method: 'GET',
        path: '/api/buildings/at',
        fixture: 'buildings-at.emapa.json',
    },
    { method: 'POST', path: '/api/assess', fixture: 'assess.json' },
    {
        method: 'GET',
        path: '/api/assessments/:assessment',
        fixture: 'assess.json',
    },
    {
        method: 'GET',
        path: '/api/assessments/:assessment/pack',
        fixture: 'pack.json',
    },
    { method: 'POST', path: '/api/roofs', fixture: 'roof.json' },
    { method: 'GET', path: '/api/roofs', fixture: 'roofs.json' },
    { method: 'GET', path: '/api/roofs/:roof', fixture: 'roof.json' },
    {
        method: 'GET',
        path: '/api/roofs/:roof/forecast',
        fixture: 'forecast.json',
    },
    { method: 'GET', path: '/api/roofs/:roof/daily', fixture: 'daily.json' },
    {
        method: 'POST',
        path: '/api/roofs/:roof/production',
        fixture: 'production-preview.json',
    },
    { method: 'GET', path: '/api/packs', fixture: 'packs.json' },
    { method: 'POST', path: '/api/packs', fixture: 'pack-record.json' },
    { method: 'PATCH', path: '/api/packs/:pack', fixture: 'pack-record.json' },
    { method: 'GET', path: '/api/public/showcase', fixture: 'showcase.json' },
    { method: 'DELETE', path: '/api/roofs/:roof', fixture: null },
    { method: 'DELETE', path: '/api/account', fixture: null },
];

/** The path without origin, query and trailing slash. */
function pathnameOf(path: string): string {
    const pathname = new URL(path, 'http://voltis.invalid').pathname;

    return pathname.length > 1 ? pathname.replace(/\/+$/, '') : pathname;
}

function matchesTemplate(template: string, pathname: string): boolean {
    const expected = template.split('/');
    const actual = pathname.split('/');

    return (
        expected.length === actual.length &&
        expected.every((segment, index) =>
            segment.startsWith(':')
                ? actual[index] !== ''
                : segment === actual[index],
        )
    );
}

/**
 * The example for a request, or `undefined` when its route has none. Called
 * only behind the inline `VITE_USE_FIXTURES` check, so a build without fixture
 * mode drops this function, the route table and the examples.
 */
async function fixtureFor(
    method: Method,
    path: string,
): Promise<{ body: unknown } | undefined> {
    const pathname = pathnameOf(path);
    const route = FIXTURE_ROUTES.find(
        (candidate) =>
            candidate.method === method &&
            matchesTemplate(candidate.path, pathname),
    );

    if (route === undefined) {
        return undefined;
    }

    if (route.fixture === null) {
        return { body: undefined };
    }

    const fixtureModules = import.meta.glob<unknown>('../fixtures/*.json', {
        import: 'default',
    });
    const load = fixtureModules[`../fixtures/${route.fixture}`];

    if (load === undefined) {
        throw new Error(`Missing fixture [${route.fixture}].`);
    }

    return { body: structuredClone(await load()) };
}

function readCookie(name: string): string | null {
    const prefix = `${name}=`;
    const cookie = document.cookie
        .split(';')
        .map((part) => part.trim())
        .find((part) => part.startsWith(prefix));

    return cookie === undefined
        ? null
        : decodeURIComponent(cookie.slice(prefix.length));
}

function withParams(
    path: string,
    params?: Record<string, string | number>,
): string {
    if (params === undefined || Object.keys(params).length === 0) {
        return path;
    }

    const query = new URLSearchParams(
        Object.entries(params).map(([key, value]) => [key, String(value)]),
    ).toString();

    return `${path}${path.includes('?') ? '&' : '?'}${query}`;
}

async function readBody(response: Response): Promise<unknown> {
    const text = await response.text();

    if (text === '') {
        return undefined;
    }

    try {
        return JSON.parse(text) as unknown;
    } catch {
        return text;
    }
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function toApiError(response: Response, body: unknown): ApiError {
    const message =
        isRecord(body) && typeof body.message === 'string'
            ? body.message
            : response.statusText || `HTTP ${response.status}`;
    const errors =
        response.status === 422 && isRecord(body) && isRecord(body.errors)
            ? (body.errors as Record<string, string[]>)
            : {};

    return new ApiError(response.status, message, errors);
}

async function request<T>(
    method: Method,
    path: string,
    body?: unknown,
): Promise<T> {
    if (import.meta.env.VITE_USE_FIXTURES === 'true') {
        const fixture = await fixtureFor(method, path);

        if (fixture !== undefined) {
            return fixture.body as T;
        }
    }

    const headers: Record<string, string> = { Accept: 'application/json' };
    const xsrfToken = readCookie('XSRF-TOKEN');

    if (xsrfToken !== null) {
        headers['X-XSRF-TOKEN'] = xsrfToken;
    }

    if (body !== undefined) {
        headers['Content-Type'] = 'application/json';
    }

    const response = await fetch(path, {
        method,
        headers,
        credentials: 'same-origin',
        body: body === undefined ? undefined : JSON.stringify(body),
    });
    const responseBody = await readBody(response);

    if (!response.ok) {
        throw toApiError(response, responseBody);
    }

    return responseBody as T;
}

export function apiGet<T>(
    path: string,
    params?: Record<string, string | number>,
): Promise<T> {
    return request<T>('GET', withParams(path, params));
}

export function apiPost<T>(path: string, body: unknown): Promise<T> {
    return request<T>('POST', path, body);
}

export function apiPatch<T>(path: string, body: unknown): Promise<T> {
    return request<T>('PATCH', path, body);
}

export async function apiDelete(path: string): Promise<void> {
    await request<unknown>('DELETE', path);
}
