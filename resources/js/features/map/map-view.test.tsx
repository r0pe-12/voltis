import {
    act,
    fireEvent,
    render,
    screen,
    waitFor,
} from '@testing-library/react';
import type { Map as MapLibreMap, StyleSpecification } from 'maplibre-gl';
import { PMTiles } from 'pmtiles';
import {
    afterEach,
    beforeEach,
    describe,
    expect,
    it,
    vi,
} from 'vite-plus/test';
import { useMapStore } from '@/stores/map';
import type { BuildingTilesMode } from './building-tiles';
import { mapAttribution } from './constants';
import { MapView } from './map-view';
import {
    failNextFakeMap,
    fakeAttributionControls,
    fakeMaps,
    resetFakeMaps,
} from './test-utils/fake-map';
import type { FakeMap } from './test-utils/fake-map';
import { setMapTokens } from './test-utils/tokens';

const pmtiles = vi.hoisted(() => ({
    getHeader: vi.fn<() => Promise<unknown>>(),
    tile: vi.fn(),
}));

vi.mock('pmtiles', () => ({
    PMTiles: vi.fn(function PMTiles() {
        return { getHeader: pmtiles.getHeader };
    }),
    Protocol: vi.fn(function Protocol() {
        return { tile: pmtiles.tile };
    }),
}));

vi.mock('maplibre-gl', async () =>
    (await import('./test-utils/fake-map')).fakeMapLibre(),
);

const TERRAIN_SOURCE = {
    type: 'raster-dem',
    tiles: [
        'https://s3.amazonaws.com/elevation-tiles-prod/terrarium/{z}/{x}/{y}.png',
    ],
    encoding: 'terrarium',
    tileSize: 256,
    maxzoom: 14,
};

/** A cut-down OpenFreeMap "positron". */
const STYLE: StyleSpecification = {
    version: 8,
    sources: {
        openmaptiles: {
            type: 'vector',
            url: 'https://tiles.openfreemap.org/planet',
        },
    },
    layers: [
        {
            id: 'background',
            type: 'background',
            paint: { 'background-color': '#ffffff' },
        },
        {
            id: 'waterway',
            type: 'line',
            source: 'openmaptiles',
            'source-layer': 'waterway',
        },
        {
            id: 'building',
            type: 'fill',
            source: 'openmaptiles',
            'source-layer': 'building',
        },
        {
            id: 'highway-name-minor',
            type: 'symbol',
            source: 'openmaptiles',
            'source-layer': 'transportation_name',
        },
        {
            id: 'place_city',
            type: 'symbol',
            source: 'openmaptiles',
            'source-layer': 'place',
        },
    ],
};

const fetchMock = vi.fn<typeof fetch>();

type OnReady = (map: MapLibreMap, tiles: BuildingTilesMode) => void;

function styleResponse(style: StyleSpecification = STYLE): Response {
    return new Response(JSON.stringify(style), { status: 200 });
}

function mediaQueryList(query: string, matches: boolean): MediaQueryList {
    return {
        matches,
        media: query,
        onchange: null,
        addListener: () => {},
        removeListener: () => {},
        addEventListener: () => {},
        removeEventListener: () => {},
        dispatchEvent: () => false,
    };
}

/** The map is created once the style and the tile probe have answered. */
async function createdMap(index = 0): Promise<FakeMap> {
    await waitFor(() => expect(fakeMaps[index]).toBeDefined());

    return fakeMaps[index];
}

async function loadedMap(onReady: OnReady = vi.fn<OnReady>()) {
    const view = render(<MapView onReady={onReady} />);
    const fake = await createdMap();

    act(() => fake.emit('load'));

    return { fake, view };
}

function layerIds(fake: FakeMap): string[] {
    return fake.getStyle().layers.map((layer) => layer.id);
}

beforeEach(() => {
    resetFakeMaps();
    setMapTokens();
    vi.mocked(PMTiles).mockClear();
    pmtiles.getHeader.mockReset();
    pmtiles.getHeader.mockResolvedValue({ minZoom: 14, maxZoom: 16 });
    fetchMock.mockReset();
    fetchMock.mockImplementation(() => Promise.resolve(styleResponse()));
    vi.stubGlobal('fetch', fetchMock);

    // Drain a flight an earlier test may have left waiting for a map.
    useMapStore.getState().registerFlyTo(() => {});
    useMapStore.getState().registerFlyTo(null);
});

afterEach(() => {
    vi.useRealTimers();
    vi.restoreAllMocks();
    vi.unstubAllGlobals();
});

describe('MapView', () => {
    it('uses Overture tiles when buildings.pmtiles answers', async () => {
        const onReady = vi.fn<OnReady>();
        const { fake } = await loadedMap(onReady);

        // No origin passed to the probe: it must fall back to the page origin.
        expect(PMTiles).toHaveBeenCalledTimes(1);
        expect(PMTiles).toHaveBeenCalledWith(
            `${location.origin}/tiles/buildings.pmtiles`,
        );

        expect(fake.addSource).toHaveBeenCalledWith('buildings', {
            type: 'vector',
            url: `pmtiles://${location.origin}/tiles/buildings.pmtiles`,
            attribution: '© Overture Maps Foundation',
        });
        expect(fake.getLayer('buildings-3d')).toMatchObject({
            type: 'fill-extrusion',
            source: 'buildings',
            'source-layer': 'buildings',
        });
        expect(onReady).toHaveBeenCalledTimes(1);
        expect(onReady).toHaveBeenCalledWith(fake, 'pmtiles');
    });

    it('falls back to OpenFreeMap buildings when tiles are missing', async () => {
        pmtiles.getHeader.mockRejectedValue(
            new Error('Bad response code: 404'),
        );

        const onReady = vi.fn<OnReady>();
        const { fake } = await loadedMap(onReady);

        expect(fake.addSource).not.toHaveBeenCalledWith(
            'buildings',
            expect.anything(),
        );
        expect(fake.getSource('buildings')).toBeUndefined();
        expect(fake.getLayer('buildings-3d')).toMatchObject({
            type: 'fill-extrusion',
            source: 'openmaptiles',
            'source-layer': 'building',
        });
        expect(onReady).toHaveBeenCalledTimes(1);
        expect(onReady).toHaveBeenCalledWith(fake, 'fallback');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('still has terrain and the store flight without building tiles', async () => {
        pmtiles.getHeader.mockRejectedValue(new TypeError('Failed to fetch'));

        const { fake } = await loadedMap();

        expect(fake.setTerrain).toHaveBeenCalledWith({
            source: 'dem',
            exaggeration: 1.2,
        });

        useMapStore.getState().flyTo(19.2, 42.4);

        expect(fake.flyTo).toHaveBeenCalledTimes(1);
    });

    it('creates the map over the restyled basemap with the opening camera', async () => {
        const { fake } = await loadedMap();

        expect(fetchMock.mock.calls[0][0]).toBe(
            'https://tiles.openfreemap.org/styles/positron',
        );
        expect(fake.options).toMatchObject({
            center: [19.27724, 42.43226],
            zoom: 16.9,
            pitch: 56,
            bearing: -18,
            maxPitch: 70,
            attributionControl: false,
        });
        expect(fake.options.container).toBeInstanceOf(HTMLElement);
        // The canvas is a named region for a screen reader: not "Map".
        expect(fake.options.locale).toEqual({ 'Map.Title': 'Mapa' });
        // Repainted in our tokens, the flat basemap buildings hidden.
        expect(fake.getLayer('background')).toMatchObject({
            paint: { 'background-color': '#eef1f5' },
        });
        expect(fake.getLayer('building')).toMatchObject({
            layout: { visibility: 'none' },
        });
    });

    it('adds terrain, hillshade, sky and light', async () => {
        const { fake } = await loadedMap();

        expect(fake.addSource).toHaveBeenCalledWith('dem', TERRAIN_SOURCE);
        expect(fake.addSource).toHaveBeenCalledWith('dem-hs', TERRAIN_SOURCE);
        expect(fake.setTerrain).toHaveBeenCalledTimes(1);
        expect(fake.setTerrain).toHaveBeenCalledWith({
            source: 'dem',
            exaggeration: 1.2,
        });
        expect(fake.getLayer('hillshade')).toEqual({
            id: 'hillshade',
            type: 'hillshade',
            source: 'dem-hs',
            paint: {
                'hillshade-exaggeration': 0.28,
                'hillshade-shadow-color': '#44526d',
                'hillshade-highlight-color': '#FFFFFF',
                'hillshade-accent-color': '#8691a6',
            },
        });
        expect(fake.setSky).toHaveBeenCalledWith({
            'sky-color': '#DCE6F2',
            'horizon-color': '#f5f7fa',
            'fog-color': '#f5f7fa',
            'sky-horizon-blend': 0.7,
            'horizon-fog-blend': 0.7,
            'fog-ground-blend': 0.35,
        });
        expect(fake.setLight).toHaveBeenCalledTimes(1);
    });

    it('puts the hillshade under the waterways and the buildings under the labels', async () => {
        const { fake } = await loadedMap();

        expect(layerIds(fake)).toEqual([
            'background',
            'hillshade',
            'waterway',
            'building',
            'buildings-3d',
            'highway-name-minor',
            'place_city',
        ]);
    });

    it('adds the layers on top when the style has no waterways or labels', async () => {
        fetchMock.mockImplementation(() =>
            Promise.resolve(
                styleResponse({
                    ...STYLE,
                    layers: STYLE.layers.filter(
                        (layer) =>
                            layer.id !== 'waterway' && layer.type !== 'symbol',
                    ),
                }),
            ),
        );

        const { fake } = await loadedMap();

        expect(layerIds(fake)).toEqual([
            'background',
            'building',
            'hillshade',
            'buildings-3d',
        ]);
    });

    it('lights the buildings from the current sun', async () => {
        vi.useFakeTimers({ toFake: ['Date'] });
        vi.setSystemTime(new Date('2026-12-04T10:45:49Z'));

        const { fake } = await loadedMap();

        expect(fake.setLight).toHaveBeenCalledTimes(1);

        const light = fake.setLight.mock.calls[0][0] as {
            anchor: string;
            intensity: number;
            color: string;
            position: [number, number, number];
        };

        expect(light.anchor).toBe('map');
        expect(light.intensity).toBe(0.35);
        expect(light.color).toBe('#FFFFFF');
        expect(light.position[0]).toBe(1.3);
        expect(Math.abs(light.position[1] - 183.26)).toBeLessThanOrEqual(0.3);
        expect(Math.abs(light.position[2] - 64.77)).toBeLessThanOrEqual(0.3);
    });

    it('shows every required attribution, eMapa in full on phones too', async () => {
        vi.spyOn(window, 'matchMedia').mockImplementation((query) =>
            mediaQueryList(query, query === '(max-width: 767px)'),
        );

        const { fake } = await loadedMap();

        expect(fakeAttributionControls).toHaveLength(1);

        const { options } = fakeAttributionControls[0];

        expect(options).toEqual({
            compact: false,
            customAttribution: mapAttribution('/izvori'),
        });
        expect(options.customAttribution).toContain(
            '© eMapa (TELETEH DOO), izvor: Uprava za nekretnine Crne Gore',
        );
        expect(options.customAttribution).toContain(
            '<a href="/izvori">CEDIS, zakoni i svi izvori</a>',
        );
        expect(fake.addControl).toHaveBeenCalledWith(
            fakeAttributionControls[0],
            'bottom-left',
        );
        // The basemap and the building tiles carry their own credit.
        expect(fake.getStyle().sources.openmaptiles).toMatchObject({
            attribution: expect.stringContaining('OpenStreetMap contributors'),
        });
        expect(fake.getStyle().sources.buildings).toMatchObject({
            attribution: '© Overture Maps Foundation',
        });
    });

    it('lets the store fly the map', async () => {
        const { fake } = await loadedMap();

        useMapStore.getState().flyTo(19.2, 42.4);

        expect(fake.flyTo).toHaveBeenCalledTimes(1);
        expect(fake.flyTo).toHaveBeenCalledWith({
            center: [19.2, 42.4],
            zoom: 17.5,
            pitch: 55,
            bearing: -20,
            duration: 1600,
            essential: false,
        });
    });

    it('passes the zoom of a store flight on to the map', async () => {
        const { fake } = await loadedMap();

        useMapStore.getState().flyTo(19.2, 42.4, 18);

        expect(fake.flyTo).toHaveBeenCalledTimes(1);
        expect(fake.flyTo).toHaveBeenCalledWith({
            center: [19.2, 42.4],
            zoom: 18,
            pitch: 55,
            bearing: -20,
            duration: 1600,
            essential: false,
        });
    });

    it('keeps the zoom of a flight asked for before the map loaded', async () => {
        render(<MapView onReady={vi.fn<OnReady>()} />);

        const fake = await createdMap();

        useMapStore.getState().flyTo(19.2, 42.4, 18);

        act(() => fake.emit('load'));

        expect(fake.flyTo).toHaveBeenCalledTimes(1);
        expect(fake.flyTo).toHaveBeenCalledWith(
            expect.objectContaining({ center: [19.2, 42.4], zoom: 18 }),
        );
    });

    it('does not fly before the map has loaded', async () => {
        render(<MapView onReady={vi.fn<OnReady>()} />);

        const fake = await createdMap();

        useMapStore.getState().flyTo(19.2, 42.4);

        expect(fake.flyTo).not.toHaveBeenCalled();

        act(() => fake.emit('load'));

        expect(fake.flyTo).toHaveBeenCalledTimes(1);
        expect(fake.flyTo).toHaveBeenCalledWith(
            expect.objectContaining({ center: [19.2, 42.4], zoom: 17.5 }),
        );
    });

    it('unregisters on unmount so the next map gets the flight', async () => {
        const registerFlyTo = vi.spyOn(useMapStore.getState(), 'registerFlyTo');
        const { fake, view } = await loadedMap();

        expect(registerFlyTo).toHaveBeenLastCalledWith(expect.any(Function));

        view.unmount();

        expect(registerFlyTo).toHaveBeenLastCalledWith(null);
        expect(fake.remove).toHaveBeenCalledTimes(1);
        // The store lets go of the map before the map is destroyed.
        expect(registerFlyTo.mock.invocationCallOrder.at(-1)).toBeLessThan(
            fake.remove.mock.invocationCallOrder[0],
        );

        useMapStore.getState().flyTo(19.3, 42.5);

        expect(fake.flyTo).not.toHaveBeenCalled();
        expect(fake.jumpTo).not.toHaveBeenCalled();

        render(<MapView onReady={vi.fn<OnReady>()} />);

        const second = await createdMap(1);

        act(() => second.emit('load'));

        expect(second.flyTo).toHaveBeenCalledTimes(1);
        expect(second.flyTo).toHaveBeenCalledWith(
            expect.objectContaining({ center: [19.3, 42.5], zoom: 17.5 }),
        );
        expect(fake.flyTo).not.toHaveBeenCalled();
    });

    it('creates no map when it unmounts before the style arrives', async () => {
        let deliver: (response: Response) => void = () => {};

        fetchMock.mockImplementation(
            () =>
                new Promise<Response>((resolve) => {
                    deliver = resolve;
                }),
        );

        const onReady = vi.fn<OnReady>();
        const view = render(<MapView onReady={onReady} />);

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(1));

        view.unmount();

        await act(async () => {
            deliver(styleResponse());
            await Promise.resolve();
        });

        expect(fakeMaps).toHaveLength(0);
        expect(onReady).not.toHaveBeenCalled();
    });

    it('falls back to OpenFreeMap buildings when the tile probe hangs', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        pmtiles.getHeader.mockImplementation(() => new Promise(() => {}));

        const onReady = vi.fn<OnReady>();

        render(<MapView onReady={onReady} />);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(4999);
        });

        expect(fakeMaps).toHaveLength(0);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(1);
        });

        expect(fakeMaps).toHaveLength(1);

        const [fake] = fakeMaps;

        act(() => fake.emit('load'));

        expect(fake.getSource('buildings')).toBeUndefined();
        expect(fake.getLayer('buildings-3d')).toMatchObject({
            source: 'openmaptiles',
            'source-layer': 'building',
        });
        expect(onReady).toHaveBeenCalledWith(fake, 'fallback');
        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
    });

    it('uses the tiles when the probe answers just before its deadline', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });

        let answer: (header: unknown) => void = () => {};

        pmtiles.getHeader.mockImplementation(
            () =>
                new Promise((resolve) => {
                    answer = resolve;
                }),
        );

        const onReady = vi.fn<OnReady>();

        render(<MapView onReady={onReady} />);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(4999);
        });

        expect(fakeMaps).toHaveLength(0);

        await act(async () => {
            answer({ minZoom: 14, maxZoom: 16 });
            await vi.advanceTimersByTimeAsync(0);
        });

        expect(fakeMaps).toHaveLength(1);

        const [fake] = fakeMaps;

        act(() => fake.emit('load'));

        expect(onReady).toHaveBeenCalledWith(fake, 'pmtiles');
        // The deadline is not left running behind the answer.
        expect(vi.getTimerCount()).toBe(0);
    });

    it('still reports a failed basemap while the tile probe hangs', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        pmtiles.getHeader.mockImplementation(() => new Promise(() => {}));
        fetchMock.mockImplementation(() =>
            Promise.reject(new TypeError('Failed to fetch')),
        );

        render(<MapView onReady={vi.fn<OnReady>()} />);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(5000);
        });

        expect(screen.getByRole('alert')).toHaveTextContent(
            'Podloga mape se ne učitava',
        );
        expect(fakeMaps).toHaveLength(0);
    });

    it('drops the probe deadline when it unmounts while the probe hangs', async () => {
        vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
        pmtiles.getHeader.mockImplementation(() => new Promise(() => {}));

        const onReady = vi.fn<OnReady>();
        const view = render(<MapView onReady={onReady} />);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(100);
        });

        view.unmount();

        expect(vi.getTimerCount()).toBe(0);

        await act(async () => {
            await vi.advanceTimersByTimeAsync(10000);
        });

        expect(fakeMaps).toHaveLength(0);
        expect(onReady).not.toHaveBeenCalled();
    });

    it('says so when the browser cannot create the map', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});
        const registerFlyTo = vi.spyOn(useMapStore.getState(), 'registerFlyTo');
        const failure = new Error('WebGL2 is required to display this map.');

        failNextFakeMap(failure);

        const onReady = vi.fn<OnReady>();
        const view = render(<MapView onReady={onReady} />);

        const notice = await screen.findByRole('alert');

        expect(notice).toHaveTextContent('Mapa ne može da se prikaže');
        expect(notice).toHaveTextContent(
            'Pregledač nije uspio da pokrene 3D prikaz mape. Pokušaj ponovo ili otvori stranicu u drugom pregledaču.',
        );
        // Not the basemap's fault: its notice would send the user waiting.
        expect(notice).not.toHaveTextContent('OpenFreeMap');
        expect(fakeMaps).toHaveLength(0);
        expect(onReady).not.toHaveBeenCalled();
        expect(registerFlyTo).not.toHaveBeenCalled();
        // The cause stays findable in the console.
        expect(logged).toHaveBeenCalledWith(failure);

        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));

        const fake = await createdMap();

        act(() => fake.emit('load'));

        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(onReady).toHaveBeenCalledWith(fake, 'pmtiles');
        expect(fetchMock).toHaveBeenCalledTimes(2);

        view.unmount();

        expect(fake.remove).toHaveBeenCalledTimes(1);
    });

    it('unmounts cleanly after the map could not be created', async () => {
        vi.spyOn(console, 'error').mockImplementation(() => {});

        const registerFlyTo = vi.spyOn(useMapStore.getState(), 'registerFlyTo');

        failNextFakeMap(new Error('WebGL2 is required to display this map.'));

        const view = render(<MapView onReady={vi.fn<OnReady>()} />);

        await screen.findByRole('alert');

        expect(() => view.unmount()).not.toThrow();
        // There is no map whose flight could be unregistered.
        expect(registerFlyTo).not.toHaveBeenCalled();
    });

    it('says so when a design colour is missing, instead of an empty surface', async () => {
        const logged = vi.spyOn(console, 'error').mockImplementation(() => {});

        document.documentElement.style.removeProperty('--color-map-land');

        render(<MapView onReady={vi.fn<OnReady>()} />);

        expect(await screen.findByRole('alert')).toHaveTextContent(
            'Mapa ne može da se prikaže',
        );
        expect(fakeMaps).toHaveLength(0);
        expect(logged).toHaveBeenCalledWith(
            new Error('Missing design token --color-map-land'),
        );
    });

    it('offers a retry when the basemap style fails', async () => {
        fetchMock.mockImplementationOnce(() =>
            Promise.reject(new TypeError('Failed to fetch')),
        );

        const onReady = vi.fn<OnReady>();

        render(<MapView onReady={onReady} />);

        const notice = await screen.findByRole('alert');

        expect(notice).toHaveTextContent('Podloga mape se ne učitava');
        expect(notice).toHaveTextContent(
            'OpenFreeMap trenutno ne odgovara. Pokušaj ponovo za koji minut.',
        );
        expect(fakeMaps).toHaveLength(0);
        expect(fetchMock).toHaveBeenCalledTimes(1);

        fireEvent.click(screen.getByRole('button', { name: 'Pokušaj ponovo' }));

        await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));

        const fake = await createdMap();

        act(() => fake.emit('load'));

        expect(screen.queryByRole('alert')).not.toBeInTheDocument();
        expect(onReady).toHaveBeenCalledWith(fake, 'pmtiles');
    });

    it.each([
        [
            'an error status',
            () => new Response('Service Unavailable', { status: 503 }),
        ],
        ['a body that is not JSON', () => new Response('<html></html>')],
        ['JSON that is not a style', () => new Response('{"message":"no"}')],
    ])(
        'offers a retry when the basemap answers with %s',
        async (_name, respond) => {
            fetchMock.mockImplementation(() => Promise.resolve(respond()));

            render(<MapView onReady={vi.fn<OnReady>()} />);

            expect(await screen.findByRole('alert')).toHaveTextContent(
                'Podloga mape se ne učitava',
            );
            expect(fakeMaps).toHaveLength(0);
        },
    );
});
