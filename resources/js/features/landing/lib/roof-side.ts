import type { AnimationPlaybackControls, MotionValue } from 'motion/react';
import { animate, motionValue } from 'motion/react';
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

/**
 * The turn the scroll gives the house through chapter 3, as
 * `[chapter progress, degrees]`: it faces the south while the pedestal comes
 * up, then the southeast, the east and the north, holding a moment at each
 * side so the card can be read (MOTION §2.5).
 */
const SCROLL_TURN: readonly (readonly [number, number])[] = [
    [0.15, 0],
    [0.33, -45],
    [0.4, -45],
    [0.58, -90],
    [0.65, -90],
    [0.85, -180],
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
 * The turn of the house the scroll alone gives at chapter progress `t`, in
 * degrees: `--ease-in-out` between the sides of `SCROLL_TURN`.
 */
export function scrollTurnAt(t: number): number {
    const first = SCROLL_TURN[0];
    const last = SCROLL_TURN[SCROLL_TURN.length - 1];

    if (t <= first[0]) {
        return first[1];
    }

    if (t >= last[0]) {
        return last[1];
    }

    const to = SCROLL_TURN.findIndex(([at]) => at > t);
    const [fromT, fromDeg] = SCROLL_TURN[to - 1];
    const [toT, toDeg] = SCROLL_TURN[to];

    return fromDeg + (toDeg - fromDeg) * easeInOut((t - fromT) / (toT - fromT));
}

/**
 * The house leaves its turn over the first part of chapter 4 and takes it up
 * again over the end of chapter 2 (scrolling back), so it never snaps to the
 * south at a boundary.
 */
const TURN_RELEASE = 0.3;

const TURN_TAKE_UP = 0.15;

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/**
 * The turn of the house in the scene at progress `p`, in degrees. In chapter
 * 3 it is the scroll's turn plus the visitor's (`offsetDeg`, from dragging
 * or choosing a side); at the edges of the chapter that turn, folded to the
 * short way round, eases back to the south (0).
 */
export function houseTurnAt(p: number, offsetDeg: number): number {
    const chapter = activeChapter(p);

    if (chapter === 3) {
        return scrollTurnAt(chapterProgress(p, 3)) + offsetDeg;
    }

    if (chapter === 4) {
        const weight =
            1 - easeInOut(clamp01(chapterProgress(p, 4) / TURN_RELEASE));

        return weight === 0 ? 0 : wrap(scrollTurnAt(1) + offsetDeg) * weight;
    }

    if (chapter === 2) {
        const weight = easeInOut(
            clamp01(
                (chapterProgress(p, 2) - (1 - TURN_TAKE_UP)) / TURN_TAKE_UP,
            ),
        );

        return weight === 0 ? 0 : wrap(scrollTurnAt(0) + offsetDeg) * weight;
    }

    return 0;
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
    /**
     * The visitor's turn in degrees, added to the scroll's in chapter 3; the
     * scene reads it every frame.
     */
    rotation: MotionValue<number>;
    select: (side: ShowcaseSide) => void;
    beginDrag: () => void;
    /** `dx`: pixels across since the drag began. */
    drag: (dx: number) => void;
    endDrag: () => void;
    /** The scroll is at progress `p`: the side follows the turn. */
    follow: (p: number) => void;
    /** Back to the south, as on page load (tests). */
    reset: () => void;
};

let turning: AnimationPlaybackControls | null = null;

let dragStartDeg = 0;

/** The scroll's turn at the last `follow`, in degrees. */
let scrollDeg = 0;

function prefersReducedMotion(): boolean {
    return (
        typeof window !== 'undefined' &&
        window.matchMedia('(prefers-reduced-motion: reduce)').matches
    );
}

/** The side faced with the visitor's turn at `offsetDeg`. */
function setSideFor(offsetDeg: number): void {
    const side = nearestSide(scrollDeg + offsetDeg);

    if (side !== useRoofSide.getState().side) {
        useRoofSide.setState({ side });
    }
}

export const useRoofSide = create<RoofSideState>()((set, get) => ({
    side: 'south',
    rotation: motionValue(0),
    select: (side) => turnTo(side),
    beginDrag: () => {
        turning?.stop();
        dragStartDeg = get().rotation.get();
    },
    drag: (dx) => {
        const rotation = dragRotation(dragStartDeg, dx);
        get().rotation.set(rotation);
        setSideFor(rotation);
    },
    endDrag: () => turnTo(nearestSide(scrollDeg + get().rotation.get())),
    follow: (p) => {
        scrollDeg = scrollTurnAt(chapterProgress(p, 3));
        setSideFor(get().rotation.get());
    },
    reset: () => {
        turning?.stop();
        scrollDeg = 0;
        get().rotation.jump(0);
        set({ side: 'south' });
    },
}));

/**
 * Turns the house to a side the short way round, with the spring, or at once
 * when the visitor asked for less motion: the visitor's turn takes up what
 * the scroll's turn leaves to that side.
 */
function turnTo(side: ShowcaseSide): void {
    const { rotation } = useRoofSide.getState();
    const from = rotation.get();
    const target = from + wrap(sideById(side).rotationDeg - scrollDeg - from);

    turning?.stop();
    turning = null;
    useRoofSide.setState({ side });

    if (prefersReducedMotion()) {
        rotation.jump(target);

        return;
    }

    turning = animate(rotation, target, SPRING);
}
