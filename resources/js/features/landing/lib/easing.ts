import { cubicBezier } from 'motion';

/**
 * The two motion curves of the design tokens (docs/design/tokens.json,
 * MOTION §1), as functions of 0–1 for the scene and the sky.
 */

/** `--ease-out`: elements entering, panels, numbers. */
export const easeOut = cubicBezier(0.22, 1, 0.36, 1);

/** `--ease-in-out`: the camera between chapters, changes of state. */
export const easeInOut = cubicBezier(0.65, 0, 0.35, 1);
