import { Head, router } from '@inertiajs/react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useEffect, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { APP_HEADER_HEIGHT } from '@/components/app-header';
import { AspectHandle } from '@/features/map/aspect-handle';
import {
    createBuildingPicker,
    fetchBuildingAt,
} from '@/features/map/building-picker';
import type { TileHit } from '@/features/map/building-picker';
import type { BuildingTilesMode } from '@/features/map/building-tiles';
import { mapPadding } from '@/features/map/camera';
import { ClickMarker } from '@/features/map/click-marker';
import type { LngLat } from '@/features/map/geo';
import { MapNotice } from '@/features/map/map-notice';
import type { MapNoticeTone } from '@/features/map/map-notice';
import { MapView } from '@/features/map/map-view';
import { selectionKey } from '@/features/map/roof-candidate';
import { RoofPanel } from '@/features/map/roof-panel';
import { mergeSources } from '@/features/map/sources';
import { readMapTokens } from '@/features/map/tokens';
import type { MapTokens } from '@/features/map/tokens';
import { handleAt, useAspectDrag } from '@/features/map/use-aspect-drag';
import { useBuildingClick } from '@/features/map/use-building-click';
import { useIsMobile } from '@/features/map/use-is-mobile';
import { useProjectedPoint } from '@/features/map/use-projected-point';
import { useRoofChoice } from '@/features/map/use-roof-choice';
import { useRoofParameters } from '@/features/map/use-roof-parameters';
import {
    selectionView,
    useSelectedRoof,
} from '@/features/map/use-selected-roof';
import type { ClickHit } from '@/features/map/use-selected-roof';
import { useSelectionLayers } from '@/features/map/use-selection-layers';
import { details } from '@/routes/assess';
import { useChatStore } from '@/stores/chat';
import { useMapStore } from '@/stores/map';

type ReadyMap = {
    map: MapLibreMap;
    tiles: BuildingTilesMode;
    tokens: MapTokens;
};

type Click = { lngLat: LngLat; ring: boolean };

type Notice = { tone: MapNoticeTone; lngLat: LngLat };

// The map fills the viewport under the header, whose height changes at `md`.
const HEADER_HEIGHT = {
    '--header-height': `${APP_HEADER_HEIGHT.base}px`,
    '--header-height-md': `${APP_HEADER_HEIGHT.md}px`,
} as CSSProperties;

function noticeTone(status: number | null): MapNoticeTone {
    return status === 429 ? 'throttled' : 'error';
}

/** Everything that needs a loaded map: clicks, the selection and the cards. */
function MapScene({ ready }: { ready: ReadyMap }) {
    const { map, tokens } = ready;
    const isMobile = useIsMobile();
    const chatOpen = useChatStore((state) => state.open);
    const mode = useMapStore((state) => state.mode);
    const [picker] = useState(() => createBuildingPicker(fetchBuildingAt));
    const clickHitRef = useRef<ClickHit | null>(null);
    const [click, setClick] = useState<Click | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const noticeAnchor = useProjectedPoint(map, notice?.lngLat ?? null);

    // An answer that arrives after the page is gone must not select anything.
    useEffect(() => () => picker.cancel(), [picker]);

    const roof = useSelectedRoof(map, clickHitRef, () =>
        mapPadding({
            isMobile,
            panelOpen: true,
            chatOpen,
            viewportHeight: window.innerHeight,
        }),
    );

    const choice = useRoofChoice(roof?.candidate ?? null);
    const parameters = useRoofParameters();

    useSelectionLayers(
        map,
        roof && selectionView(roof, choice.aspectDeg),
        tokens,
    );
    useAspectDrag(map, roof?.candidate.polygon ?? null, choice.turn);

    async function pickBuilding(lngLat: LngLat, tile: TileHit): Promise<void> {
        setNotice(null);
        setClick({ lngLat, ring: false });

        const result = await picker.pick(lngLat, tile);

        if (result === null) {
            return;
        }

        if (result.kind === 'found') {
            const { building } = result;
            const store = useMapStore.getState();

            clickHitRef.current = {
                key: selectionKey({ kind: 'building', building }),
                tile: result.tile,
            };
            setClick(null);
            store.select(building);
            // A new building: its side is computed until the user turns it (M13).
            store.setAspect(null);

            return;
        }

        setClick({ lngLat, ring: result.kind === 'missing' });
        setNotice({
            tone:
                result.kind === 'missing'
                    ? 'missing'
                    : noticeTone(result.status),
            lngLat,
        });
    }

    useBuildingClick(map, mode === 'browse', (lngLat, tile) => {
        // A click on the handle of the arrow is a short drag, not a pick.
        if (handleAt(map, map.project(lngLat))) {
            return;
        }

        void pickBuilding(lngLat, tile);
    });

    function closeNotice(): void {
        setNotice(null);
        setClick(null);
    }

    function continueToDetails(): void {
        // The selection and a turned side stay in the map store for Detalji krova.
        choice.handOver();
        router.visit(details.url());
    }

    return (
        <>
            {click !== null && (
                <ClickMarker
                    map={map}
                    lngLat={click.lngLat}
                    ring={click.ring}
                />
            )}
            {notice !== null && (
                <MapNotice
                    tone={notice.tone}
                    anchor={noticeAnchor}
                    onClose={closeNotice}
                />
            )}
            {roof !== null && (
                <AspectHandle
                    map={map}
                    polygon={roof.candidate.polygon}
                    aspectDeg={choice.aspectDeg}
                    onChange={choice.turn}
                />
            )}
            {roof !== null && !chatOpen && (
                <RoofPanel
                    candidate={roof.candidate}
                    aspectDeg={choice.aspectDeg}
                    aspectSrc={choice.aspectSrc}
                    roofType={choice.roofType}
                    sources={mergeSources(
                        roof.candidate.sources,
                        parameters.sources,
                    )}
                    variant={isMobile ? 'sheet' : 'desktop'}
                    onRoofTypeChange={choice.chooseRoofType}
                    onAspectReset={choice.resetAspect}
                    onContinue={continueToDetails}
                    onClear={() => useMapStore.getState().clear()}
                />
            )}
        </>
    );
}

export default function MapPage() {
    const [ready, setReady] = useState<ReadyMap | null>(null);

    return (
        <>
            <Head title="Mapa" />
            <div
                style={HEADER_HEIGHT}
                data-tiles={ready?.tiles}
                className="relative h-[calc(100svh-var(--header-height))] overflow-hidden md:h-[calc(100svh-var(--header-height-md))]"
            >
                <h1 className="sr-only">Mapa</h1>
                <MapView
                    className="size-full"
                    onReady={(map, tiles) =>
                        setReady({ map, tiles, tokens: readMapTokens() })
                    }
                />
                {ready !== null && <MapScene ready={ready} />}
            </div>
        </>
    );
}
