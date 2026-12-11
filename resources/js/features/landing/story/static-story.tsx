import { motionValue } from 'motion/react';
import { SceneScrim } from '../chapters/chapter-frame';
import type { ShowcaseState } from '../data/use-showcase';
import { chapterHeadingId } from '../lib/chapters';
import { CHAPTER_CONTENT } from './chapter-list';
import { ChapterCounter, SkipStoryLink } from './chapter-nav';
import { ChatLauncher } from './chat-launcher';
import { StoryContext } from './story-context';

/** The end of the story: every chapter shows its final state. */
const STORY_END = motionValue(1);

/**
 * The story without the scene (MOTION §4 and §6): with reduced motion,
 * without WebGL or on a weak device. The same seven chapters with the same
 * text and controls stand one under another, each in a frame of its own;
 * nothing is pinned and no canvas loads.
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
