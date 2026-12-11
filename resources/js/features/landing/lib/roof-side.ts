import type { AnimationPlaybackControls, MotionValue } from 'motion/react';
import { animate, motionValue } from 'motion/react';
import { useEffect } from 'react';
import { create } from 'zustand';
import type { ShowcaseResponse, ShowcaseSide } from '@/types/contracts';
import { activeChapter, chapterProgress } from './chapters';
import { easeInOut } from './easing';

/**
 * Chapter 3, „Na koju stranu gleda tvoj krov?" (MOTION §2.5): the sides of
 * the roof, their share of the south's yield, and the turn of the house the
 * visitor drives by dragging, by the segments or by the keyboard. No `three`
 * here: the chapter's card uses it in the first paint.
 */

type Side = {
    id: ShowcaseSide;
    label: 'Jug' | 'Jugoistok' | 'Istok' | 'Sjever';
    /** The label over the scene. */
    sceneLabel: string;
    /** Turn of the house about Y, in degrees, as in the prototype. */
    rotationDeg: number;
};

export const SIDES: readonly Side[] = [
    {
        id: 'south',
        label: 'Jug',
        sceneLabel: 'KROV GLEDA NA JUG',
        rotationDeg: 0,
    },
    {
        id: 'southeast',
        label: 'Jugoistok',
        sceneLabel: 'KROV GLEDA NA JUGOISTOK',
        rotationDeg: -45,
    },
    {
        id: 'east',
        label: 'Istok',
        sceneLabel: 'KROV GLEDA NA ISTOK',
        rotationDeg: -90,
    },
    {
        id: 'north',
        label: 'Sjever',
        sceneLabel: 'KROV GLEDA NA SJEVER',
        rotationDeg: 180,
    },
];

/** Degrees of turn per pixel of a horizontal drag. */
const DEG_PER_PX = 0.4;

/** A drag turns the house only past this many pixels across. */
const DRAG_THRESHOLD_PX = 6;

/** The spring that turns the house to a side (MOTION §2.5). */
const SPRING = { type: 'spring', stiffness: 260, damping: 28 } as const;

/** The demo starts this long after the chapter comes on screen… */
const DEMO_DELAY_MS = 1500;

/** …and turns the house one side further every step. */
const DEMO_STEP_MS = 1000;

const DEMO_SIDES: readonly ShowcaseSide[] = [
    'southeast',
    'east',
    'north',
    'south',
];

function sideById(id: ShowcaseSide): Side {
    return SIDES.find((side) => side.id === id) ?? SIDES[0];
}

/** `degrees` folded into −180 … 180 (180 itself becomes −180). */
function wrap(degrees: number): number {
    return ((((degrees + 180) % 360) + 360) % 360) - 180;
}

/**
 * The yield of every side as a whole percentage of the south's. A side
 * without a value is `null`, and every side is when the south has none.
 */
export function sidePercentages(
    orientation: ShowcaseResponse['orientation'],
): Record<ShowcaseSide, number | null> {
    const out: Record<ShowcaseSide, number | null> = {
        south: null,
        southeast: null,
        east: null,
        north: null,
    };
    const south =
        orientation.find((row) => row.side === 'south')?.yield.value ?? null;

    if (south === null || south <= 0) {
        return out;
    }

    for (const row of orientation) {
        out[row.side] =
            row.yield.value === null
                ? null
                : Math.round((row.yield.value / south) * 100);
    }

    return out;
}

/** The side whose turn is the nearest around the circle. */
export function nearestSide(rotationDeg: number): ShowcaseSide {
    let best = SIDES[0];
    let bestDistance = Infinity;

    for (const side of SIDES) {
        const distance = Math.abs(wrap(rotationDeg - side.rotationDeg));

        if (distance < bestDistance) {
            best = side;
            bestDistance = distance;
        }
    }

    return best.id;
}

/**
 * The house leaves the visitor's turn over the first part of chapter 4 and
 * takes it up again over the end of chapter 2 (scrolling back), so it never
 * snaps to the south at a boundary.
 */
const TURN_RELEASE = 0.3;

const TURN_TAKE_UP = 0.15;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * The turn of the house in the scene at progress `p`, in degrees: the
 * visitor's whole turn in chapter 3, folded to the short way round, and
 * eased back to the south (0) at the edges of the chapter.
 */
export function houseTurnAt(p: number, rotationDeg: number): number {
    const chapter = activeChapter(p);
    let weight = 0;

    if (chapter === 3) {
        weight = 1;
    } else if (chapter === 4) {
        weight = 1 - easeInOut(clamp01(chapterProgress(p, 4) / TURN_RELEASE));
    } else if (chapter === 2) {
        weight = easeInOut(
            clamp01(
                (chapterProgress(p, 2) - (1 - TURN_TAKE_UP)) / TURN_TAKE_UP,
            ),
        );
    }

    return weight === 0 ? 0 : wrap(rotationDeg) * weight;
}

/** The turn after dragging `dx` pixels from a turn of `startDeg`. */
export function dragRotation(startDeg: number, dx: number): number {
    return startDeg + DEG_PER_PX * dx;
}

/** A drag turns the house only when it is mostly across, past 6 px. */
export function isHorizontalDrag(dx: number, dy: number): boolean {
    return Math.abs(dx) > Math.abs(dy) && Math.abs(dx) > DRAG_THRESHOLD_PX;
}

type RoofSideState = {
    /** The side the roof faces, for the card, the label and the radios. */
    side: ShowcaseSide;
    /** Turn of the house in degrees; the scene reads it every frame. */
    rotation: MotionValue<number>;
    /** The visitor has turned the house: the demo stops for good. */
    interacted: boolean;
    /** The demo has run (it runs once per page load). */
    demoPlayed: boolean;
    select: (side: ShowcaseSide) => void;
    beginDrag: () => void;
    /** `dx`: pixels across since the drag began. */
    drag: (dx: number) => void;
    endDrag: () => void;
    /** Back to the south, as on page load (tests). */
    reset: () => void;
};

let turning: AnimationPlaybackControls | null = null;

let dragStartDeg = 0;

function prefersReducedMotion(): boolean {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

export const useRoofSide = create<RoofSideState>()((set, get) => ({
    side: 'south',
    rotation: motionValue(0),
    interacted: false,
    demoPlayed: false,
    select: (side) => {
        set({ interacted: true });
        turnTo(side);
    },
    beginDrag: () => {
        turning?.stop();
        dragStartDeg = get().rotation.get();
        set({ interacted: true });
    },
    drag: (dx) => {
        const rotation = dragRotation(dragStartDeg, dx);
        get().rotation.set(rotation);
        const side = nearestSide(rotation);

        if (side !== get().side) {
            set({ side });
        }
    },
    endDrag: () => turnTo(nearestSide(get().rotation.get())),
    reset: () => {
        turning?.stop();
        get().rotation.jump(0);
        set({ side: 'south', interacted: false, demoPlayed: false });
    },
}));

/**
 * Turns the house to a side the short way round (a half turn goes on in the
 * same direction, so the demo keeps turning one way), with the spring, or at
 * once when the visitor asked for less motion.
 */
function turnTo(side: ShowcaseSide): void {
    const { rotation } = useRoofSide.getState();
    const from = rotation.get();
    const target = from + wrap(sideById(side).rotationDeg - from);

    turning?.stop();
    turning = null;
    useRoofSide.setState({ side });

    if (prefersReducedMotion()) {
        rotation.jump(target);

        return;
    }

    turning = animate(rotation, target, SPRING);
}

/**
 * The demo of chapter 3: once per page load, 1.5 s after the chapter comes
 * on screen without the visitor touching anything, the house turns to the
 * southeast, the east, the north and back to the south, a step a second.
 * Any choice, drag or key of the visitor stops it.
 */
export function useRoofSideDemo(active: boolean): void {
    useEffect(() => {
        const start = useRoofSide.getState();

        if (!active || start.demoPlayed || start.interacted) {
            return;
        }

        let step = 0;
        const timers = DEMO_SIDES.map((side, i) =>
            window.setTimeout(
                () => {
                    useRoofSide.setState({ demoPlayed: true });
                    step = i + 1;
                    turnTo(side);
                },
                DEMO_DELAY_MS + i * DEMO_STEP_MS,
            ),
        );
        const stop = () =>
            timers.forEach((timer) => window.clearTimeout(timer));
        const unsubscribe = useRoofSide.subscribe((state) => {
            if (state.interacted) {
                stop();
            }
        });

        return () => {
            stop();
            unsubscribe();

            // Left in the middle of the demo: face the south again.
            const { interacted } = useRoofSide.getState();

            if (step > 0 && step < DEMO_SIDES.length && !interacted) {
                turnTo('south');
            }
        };
    }, [active]);
}
