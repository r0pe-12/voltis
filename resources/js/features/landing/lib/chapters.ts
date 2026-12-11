/**
 * The seven chapters of the scroll story and the maths that decides which one
 * is on screen (docs/design/MOTION.md §2.2). `p` is the smoothed scroll
 * progress of the story, 0–1. No imports: the first paint uses this file.
 */

export type ChapterId = 1 | 2 | 3 | 4 | 5 | 6 | 7;

type Chapter = {
    id: ChapterId;
    /** Progress at which the chapter starts. */
    start: number;
    /** Progress at which it ends; the boundary belongs to the next chapter. */
    end: number;
    /** Name in the counter at the bottom left („01 / 07 · ZORA"). */
    navLabel: string;
};

export const CHAPTERS: readonly Chapter[] = [
    { id: 1, start: 0, end: 0.12, navLabel: 'ZORA' },
    { id: 2, start: 0.12, end: 0.28, navLabel: 'SUNCE I SJENKE' },
    { id: 3, start: 0.28, end: 0.44, navLabel: 'STRANA KROVA' },
    { id: 4, start: 0.44, end: 0.6, navLabel: 'PANELI I TOK ENERGIJE' },
    { id: 5, start: 0.6, end: 0.74, navLabel: 'REALNO VRIJEME' },
    { id: 6, start: 0.74, end: 0.88, navLabel: 'ZELENA AGENDA' },
    { id: 7, start: 0.88, end: 1, navLabel: 'PRONAĐI SVOJ KROV' },
];

/** Part of the progress over which a text block fades in. */
const TEXT_ENTER = 0.03;

/** Part of the progress over which a text block fades out. */
const TEXT_EXIT = 0.02;

const FIRST: ChapterId = 1;

const LAST: ChapterId = 7;

function clamp01(value: number): number {
    // A progress that is not a number counts as the start.
    return Number.isNaN(value) ? 0 : Math.min(1, Math.max(0, value));
}

function chapter(id: ChapterId): Chapter {
    return CHAPTERS[id - 1];
}

/** The `id` of a chapter's heading; its `<section>` is labelled by it. */
export function chapterHeadingId(id: ChapterId): string {
    return `poglavlje-${id}-naslov`;
}

/** Local progress of a chapter: 0 before its range, 1 after it. */
export function chapterProgress(p: number, id: ChapterId): number {
    const { start, end } = chapter(id);

    return clamp01((p - start) / (end - start));
}

/** The chapter the progress is in; a boundary belongs to the next one. */
export function activeChapter(p: number): ChapterId {
    const progress = clamp01(p);
    let active = FIRST;

    for (const { id, start } of CHAPTERS) {
        if (progress >= start) {
            active = id;
        }
    }

    return active;
}

/** Progress in the middle of a chapter's range. */
export function chapterMid(id: ChapterId): number {
    const { start, end } = chapter(id);

    return (start + end) / 2;
}

/**
 * The page scroll offset at which a chapter starts: the story scrolls
 * `storyHeight − viewportHeight` pixels while the progress goes 0 → 1.
 */
export function chapterScrollTop(
    id: ChapterId,
    layout: { storyTop: number; storyHeight: number; viewportHeight: number },
): number {
    const distance = Math.max(0, layout.storyHeight - layout.viewportHeight);

    return layout.storyTop + chapter(id).start * distance;
}

/**
 * Opacity and vertical offset (px) of a chapter's text block. It enters over
 * the first 0.03 of the progress in its range (`y` 16 → 0) and leaves over
 * the last 0.02 (`y` 0 → −12), linearly, so two blocks never show at once.
 * Chapter 1 is there from the very top and chapter 7 stays to the end.
 */
export function chapterTextState(
    p: number,
    id: ChapterId,
): { opacity: number; y: number } {
    const { start, end } = chapter(id);
    const progress = clamp01(p);

    if (progress < start) {
        return { opacity: 0, y: 16 };
    }

    if (progress > end) {
        return { opacity: 0, y: -12 };
    }

    if (id !== FIRST && progress < start + TEXT_ENTER) {
        const entered = (progress - start) / TEXT_ENTER;

        return { opacity: entered, y: 16 * (1 - entered) };
    }

    if (id !== LAST && progress > end - TEXT_EXIT) {
        const left = (progress - (end - TEXT_EXIT)) / TEXT_EXIT;

        return { opacity: 1 - left, y: -12 * left };
    }

    return { opacity: 1, y: 0 };
}
