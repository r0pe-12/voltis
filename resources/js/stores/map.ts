import type * as GeoJSON from 'geojson';
import { create } from 'zustand';
import type { BuildingAtResponse } from '@/types/contracts';

/** Moves the camera of the mounted map; registered by the map itself. */
export type FlyToHandler = (lng: number, lat: number, zoom?: number) => void;

export type MapState = {
    selection:
        | { kind: 'building'; building: BuildingAtResponse }
        | { kind: 'drawn'; polygon: GeoJSON.Polygon }
        | null;
    /**
     * Only a roof side the user explicitly turned or confirmed
     * (0 = south, −90 = east, 90 = west); null = the server computes it.
     */
    aspectDeg: number | null;
    mode: 'browse' | 'draw';
    highlightedId: string | null;
    /** Selects a building; `mode` and `aspectDeg` stay as they are. */
    select(building: BuildingAtResponse): void;
    /** Clears the selection and `aspectDeg` and returns to browsing. */
    clear(): void;
    setAspect(deg: number | null): void;
    startDrawing(): void;
    /** Selects the drawn roof and returns to browsing. */
    finishDrawing(polygon: GeoJSON.Polygon): void;
    /**
     * Flies the registered map. Without a map the latest call is kept and
     * runs as soon as a map registers (landing → `/mapa` hand-off).
     */
    flyTo(lng: number, lat: number, zoom?: number): void;
    /** The map registers on load and calls `registerFlyTo(null)` on unmount. */
    registerFlyTo(handler: FlyToHandler | null): void;
    highlight(id: string | null): void;
};

type FlyToArguments = [lng: number, lat: number, zoom?: number];

let registeredFlyTo: FlyToHandler | null = null;

let pendingFlight: FlyToArguments | null = null;

function flightArguments(
    lng: number,
    lat: number,
    zoom?: number,
): FlyToArguments {
    return zoom === undefined ? [lng, lat] : [lng, lat, zoom];
}

export const useMapStore = create<MapState>()((set) => ({
    selection: null,
    aspectDeg: null,
    mode: 'browse',
    highlightedId: null,
    select: (building) => set({ selection: { kind: 'building', building } }),
    clear: () => set({ selection: null, aspectDeg: null, mode: 'browse' }),
    setAspect: (deg) => set({ aspectDeg: deg }),
    startDrawing: () => set({ mode: 'draw' }),
    finishDrawing: (polygon) =>
        set({ selection: { kind: 'drawn', polygon }, mode: 'browse' }),
    flyTo: (lng, lat, zoom) => {
        const flight = flightArguments(lng, lat, zoom);

        if (registeredFlyTo === null) {
            pendingFlight = flight;

            return;
        }

        registeredFlyTo(...flight);
    },
    registerFlyTo: (handler) => {
        registeredFlyTo = handler;

        if (handler === null || pendingFlight === null) {
            return;
        }

        const flight = pendingFlight;
        pendingFlight = null;
        handler(...flight);
    },
    highlight: (id) => set({ highlightedId: id }),
}));
