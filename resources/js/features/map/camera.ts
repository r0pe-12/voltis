import type { Map as MapLibreMap } from 'maplibre-gl';
import { FLY_TO, PADDING } from './constants';

/** MapLibre does not read the system setting itself, so the map asks. */
export function prefersReducedMotion(): boolean {
    return window.matchMedia('(prefers-reduced-motion: reduce)').matches;
}

/**
 * Move the camera to a place found by the search or the chat: a flight, or a
 * jump when the user asked for less motion.
 */
export function flyToPlace(
    map: Pick<MapLibreMap, 'flyTo' | 'jumpTo'>,
    lng: number,
    lat: number,
    zoom?: number,
): void {
    // MapLibre throws on a NaN centre; a broken coordinate must not break the caller.
    if (!Number.isFinite(lng) || !Number.isFinite(lat)) {
        return;
    }

    const camera = {
        center: [lng, lat] satisfies [number, number],
        zoom: zoom !== undefined && Number.isFinite(zoom) ? zoom : FLY_TO.zoom,
        pitch: FLY_TO.pitch,
        bearing: FLY_TO.bearing,
    };

    if (prefersReducedMotion()) {
        map.jumpTo(camera);

        return;
    }

    map.flyTo({ ...camera, duration: FLY_TO.duration, essential: false });
}

/**
 * Camera padding that keeps the roof clear of what covers the map: the roof
 * panel or the chat on the right on desktop, the bottom sheet on a phone.
 * The chat hides the panel, so it comes first.
 */
export function mapPadding(s: {
    isMobile: boolean;
    panelOpen: boolean;
    chatOpen: boolean;
    viewportHeight: number;
}): { top: 0; left: 0; right: number; bottom: number } {
    if (s.isMobile) {
        const chatSheet = Number.isFinite(s.viewportHeight)
            ? Math.round(PADDING.mobileChatShare * s.viewportHeight)
            : 0;

        return {
            top: 0,
            left: 0,
            right: 0,
            bottom: s.chatOpen
                ? chatSheet
                : s.panelOpen
                  ? PADDING.mobilePanel
                  : 0,
        };
    }

    return {
        top: 0,
        left: 0,
        right: s.chatOpen
            ? PADDING.desktopChat
            : s.panelOpen
              ? PADDING.desktopPanel
              : 0,
        bottom: 0,
    };
}
