import type { Map as MapLibreMap } from 'maplibre-gl';
import { vi } from 'vite-plus/test';

/**
 * A stand-in for `maplibregl.Map` in vitest: jsdom has no WebGL. Every call is
 * recorded (`vi.fn`), sources and layers are kept so `getSource`, `getLayer`
 * and `getStyle` answer like the real map, and `emit` plays map events.
 */

type Listener = (payload?: unknown) => void;

type Registration = { listener: Listener; once: boolean };

export type FakeLayer = { id: string; type?: string } & Record<string, unknown>;

export type FakeSource = { spec: unknown; setData: ReturnType<typeof vi.fn> };

export type FakeFeature = { properties: Record<string, unknown> } & Record<
    string,
    unknown
>;

export type FakeMapOptions = {
    container?: HTMLElement | string;
    style?: unknown;
    zoom?: number;
    pitch?: number;
    bearing?: number;
} & Record<string, unknown>;

type FakeStyle = {
    version: 8;
    sources: Record<string, unknown>;
    layers: FakeLayer[];
};

type FakePadding = { top: number; bottom: number; left: number; right: number };

/** Every map created since the last reset: a remounted view makes a second one. */
export const fakeMaps: FakeMap[] = [];

export const fakeMarkers: FakeMarker[] = [];

export const fakeAttributionControls: FakeAttributionControl[] = [];

let nextMapFailure: Error | null = null;

/**
 * Make the next `new Map(…)` throw, as MapLibre does when the browser gives it
 * no WebGL2 context.
 */
export function failNextFakeMap(error: Error): void {
    nextMapFailure = error;
}

/** Forget the instances of the previous test. */
export function resetFakeMaps(): void {
    fakeMaps.length = 0;
    fakeMarkers.length = 0;
    fakeAttributionControls.length = 0;
    nextMapFailure = null;
}

function isRecord(value: unknown): value is Record<string, unknown> {
    return typeof value === 'object' && value !== null;
}

function isLayer(value: unknown): value is FakeLayer {
    return isRecord(value) && typeof value.id === 'string';
}

function fakeHandler() {
    return {
        enable: vi.fn<() => void>(),
        disable: vi.fn<() => void>(),
    };
}

/** `(type, listener)` or the layer form `(type, layerId, listener)`. */
function listenerOf(rest: unknown[]): Listener | undefined {
    const last = rest.at(-1);

    return typeof last === 'function' ? (last as Listener) : undefined;
}

export class FakeMap {
    readonly options: FakeMapOptions;

    readonly dragPan = fakeHandler();

    readonly doubleClickZoom = fakeHandler();

    private readonly listeners = new Map<string, Registration[]>();

    private readonly sources = new Map<string, FakeSource>();

    private layers: FakeLayer[] = [];

    private padding: FakePadding = { top: 0, bottom: 0, left: 0, right: 0 };

    private readonly canvas = document.createElement('canvas');

    constructor(options: FakeMapOptions = {}) {
        if (nextMapFailure !== null) {
            const failure = nextMapFailure;

            nextMapFailure = null;

            throw failure;
        }

        this.options = options;

        // The style the map is created with is there before `load`.
        if (isRecord(options.style)) {
            const { sources, layers } = options.style;

            if (isRecord(sources)) {
                for (const [id, spec] of Object.entries(sources)) {
                    this.sources.set(id, { spec, setData: vi.fn() });
                }
            }

            if (Array.isArray(layers)) {
                this.layers = layers.filter(isLayer);
            }
        }

        fakeMaps.push(this);
    }

    /**
     * Play a map event to the `on` and `once` listeners. MapLibre always
     * hands a listener an event object, so a bare `emit('idle')` does too.
     */
    emit(event: string, payload: unknown = { type: event }): void {
        const registrations = this.listeners.get(event) ?? [];

        this.listeners.set(
            event,
            registrations.filter((registration) => !registration.once),
        );

        for (const { listener } of registrations) {
            listener(payload);
        }
    }

    /** How many listeners an event has: a hook that cleaned up leaves none. */
    listenerCount(event: string): number {
        return this.listeners.get(event)?.length ?? 0;
    }

    private listen(event: string, listener: Listener, once: boolean): void {
        this.listeners.set(event, [
            ...(this.listeners.get(event) ?? []),
            { listener, once },
        ]);
    }

    private unlisten(event: string, listener: Listener): void {
        this.listeners.set(
            event,
            (this.listeners.get(event) ?? []).filter(
                (registration) => registration.listener !== listener,
            ),
        );
    }

    on = vi.fn((event: string, ...rest: unknown[]) => {
        const listener = listenerOf(rest);

        if (listener !== undefined) {
            this.listen(event, listener, false);
        }

        return {
            unsubscribe: () => {
                if (listener !== undefined) {
                    this.unlisten(event, listener);
                }
            },
        };
    });

    off = vi.fn((event: string, ...rest: unknown[]): FakeMap => {
        const listener = listenerOf(rest);

        if (listener !== undefined) {
            this.unlisten(event, listener);
        }

        return this;
    });

    /** Without a listener it is a promise of the event, as in MapLibre. */
    once = vi.fn(
        (event: string, ...rest: unknown[]): FakeMap | Promise<unknown> => {
            const listener = listenerOf(rest);

            if (listener === undefined) {
                return new Promise((resolve) => {
                    this.listen(event, resolve, true);
                });
            }

            this.listen(event, listener, true);

            return this;
        },
    );

    addSource = vi.fn((id: string, spec: unknown): FakeMap => {
        if (this.sources.has(id)) {
            throw new Error(`Source "${id}" already exists.`);
        }

        this.sources.set(id, { spec, setData: vi.fn() });

        return this;
    });

    /** `undefined` until the source is added; then the same object every time. */
    getSource = vi.fn((id: string): FakeSource | undefined =>
        this.sources.get(id),
    );

    removeSource = vi.fn((id: string): FakeMap => {
        this.sources.delete(id);

        return this;
    });

    addLayer = vi.fn((layer: FakeLayer, beforeId?: string): FakeMap => {
        // MapLibre only reports this; here it fails the test that adds twice.
        if (this.layers.some((existing) => existing.id === layer.id)) {
            throw new Error(`Layer "${layer.id}" already exists.`);
        }

        const before = this.layers.findIndex(
            (existing) => existing.id === beforeId,
        );

        if (before === -1) {
            this.layers.push(layer);
        } else {
            this.layers.splice(before, 0, layer);
        }

        return this;
    });

    getLayer = vi.fn((id: string): FakeLayer | undefined =>
        this.layers.find((layer) => layer.id === id),
    );

    removeLayer = vi.fn((id: string): FakeMap => {
        this.layers = this.layers.filter((layer) => layer.id !== id);

        return this;
    });

    setFilter = vi.fn((_layerId: string, _filter?: unknown): FakeMap => this);

    setPaintProperty = vi.fn(
        (_layerId: string, _name: string, _value: unknown): FakeMap => this,
    );

    setLayoutProperty = vi.fn(
        (_layerId: string, _name: string, _value: unknown): FakeMap => this,
    );

    setTerrain = vi.fn((_terrain: unknown): FakeMap => this);

    setSky = vi.fn((_sky: unknown): FakeMap => this);

    setLight = vi.fn((_light: unknown): FakeMap => this);

    addControl = vi.fn(
        (_control: unknown, _position?: string): FakeMap => this,
    );

    flyTo = vi.fn((_options: unknown): FakeMap => this);

    jumpTo = vi.fn((_options: unknown): FakeMap => this);

    easeTo = vi.fn((_options: unknown): FakeMap => this);

    zoomIn = vi.fn((_options?: unknown): FakeMap => this);

    zoomOut = vi.fn((_options?: unknown): FakeMap => this);

    resetNorth = vi.fn((_options?: unknown): FakeMap => this);

    getZoom = vi.fn((): number => this.options.zoom ?? 0);

    getPitch = vi.fn((): number => this.options.pitch ?? 0);

    getBearing = vi.fn((): number => this.options.bearing ?? 0);

    project = vi.fn((_lngLat: unknown): { x: number; y: number } => ({
        x: 0,
        y: 0,
    }));

    unproject = vi.fn((_point: unknown): { lng: number; lat: number } => ({
        lng: 0,
        lat: 0,
    }));

    queryRenderedFeatures = vi.fn(
        (_geometry?: unknown, _options?: unknown): FakeFeature[] => [],
    );

    setPadding = vi.fn((padding: Partial<FakePadding>): FakeMap => {
        this.padding = { top: 0, bottom: 0, left: 0, right: 0, ...padding };

        return this;
    });

    getPadding = vi.fn((): FakePadding => ({ ...this.padding }));

    getStyle = vi.fn((): FakeStyle => ({
        version: 8,
        sources: Object.fromEntries(
            [...this.sources].map(([id, source]) => [id, source.spec]),
        ),
        layers: [...this.layers],
    }));

    getCanvas = vi.fn((): HTMLCanvasElement => this.canvas);

    getContainer = vi.fn((): HTMLElement | undefined =>
        typeof this.options.container === 'string'
            ? undefined
            : this.options.container,
    );

    resize = vi.fn((): FakeMap => this);

    remove = vi.fn((): void => {
        this.listeners.clear();
    });
}

export class FakeMarker {
    readonly options: { element?: HTMLElement } & Record<string, unknown>;

    lngLat: unknown = null;

    private readonly element: HTMLElement;

    constructor(
        options: { element?: HTMLElement } & Record<string, unknown> = {},
    ) {
        this.options = options;
        this.element = options.element ?? document.createElement('div');
        fakeMarkers.push(this);
    }

    setLngLat = vi.fn((lngLat: unknown): FakeMarker => {
        this.lngLat = lngLat;

        return this;
    });

    addTo = vi.fn((_map: unknown): FakeMarker => this);

    remove = vi.fn((): FakeMarker => this);

    getElement = vi.fn((): HTMLElement => this.element);
}

export type FakeAttributionOptions = {
    compact?: boolean;
    customAttribution?: string | string[];
};

/** Only remembers what it was built with. */
export class FakeAttributionControl {
    readonly options: FakeAttributionOptions;

    constructor(options: FakeAttributionOptions = {}) {
        this.options = options;
        fakeAttributionControls.push(this);
    }
}

/**
 * The module for `vi.mock('maplibre-gl', …)`:
 * `vi.mock('maplibre-gl', async () => (await import('./test-utils/fake-map')).fakeMapLibre())`.
 */
export function fakeMapLibre() {
    return {
        Map: FakeMap,
        Marker: FakeMarker,
        AttributionControl: FakeAttributionControl,
        addProtocol: vi.fn(),
        setWorkerUrl: vi.fn(),
    };
}

/** Hand the fake to code that is typed for the real map. */
export function asMap(fake: FakeMap): MapLibreMap {
    return fake as unknown as MapLibreMap;
}
