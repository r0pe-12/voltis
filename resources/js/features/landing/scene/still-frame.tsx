import { motionValue } from 'motion/react';
import { lazy, Suspense, useLayoutEffect, useMemo } from 'react';
import type { ShowcaseSide } from '@/types/contracts';
import type { ChapterId } from '../lib/chapters';
import { chapterMid, chapterProgress } from '../lib/chapters';
import { SIDES, scrollTurnAt, useRoofSide } from '../lib/roof-side';
import { SkyBackdrop } from '../story/sky-backdrop';
import { StoryContext } from '../story/story-context';
import SceneCanvas from './scene-canvas';

/** Chapter 7 is Montenegro, its own canvas. */
const MontenegroCanvas = lazy(() => import('../montenegro/montenegro-canvas'));

/**
 * One chapter of the scene as a still (`/?still=N`, MOTION §4 and §6): the
 * sky and the canvas at the middle of the chapter, over the whole window,
 * without text. The static story's pictures are screenshots of this.
 * `side` is the roof side for the stills of chapter 3
 * (`/?still=3&side=east`): the house stands turned to it. Chapter 7 is
 * Montenegro at the end of its flight, the whole country (kadar 7).
 */
export default function StillFrame({
    chapter,
    side,
}: {
    chapter: ChapterId;
    side?: ShowcaseSide;
}) {
    const progress = useMemo(
        () => motionValue(chapter === 7 ? 1 : chapterMid(chapter)),
        [chapter],
    );

    useLayoutEffect(() => {
        const turn = SIDES.find((s) => s.id === (side ?? 'south'));

        if (turn !== undefined) {
            // The scroll turns the house in chapter 3; the visitor's turn
            // takes up the rest to the side.
            const scrollDeg = scrollTurnAt(chapterProgress(progress.get(), 3));
            useRoofSide.setState({ side: turn.id });
            useRoofSide.getState().rotation.jump(turn.rotationDeg - scrollDeg);
        }
    }, [side, progress]);

    return (
        <StoryContext
            value={{ mode: 'scene', progress, showcase: { status: 'loading' } }}
        >
            <div
                aria-hidden="true"
                className="fixed inset-0 z-[100] bg-ink-950"
            >
                {chapter === 7 ? (
                    <Suspense fallback={null}>
                        <MontenegroCanvas still />
                    </Suspense>
                ) : (
                    <>
                        <SkyBackdrop />
                        <SceneCanvas still onDegrade={() => undefined} />
                    </>
                )}
            </div>
        </StoryContext>
    );
}
