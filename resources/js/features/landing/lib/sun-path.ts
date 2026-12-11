import type { Vec3 } from './camera';
import { easeInOut } from './easing';
import { houseChapterAt, mixHex } from './sky';

/**
 * The sun of the house scene (MOTION §2.2, §2.3): a stylised path per
 * chapter, not an astronomical position (pv-engine computes that, and the
 * landing does not show it).
 */

const DEG = Math.PI / 180;

/** Below the horizon the sun light keeps this much. */
const NIGHT_INTENSITY = 0.05;

/** Colour of a low sun and of a sun 25° up or higher. */
const LOW_SUN = '#FFB35C';

const HIGH_SUN = '#FFF4E0';

const WHITE_FROM_DEG = 25;

const lerp = (a: number, b: number, t: number): number => a + (b - a) * t;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** Unit vector towards the sun; azimuth is a compass bearing, south is +Z. */
export function sunDirection(azimuthDeg: number, elevationDeg: number): Vec3 {
    const az = azimuthDeg * DEG;
    const el = elevationDeg * DEG;

    return [
        Math.cos(el) * Math.sin(az),
        Math.sin(el),
        -Math.cos(el) * Math.cos(az),
    ];
}

/** Azimuth, elevation and base intensity of the sun in chapters 1–6. */
const PATH: readonly ((t: number) => [number, number, number])[] = [
    (t) => [95, lerp(-6, 2, t), lerp(0.4, 1.4, t)],
    (t) => [lerp(95, 265, t), lerp(2, 8, t) + 52 * Math.sin(Math.PI * t), 3.2],
    () => [180, 45, 3.2],
    () => [238, 16, 2.2],
    () => [205, 32, 2.0],
    () => [130, 34, 3.2],
];

/**
 * A chapter's sun takes over from where the previous chapter left it over
 * this first part of its range, so the light and the shadows never jump at
 * a boundary (chapter 2 ends with a low western sun, chapter 3 stands high
 * in the south).
 */
const ENTER = 0.35;

/** The signed shortest turn from one bearing to another, −180…180. */
const turn = (from: number, to: number): number =>
    ((((to - from + 180) % 360) + 360) % 360) - 180;

/** Azimuth, elevation and base intensity at chapter `index`, `t`. */
function pathAt(index: number, t: number): [number, number, number] {
    const own = PATH[index](t);

    if (index === 0 || t >= ENTER) {
        return own;
    }

    const [az, el, base] = PATH[index - 1](1);
    const w = easeInOut(clamp01(t / ENTER));

    return [
        az + turn(az, own[0]) * w,
        lerp(el, own[1], w),
        lerp(base, own[2], w),
    ];
}

/**
 * The sun at progress `p`: the light fades in over the first 4.5° above the
 * horizon (0.05 below it) and turns from warm to white by 25°.
 */
export function sunAt(p: number): {
    azimuthDeg: number;
    elevationDeg: number;
    intensity: number;
    color: string;
} {
    const { index, t } = houseChapterAt(p);
    const [azimuthDeg, elevationDeg, base] = pathAt(index, t);

    return {
        azimuthDeg,
        elevationDeg,
        intensity:
            elevationDeg > 0
                ? base * clamp01(elevationDeg / 6 + 0.25)
                : NIGHT_INTENSITY,
        color: mixHex(
            LOW_SUN,
            HIGH_SUN,
            clamp01(elevationDeg / WHITE_FROM_DEG),
        ),
    };
}

/** The stylised day on the time bar of chapter 2: 06:00 to 18:00. */
const DAY_START_MIN = 6 * 60;

const DAY_LENGTH_MIN = 12 * 60;

const LABEL_STEP_MIN = 5;

const twoDigits = (value: number): string => String(value).padStart(2, '0');

/**
 * The time on the bar of chapter 2 at its local progress `t`:
 * `06:00 + t × 12 h`, rounded down to 5 minutes, as `HH:MM`.
 */
export function timeOfDayLabel(t: number): string {
    const steps = Math.floor(
        (clamp01(t) * DAY_LENGTH_MIN) / LABEL_STEP_MIN + 1e-9,
    );
    const minutes = DAY_START_MIN + steps * LABEL_STEP_MIN;

    return `${twoDigits(Math.floor(minutes / 60))}:${twoDigits(minutes % 60)}`;
}
