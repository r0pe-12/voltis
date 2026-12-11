import { useReducedMotion } from 'motion/react';

/** `--ease-out` (MOTION.md §1). */
export const EASE_OUT = [0.22, 1, 0.36, 1] as const;

export function useChatReducedMotion(): boolean {
    return useReducedMotion() ?? false;
}
