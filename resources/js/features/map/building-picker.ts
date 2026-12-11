import type { Map as MapLibreMap, PointLike } from 'maplibre-gl';
import { ApiError, apiGet } from '@/lib/api';
import { at } from '@/routes/api/buildings';
import type { BuildingAtResponse } from '@/types/contracts';
import { LAYER } from './constants';
import type { LngLat } from './geo';

/** The building tile under a point: its id and the height it is drawn with. */
export type TileHit = { id: string; renderHeight: number | null } | null;

export type PickResult =
    | { kind: 'found'; building: BuildingAtResponse; tile: TileHit }
    | { kind: 'missing'; lngLat: LngLat }
    | { kind: 'error'; status: number | null; lngLat: LngLat };

export type BuildingPicker = {
    /** `null` when a newer pick started (or `cancel` ran) in the meantime. */
    pick(lngLat: LngLat, tile: TileHit): Promise<PickResult | null>;
    /** Drop the answer still on its way. */
    cancel(): void;
};

/**
 * Asks for the building at a clicked place. Only the newest click counts:
 * an answer that arrives after a newer click is dropped, so it can neither
 * replace the newer selection nor open "no building" over it. The id of the
 * building tile under the click goes along: in a tilted view the clicked
 * place is the ground behind a tall building, not the building itself.
 */
export function createBuildingPicker(
    fetchBuilding: (
        lat: number,
        lng: number,
        buildingId: string | null,
    ) => Promise<BuildingAtResponse>,
): BuildingPicker {
    let newest = 0;

    return {
        async pick(lngLat, tile) {
            const turn = ++newest;

            try {
                const building = await fetchBuilding(
                    lngLat[1],
                    lngLat[0],
                    tile?.id ?? null,
                );

                return turn === newest
                    ? { kind: 'found', building, tile }
                    : null;
            } catch (error) {
                if (turn !== newest) {
                    return null;
                }

                // Anything but an API answer is the network: no status.
                const status = error instanceof ApiError ? error.status : null;

                return status === 404
                    ? { kind: 'missing', lngLat }
                    : { kind: 'error', status, lngLat };
            }
        },
        cancel() {
            newest++;
        },
    };
}

function round6(value: number): number {
    return Math.round(value * 1e6) / 1e6;
}

export function fetchBuildingAt(
    lat: number,
    lng: number,
    buildingId: string | null = null,
): Promise<BuildingAtResponse> {
    return apiGet<BuildingAtResponse>(at.url(), {
        lat: round6(lat),
        lng: round6(lng),
        ...(buildingId === null ? {} : { building_id: buildingId }),
    });
}

/**
 * The topmost building tile at a screen point. `null` over bare ground and
 * over the basemap fallback, whose buildings carry no id.
 */
export function tileHitAt(
    map: Pick<MapLibreMap, 'queryRenderedFeatures'>,
    point: PointLike,
): TileHit {
    const [feature] = map.queryRenderedFeatures(point, {
        layers: [LAYER.buildings],
    });
    const id: unknown = feature?.properties.id;
    const height: unknown = feature?.properties.render_height;

    if (typeof id !== 'string' || id === '') {
        return null;
    }

    return {
        id,
        renderHeight:
            typeof height === 'number' && Number.isFinite(height)
                ? height
                : null,
    };
}
