import { Compass, LocateFixed, Minus, Plus } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { AnimatePresence, motion } from 'motion/react';
import { useEffect, useState } from 'react';
import { cn } from '@/lib/utils';
import { flyToPlace } from './camera';
import { DURATION_S } from './constants';

/** How long „Ne mogu da odredim tvoju lokaciju." stays. */
const LOCATION_ERROR_MS = 4000;

function ControlButton({
    label,
    icon: Icon,
    onClick,
}: {
    label: string;
    icon: LucideIcon;
    onClick: () => void;
}) {
    return (
        <button
            type="button"
            aria-label={label}
            title={label}
            onClick={onClick}
            className="flex size-11 items-center justify-center text-ink-950 outline-none hover:bg-ink-50 focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-inset"
        >
            <Icon aria-hidden="true" className="size-5" />
        </button>
    );
}

/**
 * Zoom, north and „my location", top right of the map (24 px from the edges;
 * on a phone under the search). While the chat is open the group moves left
 * to stand 24 px from it, as the chat slides in (MOTION §3.2).
 */
export function MapControls({
    map,
    chatOpen,
}: {
    map: MapLibreMap;
    chatOpen: boolean;
}) {
    // Each failure shows the notice again, for its own 4 s.
    const [failures, setFailures] = useState(0);
    const [hiddenFailures, setHiddenFailures] = useState(0);
    const locationError = failures > hiddenFailures;

    useEffect(() => {
        if (failures === 0) {
            return;
        }

        const timer = window.setTimeout(
            () => setHiddenFailures(failures),
            LOCATION_ERROR_MS,
        );

        return () => window.clearTimeout(timer);
    }, [failures]);

    function showMyLocation(): void {
        navigator.geolocation.getCurrentPosition(
            ({ coords }) => flyToPlace(map, coords.longitude, coords.latitude),
            () => setFailures((current) => current + 1),
        );
    }

    return (
        <div
            className={cn(
                'absolute top-18 right-4 md:top-6 md:right-6',
                'transition-transform duration-300 ease-out motion-reduce:transition-none',
                // Moved by the 400 px of the chat: 24 px from its edge.
                chatOpen && 'md:-translate-x-100',
            )}
        >
            <div className="flex flex-col divide-y divide-ink-100 overflow-hidden rounded-md bg-card shadow-md">
                <ControlButton
                    label="Uvećaj"
                    icon={Plus}
                    onClick={() => map.zoomIn()}
                />
                <ControlButton
                    label="Umanji"
                    icon={Minus}
                    onClick={() => map.zoomOut()}
                />
                <ControlButton
                    label="Okreni mapu ka sjeveru"
                    icon={Compass}
                    onClick={() => map.resetNorth()}
                />
                <ControlButton
                    label="Prikaži moju lokaciju"
                    icon={LocateFixed}
                    onClick={showMyLocation}
                />
            </div>
            {/* Next to „Prikaži moju lokaciju"; always there, so it is announced. */}
            <div role="status" className="absolute right-full bottom-0 mr-2">
                <AnimatePresence>
                    {locationError && (
                        <motion.p
                            key="location-error"
                            className="w-max max-w-60 rounded-md bg-ink-950 px-3 py-2.5 text-[13px] leading-4.5 font-medium text-white shadow-md"
                            initial={{ opacity: 0 }}
                            animate={{ opacity: 1 }}
                            exit={{ opacity: 0 }}
                            transition={{ duration: DURATION_S.fast }}
                        >
                            Ne mogu da odredim tvoju lokaciju.
                        </motion.p>
                    )}
                </AnimatePresence>
            </div>
        </div>
    );
}
