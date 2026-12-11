import type { MotionValue } from 'motion/react';
import { createContext, useContext } from 'react';
import type { ShowcaseState } from '../data/use-showcase';
import type { RenderMode } from '../lib/render-mode';

export type Story = {
    /** `scene`: the pinned scroll story; `static`: chapters one under another. */
    mode: RenderMode;
    /**
     * Smoothed scroll progress of the story, 0–1. In the static story it is a
     * constant 1, so every chapter shows its end state.
     */
    progress: MotionValue<number>;
    /** The numbers of the landing, or their loading or error state. */
    showcase: ShowcaseState;
};

export const StoryContext = createContext<Story | null>(null);

/** The story a chapter, the navigation or a canvas belongs to. */
export function useStory(): Story {
    const story = useContext(StoryContext);

    if (story === null) {
        throw new Error('useStory() needs a story around it.');
    }

    return story;
}
