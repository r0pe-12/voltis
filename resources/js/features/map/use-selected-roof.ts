import type { Map as MapLibreMap, PaddingOptions } from 'maplibre-gl';
import {
    useEffect,
    useEffectEvent,
    useLayoutEffect,
    useMemo,
    useState,
} from 'react';
import { useMapStore } from '@/stores/map';
import { tileHitAt } from './building-picker';
import type { TileHit } from './building-picker';
import { prefersReducedMotion } from './camera';
import { SELECTED_ZOOM } from './constants';
import { outerRing, ringCentroid } from './geo';
import type { LngLat } from './geo';
import { candidateFromSelection, selectionKey } from './roof-candidate';
import type { MapSelection, RoofCandidate } from './roof-candidate';
import type { SelectionView } from './use-selection-layers';

/** The tile a click hit, remembered by the page just before it selects. */
export type ClickHit = { key: string; tile: TileHit };

export type SelectedRoof = {
    key: string;
    kind: 'building' | 'drawn';
    candidate: RoofCandidate;
    tile: TileHit;
};

type Held = {
    /** The key and the outline: two parts of one building share only the key. */
    identity: string;
    key: string;
    kind: 'building' | 'drawn';
    candidate: RoofCandidate;
    centre: LngLat;
    /** Known without looking at the map: an Overture tile carries the GERS id. */
    knownTile: TileHit;
};

const CAMERA_DURATION_MS = 600;

function hold(selection: MapSelection | null): Held | null {
    if (selection === null) {
        return null;
    }

    const candidate = candidateFromSelection(selection);
    const ring = outerRing(candidate.polygon);

    // Nothing can be drawn or measured from a broken outline.
    if (ring === null) {
        return null;
    }

    const key = selectionKey(selection);

    return {
        identity: `${key}|${JSON.stringify(candidate.polygon.coordinates)}`,
        key,
        kind: selection.kind,
        candidate,
        centre: ringCentroid(ring),
        knownTile:
            candidate.source === 'overture' && candidate.buildingId !== null
                ? { id: candidate.buildingId, renderHeight: null }
                : null,
    };
}

/**
 * The one way from `useMapStore.selection` to what the map shows (M9): a
 * click, the search, a drawn roof, the chat and a selection found on return
 * to the map all end up here. Moves the camera to a selected building and
 * finds the tile to hide under it. It never touches `aspectDeg`: only the
 * user's own choice on the map resets that.
 */
export function useSelectedRoof(
    map: MapLibreMap | null,
    clickHitRef: { current: ClickHit | null },
    padding: () => PaddingOptions,
): SelectedRoof | null {
    const selection = useMapStore((state) => state.selection);
    const next = useMemo(() => hold(selection), [selection]);
    const [held, setHeld] = useState(next);
    const [found, setFound] = useState<{
        identity: string;
        tile: TileHit;
    } | null>(null);
    const cameraPadding = useEffectEvent(padding);

    // The same building selected again (the chat repeats itself) keeps the
    // roof it has, so nothing downstream runs twice.
    if (held?.identity !== next?.identity) {
        setHeld(next);
    }

    const tileFound = held !== null && found?.identity === held.identity;
    const tile = tileFound ? found.tile : (held?.knownTile ?? null);

    // Before paint, so the clicked tile never shows through the selection.
    useLayoutEffect(() => {
        const hit = clickHitRef.current;

        if (held !== null && hit !== null && hit.key === held.key) {
            setFound({ identity: held.identity, tile: hit.tile });
        }
    }, [held, clickHitRef]);

    useEffect(() => {
        if (map === null || held === null || held.kind !== 'building') {
            return;
        }

        const camera = {
            center: held.centre,
            zoom: Math.max(map.getZoom(), SELECTED_ZOOM),
            padding: cameraPadding(),
        };

        if (prefersReducedMotion()) {
            map.jumpTo(camera);

            return;
        }

        map.easeTo({ ...camera, duration: CAMERA_DURATION_MS });
    }, [map, held]);

    // An eMapa building nobody clicked (the chat): its tile is whatever is
    // drawn under its centre once the camera has arrived.
    useEffect(() => {
        if (
            map === null ||
            held === null ||
            held.kind !== 'building' ||
            held.knownTile !== null ||
            tileFound
        ) {
            return;
        }

        const look = (): void => {
            setFound({
                identity: held.identity,
                tile: tileHitAt(map, map.project(held.centre)),
            });
        };

        map.once('idle', look);

        return () => {
            map.off('idle', look);
        };
    }, [map, held, tileFound]);

    return useMemo(
        () =>
            held === null
                ? null
                : {
                      key: held.key,
                      kind: held.kind,
                      candidate: held.candidate,
                      tile,
                  },
        [held, tile],
    );
}

/** What the selection layers draw for a roof whose side is `aspectDeg`. */
export function selectionView(
    roof: SelectedRoof,
    aspectDeg: number,
): SelectionView {
    const { kind, candidate, tile } = roof;

    return {
        kind,
        polygon: candidate.polygon,
        aspectDeg,
        roofHeightM:
            kind === 'drawn'
                ? 0
                : (candidate.heightM?.value ?? tile?.renderHeight ?? 0),
        hiddenTileId: kind === 'building' ? (tile?.id ?? null) : null,
    };
}
