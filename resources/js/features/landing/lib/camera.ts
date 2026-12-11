import { easeInOut } from './easing';

/**
 * The camera of the house scene (MOTION §2.1, §2.2, §2.9): key shots at the
 * chapter boundaries, the shifted view that keeps the house right of the
 * text, and the small turn towards the mouse in chapter 1. Stylised values
 * of the scene, not data.
 */

export type Vec3 = [number, number, number];

type CameraKey = { p: number; position: Vec3; target: Vec3 };

/**
 * Start shot of chapters 1–6; the end of chapter 6 holds its start. In
 * chapter 7 the camera lifts off, up and back, while the house goes into the
 * fog (local progress 0–0.3), so the flight over Montenegro carries on the
 * same move.
 */
export const HOUSE_CAMERA_KEYS: readonly CameraKey[] = [
    { p: 0, position: [22, 9, 25], target: [0, 2, 0] },
    { p: 0.12, position: [20, 11, 24], target: [0, 2, 0] },
    { p: 0.28, position: [14, 15, 19], target: [0, 2, 0] },
    { p: 0.44, position: [17, 10, 21], target: [0, 2, 0] },
    { p: 0.6, position: [21, 8, 24], target: [0, 2.6, 0] },
    { p: 0.74, position: [19, 9, 22], target: [0, 2.2, 0] },
    { p: 0.88, position: [19, 9, 22], target: [0, 2.2, 0] },
    { p: 0.916, position: [30, 32, 38], target: [0, 0, 0] },
];

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const lerpVec = (a: Vec3, b: Vec3, t: number): Vec3 => [
    a[0] + (b[0] - a[0]) * t,
    a[1] + (b[1] - a[1]) * t,
    a[2] + (b[2] - a[2]) * t,
];

/**
 * Camera position and target at progress `p`: from one key shot to the
 * next along `--ease-in-out`. Past the last key the camera stays.
 */
export function houseCameraAt(p: number): { position: Vec3; target: Vec3 } {
    const keys = HOUSE_CAMERA_KEYS;
    let k = 0;

    while (k < keys.length - 2 && p >= keys[k + 1].p) {
        k++;
    }

    const from = keys[k];
    const to = keys[k + 1];
    const t = easeInOut(clamp01((p - from.p) / (to.p - from.p)));

    return {
        position: lerpVec(from.position, to.position, t),
        target: lerpVec(from.target, to.target, t),
    };
}

/**
 * Vertical field of view of the house scene. A phone's frame is narrow and
 * tall: a narrower angle fills more of it with the house (the text sits
 * under it, over the gradient), but in chapter 3 the turning house needs
 * the wider one to stay whole. Per chapter 1–6 on a phone.
 */
export const HOUSE_FOV = {
    phone: [54, 54, 58, 54, 54, 54],
    desktop: 35,
} as const;

/**
 * Arguments of `camera.setViewOffset` (full width and height, offset x and
 * y, width and height): on a desktop the house moves into the right half,
 * on a phone into the upper part of the screen, low enough that the house
 * meets the text and no band of empty sky is left between them.
 */
export function viewOffset(
    phone: boolean,
    w: number,
    h: number,
): [number, number, number, number, number, number] {
    return phone ? [w, h, 0, h / 6, w, h] : [w, h, -w / 5, h / 50, w, h];
}

/** The camera turns at most this far towards the pointer (chapter 1). */
const MAX_YAW_DEG = 4;

const MAX_PITCH_DEG = 2;

/** The turn fades out linearly between these two progress values. */
const FOLLOW_FADE_START = 0.06;

const FOLLOW_FADE_END = 0.12;

/**
 * How far the camera turns towards the pointer (`x`, `y` normalised to
 * −1…1): ±4° and ±2° at the top of the story, nothing from `p = 0.12`.
 */
export function mouseYawPitch(
    pointer: { x: number; y: number },
    p: number,
): { yawDeg: number; pitchDeg: number } {
    const strength =
        1 -
        clamp01(
            (p - FOLLOW_FADE_START) / (FOLLOW_FADE_END - FOLLOW_FADE_START),
        );

    return {
        yawDeg: MAX_YAW_DEG * pointer.x * strength,
        pitchDeg: MAX_PITCH_DEG * pointer.y * strength,
    };
}
