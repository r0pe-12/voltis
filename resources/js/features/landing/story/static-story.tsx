import { motionValue } from 'motion/react';
import { SceneScrim } from '../chapters/chapter-frame';
import type { ShowcaseState } from '../data/use-showcase';
import type { ChapterId } from '../lib/chapters';
import { chapterHeadingId } from '../lib/chapters';
import { useRoofSide } from '../lib/roof-side';
import { CHAPTER_CONTENT } from './chapter-list';
import { ChapterCounter, SkipStoryLink } from './chapter-nav';
import { ChatLauncher } from './chat-launcher';
import { StoryContext } from './story-context';

/** The end of the story: every chapter shows its final state. */
const STORY_END = motionValue(1);

/**
 * The stills of the scene (`render-stills.ts`, `/?still=N[&side=…]`):
 * `ch{N}[-{side}]-{1440|390}.webp`; chapter 3 facing south is `ch3`.
 */
const stillPath = (name: string, width: 1440 | 390): string =>
    `/landing/stills/${name}-${width}.webp`;

/** The still of a chapter; chapter 3 shows the house turned to the side. */
function ChapterStill({ id }: { id: ChapterId }) {
    const side = useRoofSide((state) => state.side);
    const name = id === 3 && side !== 'south' ? `ch3-${side}` : `ch${id}`;

    return (
        <picture aria-hidden="true" className="absolute inset-0">
            {/* From `lg` up the text stands on the left, as in the desktop shot. */}
            <source
                media="(min-width: 1024px)"
                srcSet={stillPath(name, 1440)}
                width={1440}
                height={900}
            />
            <img
                src={stillPath(name, 390)}
                width={390}
                height={844}
                alt=""
                loading={id === 1 ? undefined : 'lazy'}
                decoding="async"
                className="h-full w-full object-cover object-top lg:object-center"
            />
        </picture>
    );
}

/**
 * The story without the scene (MOTION §4 and §6): with reduced motion,
 * without WebGL or on a weak device. The same seven chapters with the same
 * text and controls stand one under another, each in a frame of its own
 * over a still of the scene; nothing is pinned and no canvas loads.
 */
export function StaticStory({ showcase }: { showcase: ShowcaseState }) {
    return (
        <StoryContext value={{ mode: 'static', progress: STORY_END, showcase }}>
            <div data-story-static>
                <SkipStoryLink />
                {CHAPTER_CONTENT.map(({ id, Content }) => (
                    <section
                        key={id}
                        data-chapter={id}
                        data-active
                        aria-labelledby={chapterHeadingId(id)}
                        className="group/chapter relative h-svh min-h-[640px] overflow-hidden bg-ink-950"
                    >
                        <ChapterStill id={id} />
                        <SceneScrim />
                        <Content id={id} />
                        <ChapterCounter id={id} />
                    </section>
                ))}
                <ChatLauncher className="fixed right-5 bottom-4 lg:right-9 lg:bottom-8" />
            </div>
        </StoryContext>
    );
}
