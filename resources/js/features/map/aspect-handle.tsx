import type * as GeoJSON from 'geojson';
import type { Map as MapLibreMap } from 'maplibre-gl';
import { useLayoutEffect, useRef, useState } from 'react';
import type { KeyboardEvent } from 'react';
import { formatNumber } from '@/lib/format';
import { aspectLabel, rotateAspect } from './aspect';
import { outerRing } from './geo';
import { handleLngLat } from './gizmo';
import { useIsMobile } from './use-is-mobile';
import { useProjectedPoint } from './use-projected-point';

const STEP_DEG = 5;
const SHIFT_STEP_DEG = 15;

// Near an edge of the map the label stays this far inside it.
const EDGE_PX = 16;

const KEY_DIRECTION: Record<string, 1 | -1> = {
    ArrowRight: 1,
    ArrowUp: 1,
    ArrowLeft: -1,
    ArrowDown: -1,
};

/**
 * The label of the arrow's handle: the side the roof faces, under the handle
 * on the map. It is also the keyboard way to turn the arrow (5°, with Shift
 * 15°); dragging the handle itself is `useAspectDrag`.
 */
export function AspectHandle({
    map,
    polygon,
    aspectDeg,
    onChange,
}: {
    map: MapLibreMap | null;
    polygon: GeoJSON.Polygon;
    aspectDeg: number;
    onChange: (aspect: number) => void;
}) {
    const isMobile = useIsMobile();
    const handle =
        outerRing(polygon) === null ? null : handleLngLat(polygon, aspectDeg);
    const point = useProjectedPoint(map, handle);
    const chipRef = useRef<HTMLDivElement>(null);
    const [chipWidth, setChipWidth] = useState(0);
    const label = aspectLabel(aspectDeg);
    const degrees = formatNumber(aspectDeg, 0);
    const shown = point !== null;

    // Before paint, so the label never shows outside the map for a frame.
    useLayoutEffect(() => {
        if (chipRef.current !== null) {
            setChipWidth(chipRef.current.offsetWidth);
        }
    }, [label, degrees, isMobile, shown]);

    if (point === null) {
        return null;
    }

    function onKeyDown(event: KeyboardEvent<HTMLDivElement>): void {
        const direction = KEY_DIRECTION[event.key];

        if (direction === undefined) {
            return;
        }

        event.preventDefault();
        onChange(
            rotateAspect(
                aspectDeg,
                direction * (event.shiftKey ? SHIFT_STEP_DEG : STEP_DEG),
            ),
        );
    }

    return (
        <div className="pointer-events-none absolute inset-0">
            <div
                ref={chipRef}
                role="slider"
                tabIndex={0}
                aria-label="Strana krova"
                aria-valuemin={-180}
                aria-valuemax={180}
                aria-valuenow={aspectDeg}
                aria-valuetext={`${label}, ${degrees} stepeni`}
                onKeyDown={onKeyDown}
                style={{
                    top: point.y,
                    // Under the handle, but never past an edge of the map.
                    left: `clamp(${EDGE_PX}px, ${point.x - chipWidth / 2}px, calc(100% - ${chipWidth + EDGE_PX}px))`,
                }}
                className="pointer-events-auto absolute flex h-7 cursor-default items-center gap-2 rounded-sm bg-ink-950 px-2.5 whitespace-nowrap text-white shadow-md outline-none select-none focus-visible:ring-2 focus-visible:ring-ring focus-visible:ring-offset-2"
            >
                <span className="font-mono text-[13px] font-medium tabular-nums">
                    {`${label} · ${degrees}°`}
                </span>
                {!isMobile && (
                    <span className="text-xs text-ink-300">
                        prevuci da okreneš
                    </span>
                )}
            </div>
        </div>
    );
}
