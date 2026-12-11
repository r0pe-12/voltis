/**
 * The one place the assess flow asks whether to move: every component of
 * the flow reads `useReducedMotionPreference`, so a test can mock it.
 */

import { useReducedMotion } from 'motion/react';

/** `--ease-out` of the design tokens. */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

/** Whether the user asked for reduced motion; false while it is unknown. */
export function useReducedMotionPreference(): boolean {
    return useReducedMotion() ?? false;
}
