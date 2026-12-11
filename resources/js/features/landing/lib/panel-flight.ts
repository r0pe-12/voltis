import type { MotionValue } from 'motion/react';
import { motionValue } from 'motion/react';
import { create } from 'zustand';
import type { Vec3 } from './camera';
import { easeOut } from './easing';

/**
 * Chapter 4 (MOTION §2.6): the ten panels fly onto the roof, then the energy
 * line draws itself roof → wall → ground → pole. A panel the visitor points
 * at (or taps) opens a small card with the facts behind it. No `three` here:
 * the DOM chapter and the scene share this file.
 */

/** The panels, 5 × 2 on the tracked roof plane. */
export const PANEL_COUNT = 10;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

const lerp = (from: number, to: number, t: number): number =>
    from + (to - from) * t;

/** Each panel starts 0.04 of the chapter after the one before it. */
const STAGGER = 0.04;

/** One panel's flight takes 0.3 of the chapter. */
const FLIGHT = 0.3;

/**
 * Panel `i` (0–9) at local progress `t` of chapter 4, flying from above the
 * house to its place on the roof (`home`, in the coordinates of the house).
 * It starts at `(x + 0.9·(i mod 5 − 2), 9 + 0.6i, z − 4)` turned
 * `(0.6, 0.4i, 0.3)`; its own window `t_i = clamp((t − 0.04i) / 0.3)` runs on
 * the `--ease-out` curve, and it swells a little in the air,
 * `scale = 1 + 0.04·sin(π t_i)`.
 */
export function panelFlight(
    i: number,
    t: number,
    home: { position: Vec3; rotation: Vec3 },
): { position: Vec3; rotation: Vec3; scale: number } {
    const ti = clamp01((t - STAGGER * i) / FLIGHT);
    const e = easeOut(ti);
    const [x, y, z] = home.position;
    const start: Vec3 = [x + 0.9 * ((i % 5) - 2), 9 + 0.6 * i, z - 4];
    const turn: Vec3 = [0.6, 0.4 * i, 0.3];

    return {
        position: [
            lerp(start[0], x, e),
            lerp(start[1], y, e),
            lerp(start[2], z, e),
        ],
        rotation: [
            lerp(turn[0], home.rotation[0], e),
            lerp(turn[1], home.rotation[1], e),
            lerp(turn[2], home.rotation[2], e),
        ],
        scale: 1 + 0.04 * Math.sin(Math.PI * ti),
    };
}

/** How much of the energy line is drawn: none until `t = 0.5`, all from 0.85. */
export function energyDrawn(t: number): number {
    return clamp01((t - 0.5) / (0.85 - 0.5));
}

/** The card stays open this long after the pointer leaves a panel. */
const CLOSE_DELAY_MS = 250;

type PanelTipState = {
    /** The panel whose card is open, or null. */
    panel: number | null;
    /**
     * The panel's centre projected onto the frame of the scene, in CSS
     * pixels from its top left corner; the scene writes it every frame.
     */
    x: MotionValue<number>;
    y: MotionValue<number>;
    /** Opens the card of a panel (pointer over it, or a tap). */
    show: (panel: number) => void;
    /** Closes the card a moment later, so the pointer can move onto it. */
    hideSoon: () => void;
    /** Keeps the card open (the pointer is over it). */
    keep: () => void;
    hide: () => void;
};

let closing: ReturnType<typeof setTimeout> | null = null;

function stopClosing(): void {
    if (closing !== null) {
        clearTimeout(closing);
        closing = null;
    }
}

export const usePanelTip = create<PanelTipState>()((set) => ({
    panel: null,
    x: motionValue(0),
    y: motionValue(0),
    show: (panel) => {
        stopClosing();
        set({ panel });
    },
    hideSoon: () => {
        stopClosing();
        closing = setTimeout(() => {
            closing = null;
            set({ panel: null });
        }, CLOSE_DELAY_MS);
    },
    keep: stopClosing,
    hide: () => {
        stopClosing();
        set({ panel: null });
    },
}));
