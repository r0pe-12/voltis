import { motion, useTransform } from 'motion/react';
import type { ReactNode } from 'react';
import { SourceBadge } from '@/components/source-badge';
import { formatNumber } from '@/lib/format';
import type { ChapterId } from '../lib/chapters';
import { chapterProgress } from '../lib/chapters';
import { timeOfDayLabel } from '../lib/sun-path';
import { useStory } from '../story/story-context';
import {
    ChapterCopy,
    ChapterHeading,
    Eyebrow,
    InlineSkeleton,
    Lead,
    ShowcaseError,
} from './chapter-frame';

/** The hours written over the time bar. */
const HOURS = ['06:00', '09:00', '12:00', '15:00', '18:00'];

function InputRow({
    children,
    badge,
}: {
    children: ReactNode;
    badge: ReactNode;
}) {
    return (
        <li className="flex min-h-11 items-center justify-between gap-4 border-t border-white/15 py-2 text-[15px] leading-6 text-white lg:min-h-[50px] lg:text-base">
            <span>{children}</span>
            {badge}
        </li>
    );
}

/**
 * The three things the estimate takes into account, each with its source.
 * The radius of the neighbours is the only number; while it loads it is a
 * skeleton, after a failure the row goes without it.
 */
function SunInputs() {
    const { showcase } = useStory();
    const ready = showcase.status === 'ready' ? showcase.data : null;
    const badge = (src: string) =>
        ready === null ? (
            showcase.status === 'loading' && (
                <InlineSkeleton className="h-[22px] w-16 rounded-full" />
            )
        ) : (
            <SourceBadge src={src} sources={ready.sources} />
        );
    const radius = ready?.facts.neighbor_radius.value ?? null;

    let neighbours: ReactNode;

    if (showcase.status === 'loading') {
        neighbours = (
            <>
                <span className="max-lg:hidden">Susjedne zgrade</span>
                <span className="lg:hidden">Susjedi</span> u krugu od{' '}
                <InlineSkeleton /> m
            </>
        );
    } else if (radius === null) {
        neighbours = (
            <>
                <span className="max-lg:hidden">Susjedne zgrade</span>
                <span className="lg:hidden">Susjedi</span> oko tebe
            </>
        );
    } else {
        neighbours = (
            <>
                <span className="max-lg:hidden">Susjedne zgrade</span>
                <span className="lg:hidden">Susjedi</span> u krugu od{' '}
                {formatNumber(radius)} m
            </>
        );
    }

    return (
        <>
            <ul className="dark mt-4 w-full border-b border-white/15 lg:mt-[33px]">
                <InputRow badge={badge('pvgis')}>
                    <span className="max-lg:hidden">
                        Brda i planine oko tebe
                    </span>
                    <span className="lg:hidden">Brda oko tebe</span>
                </InputRow>
                <InputRow badge={badge('overture')}>{neighbours}</InputRow>
                <InputRow badge={badge('open-meteo-forecast')}>
                    Sunce i oblaci po satima
                </InputRow>
            </ul>
            {showcase.status === 'error' && (
                <ShowcaseError retry={showcase.retry} className="mt-2" />
            )}
        </>
    );
}

/**
 * The time bar under the scene (landing-2-sunce-1440): the day from 06:00 to
 * 18:00 follows the chapter's progress, as the sun crosses the sky. The fill
 * grows with `scaleX` and the time label moves with `x`.
 */
function TimeBar({ id }: { id: ChapterId }) {
    const { progress } = useStory();
    const t = useTransform(progress, (p) => chapterProgress(p, id));
    const x = useTransform(t, (value) => `${value * 100}%`);
    const label = useTransform(t, timeOfDayLabel);

    return (
        <div
            aria-hidden="true"
            className="absolute right-[8.3%] bottom-[10.6vh] w-[38.9%] max-lg:hidden"
        >
            <div className="flex justify-between font-mono text-[11px] leading-4 text-ink-400">
                {HOURS.map((hour) => (
                    <span key={hour}>{hour}</span>
                ))}
            </div>
            <div className="relative mt-[18px] h-[3px] rounded-full bg-white/20">
                <motion.div
                    style={{ scaleX: t }}
                    className="absolute inset-0 origin-left rounded-full bg-sun-500"
                />
                <motion.div style={{ x }} className="absolute inset-0">
                    <motion.span className="absolute top-1/2 left-0 -translate-x-1/2 -translate-y-1/2 rounded-full bg-sun-500 px-2 py-0.5 font-mono text-[11px] leading-4 font-semibold text-ink-950 tabular-nums">
                        {label}
                    </motion.span>
                </motion.div>
            </div>
        </div>
    );
}

/**
 * Chapter 2, „Sunce i sjenke" (landing-2-sunce-1440/390): what the estimate
 * of a roof takes into account, with sources, and in the scene the sun
 * crossing the sky over a day.
 */
export function SunAndShadows({ id }: { id: ChapterId }) {
    const { mode } = useStory();

    return (
        <>
            <ChapterCopy className="lg:top-[26.3vh] lg:w-[561px]">
                <Eyebrow>SAMO ZA TVOJ KROV</Eyebrow>
                <ChapterHeading id={id} className="mt-2.5 lg:mt-6">
                    Svaki krov ima svoje sunce
                </ChapterHeading>
                <Lead className="mt-3.5 lg:mt-[25px]">
                    <span className="max-lg:hidden">
                        Računamo kako sunce prelazi baš preko tvoje adrese i
                        kada na krov pada sjenka brda ili susjednih zgrada — sat
                        po sat.
                    </span>
                    <span className="lg:hidden">
                        Putanja sunca iznad tvoje adrese i sjenka brda i
                        susjednih zgrada, sat po sat.
                    </span>
                </Lead>
                <SunInputs />
            </ChapterCopy>
            {mode === 'scene' && <TimeBar id={id} />}
        </>
    );
}
