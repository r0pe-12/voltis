import {
    motion,
    useMotionValueEvent,
    useScroll,
    useSpring,
    useTransform,
} from 'motion/react';
import type { ReactNode } from 'react';
import { lazy, Suspense, useEffect, useRef, useState } from 'react';
import { cn } from '@/lib/utils';
import { SceneScrim } from '../chapters/chapter-frame';
import type { ShowcaseState } from '../data/use-showcase';
import type { ChapterId } from '../lib/chapters';
import {
    activeChapter,
    chapterHeadingId,
    chapterScrollTop,
    chapterTextState,
    CHAPTERS,
} from '../lib/chapters';
import { easeInOut } from '../lib/easing';
import { houseFogAt, montenegroOpacity, montenegroShown } from '../lib/terrain';
import { CHAPTER_CONTENT } from './chapter-list';
import { ChapterNav, SkipStoryLink } from './chapter-nav';
import { ChatLauncher } from './chat-launcher';
import { SkyBackdrop } from './sky-backdrop';
import { StoryContext, useStory } from './story-context';

/** The house scene: `three` and the scene load after the first paint. */
const SceneCanvas = lazy(() => import('../scene/scene-canvas'));

/**
 * Montenegro from the air (chapter 7): its own canvas, loaded with its data
 * once the story reaches chapter 6.
 */
const MontenegroCanvas = lazy(() => import('../montenegro/montenegro-canvas'));

const MONTENEGRO_LOAD_FROM = CHAPTERS[5].start;

/** Wait for an idle moment at most this long before loading the scene. */
const SCENE_LOAD_FALLBACK_MS = 1500;

/**
 * True once the browser has had an idle moment after the first paint, or the
 * visitor has scrolled: the moment to start loading the 3D part.
 */
function useSceneWanted(): boolean {
    const [wanted, setWanted] = useState(false);

    useEffect(() => {
        const want = () => setWanted(true);
        const cancelIdle =
            typeof window.requestIdleCallback === 'function'
                ? window.cancelIdleCallback.bind(
                      window,
                      window.requestIdleCallback(want),
                  )
                : window.clearTimeout.bind(
                      window,
                      window.setTimeout(want, SCENE_LOAD_FALLBACK_MS),
                  );

        window.addEventListener('scroll', want, { once: true, passive: true });

        return () => {
            cancelIdle();
            window.removeEventListener('scroll', want);
        };
    }, []);

    return wanted;
}

/**
 * One chapter of the pinned frame. Its text fades in and out with the
 * progress (MOTION §2.2), so only the chapter on screen is visible. The
 * others stay in the document and in the tab order: when the keyboard
 * enters one, the page scrolls to it (MOTION §8).
 */
function PinnedChapter({
    id,
    active,
    onFocusOffScreen,
    children,
}: {
    id: ChapterId;
    active: boolean;
    onFocusOffScreen: (id: ChapterId) => void;
    children: ReactNode;
}) {
    const { progress } = useStory();
    const opacity = useTransform(
        progress,
        (p) => chapterTextState(p, id).opacity,
    );
    const y = useTransform(progress, (p) => chapterTextState(p, id).y);

    return (
        <motion.section
            data-chapter={id}
            data-active={active}
            aria-labelledby={chapterHeadingId(id)}
            style={{ opacity, y }}
            onFocus={() => {
                if (activeChapter(progress.get()) !== id) {
                    onFocusOffScreen(id);
                }
            }}
            className="group/chapter pointer-events-none absolute inset-0"
        >
            {children}
        </motion.section>
    );
}

/**
 * The scroll story (MOTION §2): a section seven viewports tall with a pinned
 * frame. One smoothed scroll progress drives the text of the seven chapters
 * and the lazily loaded scene; the text is in the document from the first
 * paint and does not wait for the scene.
 */
export function ScrollStory({
    showcase,
    onDegrade,
}: {
    showcase: ShowcaseState;
    /** The scene cannot run smoothly here: switch to the static story. */
    onDegrade: () => void;
}) {
    const storyRef = useRef<HTMLElement>(null);
    const { scrollYProgress } = useScroll({
        target: storyRef,
        offset: ['start start', 'end end'],
    });
    const progress = useSpring(scrollYProgress, {
        stiffness: 120,
        damping: 30,
        mass: 0.4,
    });
    const [active, setActive] = useState<ChapterId>(() =>
        activeChapter(progress.get()),
    );
    const sceneWanted = useSceneWanted();
    const [montenegroWanted, setMontenegroWanted] = useState(
        () => progress.get() >= MONTENEGRO_LOAD_FROM,
    );
    const [montenegro, setMontenegro] = useState(() =>
        montenegroShown(progress.get()),
    );
    // The hand-over to Montenegro follows the scroll (MOTION §2.4).
    const montenegroFade = useTransform(progress, montenegroOpacity);
    const houseFade = useTransform(montenegroFade, (o) => 1 - o);
    // The house fades into the night sky as it fogs over, so its lights
    // never shine through the dark of the hand-over.
    const houseCanvasFade = useTransform(
        progress,
        (p) => 1 - easeInOut(houseFogAt(p)),
    );

    useMotionValueEvent(progress, 'change', (p) => {
        setActive(activeChapter(p));
        setMontenegro(montenegroShown(p));

        if (p >= MONTENEGRO_LOAD_FROM) {
            setMontenegroWanted(true);
        }
    });

    const scrollToChapter = (id: ChapterId) => {
        const story = storyRef.current;

        if (story === null) {
            return;
        }

        const reducedMotion = window.matchMedia(
            '(prefers-reduced-motion: reduce)',
        ).matches;

        window.scrollTo({
            top: Math.round(
                chapterScrollTop(id, {
                    storyTop: story.offsetTop,
                    storyHeight: story.offsetHeight,
                    viewportHeight: window.innerHeight,
                }),
            ),
            behavior: reducedMotion ? 'auto' : 'smooth',
        });
    };

    return (
        <StoryContext value={{ mode: 'scene', progress, showcase }}>
            <section
                ref={storyRef}
                data-story
                className="relative h-[700vh] supports-[height:100svh]:h-[700svh]"
            >
                <div
                    data-story-pinned
                    className="sticky top-0 h-screen overflow-hidden bg-ink-950 supports-[height:100lvh]:h-lvh"
                >
                    <SkipStoryLink />
                    <SkyBackdrop />
                    <motion.div
                        aria-hidden="true"
                        style={{ opacity: houseCanvasFade }}
                        className={cn(
                            'absolute inset-0',
                            montenegro && 'invisible',
                        )}
                    >
                        {sceneWanted && (
                            <Suspense fallback={null}>
                                <SceneCanvas onDegrade={onDegrade} />
                            </Suspense>
                        )}
                    </motion.div>
                    <motion.div style={{ opacity: houseFade }}>
                        <SceneScrim />
                    </motion.div>
                    {montenegroWanted && (
                        <motion.div
                            aria-hidden="true"
                            style={{ opacity: montenegroFade }}
                            className="pointer-events-none absolute inset-0"
                        >
                            <Suspense fallback={null}>
                                <MontenegroCanvas />
                            </Suspense>
                            {/* Lighter than the scrim of the house: the country stays in view. */}
                            <div className="absolute inset-0 bg-linear-to-t from-ink-950 from-24% via-ink-950/70 via-31% to-ink-950/0 to-42% lg:bg-linear-to-r lg:from-ink-950/90 lg:from-10% lg:via-ink-950/60 lg:via-27% lg:to-ink-950/0 lg:to-44%" />
                        </motion.div>
                    )}
                    {/*
                     * The text, the counter and the chat keep to the visible
                     * part of the frame: the frame itself is as tall as the
                     * screen with the browser's bars folded away (no canvas
                     * resize when they fold), so with the bars out its
                     * bottom is under them. The scene under it keeps the
                     * pointer; the text and the buttons take it back.
                     */}
                    <div className="pointer-events-none absolute inset-x-0 top-0 h-full supports-[height:100dvh]:h-dvh">
                        {CHAPTER_CONTENT.map(({ id, Content }) => (
                            <PinnedChapter
                                key={id}
                                id={id}
                                active={id === active}
                                onFocusOffScreen={scrollToChapter}
                            >
                                <Content id={id} />
                            </PinnedChapter>
                        ))}
                        <ChapterNav
                            active={active}
                            onSelect={scrollToChapter}
                        />
                        <ChatLauncher className="pointer-events-auto absolute right-5 bottom-4 lg:right-9 lg:bottom-8" />
                    </div>
                </div>
            </section>
        </StoryContext>
    );
}
