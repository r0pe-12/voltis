import { describe, expect, it } from 'vite-plus/test';
import {
    activeChapter,
    CHAPTERS,
    chapterMid,
    chapterProgress,
    chapterScrollTop,
    chapterTextState,
} from './chapters';

describe('CHAPTERS', () => {
    it('has the seven ranges of the scroll story', () => {
        expect(CHAPTERS.map((c) => [c.start, c.end])).toEqual([
            [0, 0.12],
            [0.12, 0.28],
            [0.28, 0.44],
            [0.44, 0.6],
            [0.6, 0.74],
            [0.74, 0.88],
            [0.88, 1],
        ]);
    });

    it('numbers and names the chapters for the navigation', () => {
        expect(CHAPTERS.map((c) => c.id)).toEqual([1, 2, 3, 4, 5, 6, 7]);
        expect(CHAPTERS.map((c) => c.navLabel)).toEqual([
            'ZORA',
            'SUNCE I SJENKE',
            'STRANA KROVA',
            'PANELI I TOK ENERGIJE',
            'REALNO VRIJEME',
            'ZELENA AGENDA',
            'PRONAĐI SVOJ KROV',
        ]);
    });
});

describe('chapterProgress', () => {
    it('is the local progress of a chapter, clamped to 0..1', () => {
        expect(chapterProgress(0.36, 3)).toBeCloseTo(0.5);
        expect(chapterProgress(0.1, 3)).toBe(0);
        expect(chapterProgress(0.9, 3)).toBe(1);
    });

    it('treats a progress that is not a number as the start', () => {
        expect(chapterProgress(Number.NaN, 3)).toBe(0);
    });
});

describe('activeChapter', () => {
    it('gives a boundary to the next chapter', () => {
        expect(activeChapter(0.12)).toBe(2);
        expect(activeChapter(1)).toBe(7);
    });

    it('covers the whole story and clamps outside it', () => {
        expect(activeChapter(0)).toBe(1);
        expect(activeChapter(0.1199)).toBe(1);
        expect(activeChapter(0.87)).toBe(6);
        expect(activeChapter(-0.5)).toBe(1);
        expect(activeChapter(1.5)).toBe(7);
        expect(activeChapter(Number.NaN)).toBe(1);
    });
});

describe('chapterMid', () => {
    it('is the middle of the range', () => {
        expect(chapterMid(1)).toBeCloseTo(0.06);
        expect(chapterMid(3)).toBeCloseTo(0.36);
        expect(chapterMid(7)).toBeCloseTo(0.94);
    });
});

describe('chapterScrollTop', () => {
    it('is the scroll offset of the start of the range', () => {
        expect(
            chapterScrollTop(3, {
                storyTop: 900,
                storyHeight: 6300,
                viewportHeight: 900,
            }),
        ).toBeCloseTo(2412);
        expect(
            chapterScrollTop(1, {
                storyTop: 900,
                storyHeight: 6300,
                viewportHeight: 900,
            }),
        ).toBe(900);
    });

    it('never scrolls above the story when it is shorter than the viewport', () => {
        expect(
            chapterScrollTop(7, {
                storyTop: 0,
                storyHeight: 600,
                viewportHeight: 900,
            }),
        ).toBe(0);
    });
});

describe('chapterTextState', () => {
    it('fades a block out over the last 0.02 of its range', () => {
        const out = chapterTextState(0.11, 1);

        expect(out.opacity).toBeCloseTo(0.5);
        expect(out.y).toBeCloseTo(-6);
    });

    it('fades a block in over the first 0.03 of its range', () => {
        const inn = chapterTextState(0.135, 2);

        expect(inn.opacity).toBeCloseTo(0.5);
        expect(inn.y).toBeCloseTo(8);
    });

    it('never shows two blocks at the same time', () => {
        for (let p = 0; p <= 1; p += 0.001) {
            expect(
                CHAPTERS.filter((c) => chapterTextState(p, c.id).opacity > 0)
                    .length,
            ).toBeLessThanOrEqual(1);
        }
    });

    it('shows chapter 1 from the very top and keeps chapter 7 to the end', () => {
        expect(chapterTextState(0, 1).opacity).toBe(1);
        expect(chapterTextState(0, 1).y).toBe(0);
        expect(chapterTextState(1, 7).opacity).toBe(1);
        expect(chapterTextState(1, 7).y).toBe(0);
    });

    it('is fully visible in the middle and hidden outside the range', () => {
        expect(chapterTextState(0.36, 3)).toEqual({ opacity: 1, y: 0 });
        expect(chapterTextState(0.2, 3)).toEqual({ opacity: 0, y: 16 });
        expect(chapterTextState(0.5, 3)).toEqual({ opacity: 0, y: -12 });
    });
});
