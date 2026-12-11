import { Head, router } from '@inertiajs/react';
import { Info, PencilLine, X } from 'lucide-react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { motion } from 'motion/react';
import { useEffect, useReducer, useRef, useState } from 'react';
import type { CSSProperties } from 'react';
import { APP_HEADER_HEIGHT } from '@/components/app-header';
import { Button } from '@/components/ui/button';
import { AspectHandle } from '@/features/map/aspect-handle';
import {
    createBuildingPicker,
    fetchBuildingAt,
} from '@/features/map/building-picker';
import type { TileHit } from '@/features/map/building-picker';
import type { BuildingTilesMode } from '@/features/map/building-tiles';
import { mapPadding } from '@/features/map/camera';
import { ClickMarker } from '@/features/map/click-marker';
import { DURATION_S } from '@/features/map/constants';
import { drawnPolygon, drawReducer, EMPTY_DRAW } from '@/features/map/draw';
import { DrawToolbar } from '@/features/map/draw-toolbar';
import type { LngLat } from '@/features/map/geo';
import type { PlaceCandidate } from '@/features/map/geocode';
import { MapNotice } from '@/features/map/map-notice';
import type { MapNoticeTone } from '@/features/map/map-notice';
import { MapView } from '@/features/map/map-view';
import { selectionKey } from '@/features/map/roof-candidate';
import { RoofPanel } from '@/features/map/roof-panel';
import { SearchBox } from '@/features/map/search-box';
import { mergeSources } from '@/features/map/sources';
import { readMapTokens } from '@/features/map/tokens';
import type { MapTokens } from '@/features/map/tokens';
import { handleAt, useAspectDrag } from '@/features/map/use-aspect-drag';
import { useBuildingClick } from '@/features/map/use-building-click';
import { useDrawLayers } from '@/features/map/use-draw-layers';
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
import { cn } from '@/lib/utils';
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

const DRAW_TOGGLE = 'h-11 gap-2 px-4 text-sm font-semibold shadow-md';

/** The way into drawing a roof and out of it, to the right of the search. */
function DrawToggle({
    drawing,
    onStart,
    onStop,
}: {
    drawing: boolean;
    onStart: () => void;
    onStop: () => void;
}) {
    if (drawing) {
        return (
            <Button
                type="button"
                onClick={onStop}
                className={cn(
                    DRAW_TOGGLE,
                    'bg-ink-950 text-white hover:bg-ink-800',
                )}
            >
                <X aria-hidden="true" className="size-4.5" />
                Prekini crtanje
            </Button>
        );
    }

    return (
        <Button
            type="button"
            onClick={onStart}
            className={cn(DRAW_TOGGLE, 'bg-card text-ink-950 hover:bg-ink-50')}
        >
            <PencilLine aria-hidden="true" className="size-4.5" />
            Nacrtaj krov
        </Button>
    );
}

/** Under the search while a roof is drawn where no building is mapped. */
function DrawInfo() {
    return (
        <motion.div
            role="status"
            className="absolute top-23 left-6 flex w-110 gap-3 rounded-lg bg-info-soft p-3.5 text-sm leading-5"
            initial={{ opacity: 0 }}
            animate={{ opacity: 1 }}
            transition={{ duration: DURATION_S.base }}
        >
            <Info aria-hidden="true" className="size-5 shrink-0 text-info" />
            <div>
                <p className="font-semibold text-info">
                    Na ovom mjestu nema ucrtane zgrade
                </p>
                <p className="mt-0.5 text-ink-700">
                    Nacrtaj obris krova sam — procjena radi isto kao za ucrtane
                    zgrade.
                </p>
            </div>
        </motion.div>
    );
}

/** Everything that needs a loaded map: clicks, the selection and the cards. */
function MapScene({ ready }: { ready: ReadyMap }) {
    const { map, tokens } = ready;
    const isMobile = useIsMobile();
    const chatOpen = useChatStore((state) => state.open);
    const mode = useMapStore((state) => state.mode);
    const drawing = mode === 'draw';
    const [picker] = useState(() => createBuildingPicker(fetchBuildingAt));
    const clickHitRef = useRef<ClickHit | null>(null);
    const [click, setClick] = useState<Click | null>(null);
    const [notice, setNotice] = useState<Notice | null>(null);
    const noticeAnchor = useProjectedPoint(map, notice?.lngLat ?? null);
    const [draw, dispatchDraw] = useReducer(drawReducer, EMPTY_DRAW);
    const [wasDrawing, setWasDrawing] = useState(drawing);
    // Drawing started from the card that found no building here.
    const [nothingMapped, setNothingMapped] = useState(false);

    // Every drawing starts from nothing, whoever starts it: the button, a
    // card or the chat.
    if (drawing !== wasDrawing) {
        setWasDrawing(drawing);

        if (drawing) {
            dispatchDraw({ type: 'reset' });
            setNotice(null);
            setClick(null);
        } else {
            setNothingMapped(false);
        }
    }

    // An answer that arrives after the page is gone must not select anything.
    useEffect(() => () => picker.cancel(), [picker]);

    // Nor may a click answered after drawing started open a card over it.
    useEffect(() => {
        if (drawing) {
            picker.cancel();
        }
    }, [drawing, picker]);

    useEffect(() => {
        const polygon = drawnPolygon(draw);

        if (!drawing || polygon === null) {
            return;
        }

        const store = useMapStore.getState();

        // The panel and the layers of the drawn roof follow the selection.
        store.finishDrawing(polygon);
        // A new roof: its side is computed until the user turns it (M13).
        store.setAspect(null);
    }, [draw, drawing]);

    useDrawLayers(map, draw, drawing, dispatchDraw, tokens);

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
    // While a roof is drawn, its clicks belong to the drawing, not the arrow.
    useAspectDrag(
        map,
        drawing ? null : (roof?.candidate.polygon ?? null),
        choice.turn,
    );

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

    /**
     * A place from the search: the map flies there, and the building at that
     * point is selected like a clicked one. The point of an address often
     * lands on the street, so finding nothing there opens no card.
     */
    async function pickPlace(place: PlaceCandidate): Promise<void> {
        const store = useMapStore.getState();
        const lngLat: LngLat = [place.lng, place.lat];

        store.flyTo(place.lng, place.lat);

        // While a roof is drawn the map only moves, as a click only draws.
        if (store.mode === 'draw') {
            return;
        }

        setNotice(null);
        setClick(null);

        const result = await picker.pick(lngLat, null);

        if (result === null || result.kind === 'missing') {
            return;
        }

        if (result.kind === 'found') {
            store.select(result.building);
            // A new building: its side is computed until the user turns it (M13).
            store.setAspect(null);

            return;
        }

        setNotice({ tone: noticeTone(result.status), lngLat });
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

    function startDrawing(fromMissing: boolean): void {
        const store = useMapStore.getState();

        setNothingMapped(fromMissing);
        // The roof drawn next takes the place of the selected one.
        store.clear();
        store.startDrawing();
    }

    /** Back to browsing: no roof selected, no drawing. */
    function clearMap(): void {
        useMapStore.getState().clear();
    }

    function continueToDetails(): void {
        // The selection and a turned side stay in the map store for Detalji krova.
        choice.handOver();
        router.visit(details.url());
    }

    return (
        <>
            {/*
             * The phone design of drawing has neither the search nor this way
             * out: drawing stops in the bar at the bottom.
             */}
            {!(drawing && isMobile) && (
                <>
                    <div className="absolute inset-x-4 top-3 md:top-6 md:right-auto md:left-6 md:w-110">
                        <SearchBox
                            isMobile={isMobile}
                            onPick={(place) => void pickPlace(place)}
                        />
                    </div>
                    <div className="absolute top-18 left-4 md:top-6 md:left-119 md:flex md:h-13 md:items-center">
                        <DrawToggle
                            drawing={drawing}
                            onStart={() => startDrawing(false)}
                            onStop={clearMap}
                        />
                    </div>
                </>
            )}
            {drawing && nothingMapped && !isMobile && <DrawInfo />}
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
                    onDraw={() => startDrawing(notice.tone === 'missing')}
                    onClose={closeNotice}
                />
            )}
            {roof !== null && !drawing && (
                <AspectHandle
                    map={map}
                    polygon={roof.candidate.polygon}
                    aspectDeg={choice.aspectDeg}
                    onChange={choice.turn}
                />
            )}
            {roof !== null && !drawing && !chatOpen && (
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
                    onClear={clearMap}
                    // „Nacrtaj ponovo" under a drawn roof starts a new drawing.
                    onRedraw={() => startDrawing(false)}
                />
            )}
            {drawing && (
                <DrawToolbar
                    state={draw}
                    isMobile={isMobile}
                    onUndo={() => dispatchDraw({ type: 'undo' })}
                    onFinish={() => dispatchDraw({ type: 'close' })}
                    onCancel={clearMap}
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
