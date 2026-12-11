/**
 * The levels of picture quality of the house scene (MOTION §6.3). The scene
 * starts at the sharpest and steps down only while the real frame rate
 * stays low.
 */

/** The pixel ratio of the drawing buffer and whether the sun casts shadows. */
export type QualityLevel = { dpr: number; shadows: boolean };

/** No more pixels than two per CSS pixel: a third of a 3× screen's. */
const MAX_DPR = 2;

const PHONE_STEPS = [1.75, 1.5, 1.25, 1];

const DESKTOP_STEPS = [1.5, 1];

/**
 * From the sharpest down: the screen's own pixel ratio up to 2 (sharp edges
 * with MSAA on a 3× phone), then the resolution in steps down to one pixel
 * per CSS pixel with the shadows kept, and last without the shadows.
 */
export function qualityLevels(
    devicePixelRatio: number,
    phone: boolean,
): QualityLevel[] {
    const top = Math.min(MAX_DPR, Math.max(1, devicePixelRatio || 1));
    const steps = (phone ? PHONE_STEPS : DESKTOP_STEPS).filter(
        (ratio) => ratio < top,
    );

    return [
        ...[top, ...steps].map((dpr) => ({ dpr, shadows: true })),
        { dpr: 1, shadows: false },
    ];
}
