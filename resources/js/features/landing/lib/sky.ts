import { activeChapter, chapterProgress } from './chapters';
import type { ChapterId } from './chapters';
import { easeInOut } from './easing';
import { houseFogAt } from './terrain';

/**
 * The sky behind the house scene (MOTION §2.1, §2.2). It is not WebGL: the
 * canvas is transparent and a DOM gradient sits behind it, so the first
 * paint can show it before `three` loads. No `three` here.
 */

/** Top, bottom and dawn glow (0–1) of the sky in chapters 1–6. */
export const SKY: readonly (readonly [string, string, number])[] = [
    ['#070C17', '#1B2740', 1],
    ['#1B2740', '#6C7FA0', 0.15],
    ['#0A1220', '#1B2740', 0],
    ['#0A1220', '#2C3A55', 0.45],
    ['#070C17', '#16223A', 0],
    ['#16283D', '#3E6B73', 0.1],
];

export type Sky = { top: string; bottom: string; glow: number };

/** The sky blends into the next chapter's over the last 20 % of a range. */
const BLEND_FROM = 0.8;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

function channels(hex: string): [number, number, number] {
    const value = Number.parseInt(hex.slice(1), 16);

    return [(value >> 16) & 255, (value >> 8) & 255, value & 255];
}

/** `#RRGGBB` between two colours (`t` 0–1), upper case. */
export function mixHex(from: string, to: string, t: number): string {
    if (t <= 0) {
        return from;
    }

    if (t >= 1) {
        return to;
    }

    const a = channels(from);
    const b = channels(to);
    const mixed = a.map((v, i) => Math.round(v + (b[i] - v) * t));

    return (
        '#' +
        mixed
            .map((v) => v.toString(16).padStart(2, '0'))
            .join('')
            .toUpperCase()
    );
}

/**
 * The house chapter (1–6) and its local progress at `p`; the Montenegro
 * chapter holds the end of chapter 6.
 */
export function houseChapterAt(p: number): { index: number; t: number } {
    const id = Math.min(6, activeChapter(p)) as ChapterId;

    return { index: id - 1, t: chapterProgress(p, id) };
}

/**
 * A per-chapter value of the house scene (one for each of chapters 1–6) at
 * progress `p`, blended into the next chapter's over the same last 20 % of
 * a range as the sky, so a light never jumps at a boundary.
 */
export function chapterBlend(p: number, values: readonly number[]): number {
    const { index, t } = houseChapterAt(p);
    const next = Math.min(values.length - 1, index + 1);
    const w = easeInOut(clamp01((t - BLEND_FROM) / (1 - BLEND_FROM)));

    return values[index] + (values[next] - values[index]) * w;
}

/**
 * The night of the hand-over to Montenegro (chapter 7): the sky and the fog
 * of the house darken to the background of the Montenegro canvas, so it
 * fades in over the same colour.
 */
const HAND_OVER = '#060B15';

/**
 * The sky at progress `p`. In chapter 1 the dawn glow grows from 45 % to
 * full strength; in chapter 7 it goes dark as the house fogs over.
 */
export function skyAt(p: number): Sky {
    const { index, t } = houseChapterAt(p);
    const next = Math.min(SKY.length - 1, index + 1);
    const w =
        index < SKY.length - 1
            ? easeInOut(clamp01((t - BLEND_FROM) / (1 - BLEND_FROM)))
            : 0;
    const [top, bottom, glow] = SKY[index];
    const [nextTop, nextBottom, nextGlow] = SKY[next];
    const dawn = index === 0 ? 0.45 + 0.55 * t : 1;

    const night = easeInOut(houseFogAt(p));

    return {
        top: mixHex(mixHex(top, nextTop, w), HAND_OVER, night),
        bottom: mixHex(mixHex(bottom, nextBottom, w), HAND_OVER, night),
        glow: (glow + (nextGlow - glow) * w) * dawn * (1 - night),
    };
}

/**
 * CSS `background` of the sky, as in the prototype: the glow of dawn at the
 * right edge of the horizon over a vertical gradient.
 */
export function skyCss(sky: Sky): string {
    const alpha = (0.55 * sky.glow).toFixed(3);

    return `radial-gradient(70% 34% at 96% 30%, rgba(245,163,0,${alpha}), rgba(245,163,0,0) 70%), linear-gradient(${sky.top}, ${sky.bottom} 46%)`;
}
