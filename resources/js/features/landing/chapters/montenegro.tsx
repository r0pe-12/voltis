import { motion, useMotionValueEvent } from 'motion/react';
import { useState } from 'react';
import { cn } from '@/lib/utils';
import type { ChapterId } from '../lib/chapters';
import { chapterProgress } from '../lib/chapters';
import { easeOut } from '../lib/easing';
import { useStory } from '../story/story-context';
import {
    AssistantButton,
    ChapterHeading,
    Eyebrow,
    Lead,
    MapLink,
} from './chapter-frame';

/** The heading comes in at this local progress, the buttons at the next. */
const HEADING_AT = 0.5;

const ACTIONS_AT = 0.65;

/** A block comes in over `--duration-base`, from 16 px lower. */
const ENTER_S = 0.25;

const enter = (shown: boolean) => ({
    initial: false as const,
    animate: shown ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 },
    transition: { duration: ENTER_S, ease: easeOut },
});

/**
 * Chapter 7, „Pronađi svoj krov" (landing-7-crna-gora-podnozje-1440 and
 * landing-7-crna-gora-390) over Montenegro from the air (MOTION §2.4): the
 * heading comes in at `t = 0.5`, the two ways on at `t = 0.65`; the
 * attribution of the terrain stays at the bottom left. On a phone the
 * heading is over the country and the text and buttons under it, so the
 * column spans the frame and only its two ends take the pointer. Keyboard
 * focus on a button shows it even before its moment.
 */
export function Montenegro({ id }: { id: ChapterId }) {
    const { progress } = useStory();
    const [t, setT] = useState(() => chapterProgress(progress.get(), id));
    const [focused, setFocused] = useState(false);
    const headingShown = t >= HEADING_AT;
    const actionsShown = t >= ACTIONS_AT || focused;

    useMotionValueEvent(progress, 'change', (p) => {
        const next = chapterProgress(p, id);
        // Only the two moments matter: re-render when one is crossed.
        setT((current) =>
            current >= HEADING_AT === next >= HEADING_AT &&
            current >= ACTIONS_AT === next >= ACTIONS_AT
                ? current
                : next,
        );
    });

    return (
        <>
            <div className="absolute inset-x-5 top-[10.8vh] bottom-33 flex flex-col items-center sm:inset-x-8 lg:inset-x-auto lg:top-[28.8vh] lg:bottom-auto lg:left-24 lg:w-[400px] lg:items-start">
                <div className="flex flex-col items-center group-data-[active=true]/chapter:pointer-events-auto lg:items-start">
                    <Eyebrow>CRNA GORA · 3D MAPA</Eyebrow>
                    <motion.div {...enter(headingShown)}>
                        <ChapterHeading
                            id={id}
                            className="mt-3 text-center text-[42px] leading-[46px] lg:mt-5 lg:text-left lg:text-[72px] lg:leading-[78px]"
                        >
                            Pronađi svoj krov
                        </ChapterHeading>
                    </motion.div>
                </div>
                <motion.div
                    {...enter(actionsShown)}
                    onFocus={() => setFocused(true)}
                    onBlur={(event) => {
                        if (
                            !event.currentTarget.contains(
                                event.relatedTarget as Node | null,
                            )
                        ) {
                            setFocused(false);
                        }
                    }}
                    className={cn(
                        'mt-auto flex w-full flex-col items-center lg:mt-5 lg:items-start',
                        actionsShown &&
                            'group-data-[active=true]/chapter:pointer-events-auto',
                    )}
                >
                    <Lead className="text-center text-[15px] leading-[22px] lg:text-left">
                        Klikni zgradu na mapi ili pusti asistenta da te vodi.
                        <span className="max-lg:hidden"> Bez prijave.</span>
                    </Lead>
                    <div className="mt-2.5 flex w-full flex-col gap-2.5 lg:mt-[34px] lg:w-[300px] lg:gap-3">
                        <MapLink className="lg:h-14">Otvori mapu</MapLink>
                        <AssistantButton className="lg:h-14" />
                    </div>
                </motion.div>
            </div>

            <p className="absolute bottom-[18px] left-5 max-w-[290px] text-[10px] leading-[14px] text-ink-400 sm:left-8 lg:bottom-5 lg:left-24 lg:max-w-none lg:text-[11px]">
                © OpenStreetMap contributors · Reljef: Copernicus WorldDEM-30 ©
                DLR e.V. 2010–2014, © Airbus Defence and Space GmbH 2014–2018,
                COPERNICUS (EU, ESA) · Tlo: © ESA WorldCover 2021, Copernicus
                Sentinel (CC BY 4.0)
            </p>
        </>
    );
}
