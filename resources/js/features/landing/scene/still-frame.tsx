import { motionValue } from 'motion/react';
import { useMemo } from 'react';
import type { ShowcaseSide } from '@/types/contracts';
import type { ChapterId } from '../lib/chapters';
import { chapterMid } from '../lib/chapters';
import { SkyBackdrop } from '../story/sky-backdrop';
import { StoryContext } from '../story/story-context';
import SceneCanvas from './scene-canvas';

/**
 * One chapter of the scene as a still (`/?still=N`, MOTION §4 and §6): the
 * sky and the canvas at the middle of the chapter, over the whole window,
 * without text. The static story's pictures are screenshots of this.
 * `side` is the roof side for the stills of chapter 3; that chapter turns
 * the house to it.
 */
export default function StillFrame({
    chapter,
}: {
    chapter: ChapterId;
    side?: ShowcaseSide;
}) {
    const progress = useMemo(() => motionValue(chapterMid(chapter)), [chapter]);

    return (
        <StoryContext
            value={{ mode: 'scene', progress, showcase: { status: 'loading' } }}
        >
            <div
                aria-hidden="true"
                className="fixed inset-0 z-[100] bg-ink-950"
            >
                <SkyBackdrop />
                <SceneCanvas still onDegrade={() => undefined} />
            </div>
        </StoryContext>
    );
}
