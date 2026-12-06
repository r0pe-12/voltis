import { Head } from '@inertiajs/react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useState } from 'react';
import type { CSSProperties } from 'react';
import { APP_HEADER_HEIGHT } from '@/components/app-header';
import type { BuildingTilesMode } from '@/features/map/building-tiles';
import { MapView } from '@/features/map/map-view';

type ReadyMap = { map: MapLibreMap; tiles: BuildingTilesMode };

// The map fills the viewport under the header, whose height changes at `md`.
const HEADER_HEIGHT = {
    '--header-height': `${APP_HEADER_HEIGHT.base}px`,
    '--header-height-md': `${APP_HEADER_HEIGHT.md}px`,
} as CSSProperties;

export default function MapPage() {
    const [ready, setReady] = useState<ReadyMap | null>(null);

    return (
        <>
            <Head title="Mapa" />
            <div
                style={HEADER_HEIGHT}
                data-tiles={ready?.tiles}
                className="relative h-[calc(100svh-var(--header-height))] md:h-[calc(100svh-var(--header-height-md))]"
            >
                <h1 className="sr-only">Mapa</h1>
                <MapView
                    className="size-full"
                    onReady={(map, tiles) => setReady({ map, tiles })}
                />
            </div>
        </>
    );
}
