import type { ExpressionSpecification } from 'maplibre-gl';
import { POTENTIAL_STOPS } from './constants';
import type { MapTokens } from './tokens';

/** How far a building with an assumed height is faded towards the land colour. */
const PALE_SHARE = 0.6;

function channels(hex: string): number[] {
    // The production CSS build shortens `#ffffff` to `#fff` in the variables.
    if (hex.length === 4) {
        return [1, 2, 3].map((at) => Number.parseInt(hex[at] + hex[at], 16));
    }

    return [1, 3, 5].map((start) =>
        Number.parseInt(hex.slice(start, start + 2), 16),
    );
}

/**
 * Mix two `#rrggbb` (or `#rgb`) colours: `t = 0` is `a`, `t = 1` is `b`.
 * Lowercase `#rrggbb`.
 */
export function mixHex(a: string, b: string, t: number): string {
    const to = channels(b);

    return `#${channels(a)
        .map((from, index) =>
            Math.round(from + (to[index] - from) * t)
                .toString(16)
                .padStart(2, '0'),
        )
        .join('')}`;
}

function ramp(colors: readonly string[]): ExpressionSpecification {
    return [
        'interpolate',
        ['linear'],
        ['get', 'potential'],
        ...POTENTIAL_STOPS.flatMap((stop, index) => [stop, colors[index]]),
    ];
}

/**
 * Building colour from the tile properties: neutral without `potential`, the
 * potential ramp otherwise, paler when the height is only assumed.
 */
export function buildingColorExpression(t: MapTokens): ExpressionSpecification {
    return [
        'case',
        ['==', ['get', 'potential'], null],
        t.ink200,
        ['==', ['get', 'height_known'], false],
        ramp(t.potential.map((color) => mixHex(color, t.land, PALE_SHARE))),
        ramp(t.potential),
    ];
}
