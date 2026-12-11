import { Rotate3d } from 'lucide-react';
import {
    animate,
    motion,
    useMotionValue,
    useMotionValueEvent,
    useReducedMotion,
    useTransform,
} from 'motion/react';
import type { KeyboardEvent } from 'react';
import { useEffect, useId, useRef } from 'react';
import { focusRingClass } from '@/components/app-header';
import { SourceBadge } from '@/components/source-badge';
import { formatDate, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ShowcaseResponse, ShowcaseSide } from '@/types/contracts';
import type { ChapterId } from '../lib/chapters';
import { easeOut } from '../lib/easing';
import { SIDES, sidePercentages, useRoofSide } from '../lib/roof-side';
import { useStory } from '../story/story-context';
import {
    ChapterCopy,
    ChapterHeading,
    Eyebrow,
    InlineSkeleton,
    Lead,
    ShowcaseError,
} from './chapter-frame';

/** The big number counts to a new share in 400 ms (MOTION §2.5). */
const COUNT_S = 0.4;

const percent = (value: number): string => `${formatNumber(value)} %`;

/**
 * „Strana krova": four radios in a row; the arrow keys move the choice, as in
 * any radio group, and the house turns with it.
 */
function SideRadios({ labelledBy }: { labelledBy: string }) {
    const side = useRoofSide((state) => state.side);
    const buttons = useRef<(HTMLButtonElement | null)[]>([]);

    const onKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
        const step =
            event.key === 'ArrowRight' || event.key === 'ArrowDown'
                ? 1
                : event.key === 'ArrowLeft' || event.key === 'ArrowUp'
                  ? -1
                  : 0;

        if (step === 0) {
            return;
        }

        event.preventDefault();
        const index = SIDES.findIndex((s) => s.id === side);
        const next = (index + step + SIDES.length) % SIDES.length;
        useRoofSide.getState().select(SIDES[next].id);
        buttons.current[next]?.focus();
    };

    return (
        <div
            role="radiogroup"
            aria-labelledby={labelledBy}
            onKeyDown={onKeyDown}
            className="grid grid-cols-4 gap-1 rounded-lg bg-white/8 p-1 max-lg:w-full lg:flex"
        >
            {SIDES.map(({ id, label }, i) => {
                const checked = id === side;

                return (
                    <button
                        key={id}
                        ref={(button) => {
                            buttons.current[i] = button;
                        }}
                        type="button"
                        role="radio"
                        aria-checked={checked}
                        tabIndex={checked ? 0 : -1}
                        onClick={() => useRoofSide.getState().select(id)}
                        className={cn(
                            'h-11 rounded-md px-3 text-sm font-medium transition-colors duration-(--duration-fast) lg:h-9',
                            checked
                                ? 'bg-sun-500 font-semibold text-ink-950'
                                : 'text-white hover:bg-white/10',
                            focusRingClass('dark'),
                        )}
                    >
                        {label}
                    </button>
                );
            })}
        </div>
    );
}

/**
 * The big share: the final value is in the live region at once for screen
 * readers; the visible number counts to it (at once with reduced motion and
 * in the static story, MOTION §4).
 */
function SharePercent({ value }: { value: number }) {
    const { mode } = useStory();
    const shown = useMotionValue(value);
    const text = useTransform(shown, (v) => formatNumber(Math.round(v)));
    const reduced = useReducedMotion();
    const instant = reduced === true || mode === 'static';

    useEffect(() => {
        if (instant) {
            shown.jump(value);

            return;
        }

        const counting = animate(shown, value, {
            duration: COUNT_S,
            ease: easeOut,
        });

        return () => counting.stop();
    }, [shown, value, instant]);

    return (
        <p className="font-display text-[46px] leading-none font-bold tracking-[-0.04em] whitespace-nowrap text-white tabular-nums lg:text-[68px]">
            <span aria-live="polite" className="sr-only">
                {percent(value)}
            </span>
            <span aria-hidden="true">
                <motion.span>{text}</motion.span> %
            </span>
        </p>
    );
}

/** The four sides as bars, their width the share of the south. */
function SideBars({
    shares,
    side,
}: {
    shares: Record<ShowcaseSide, number | null>;
    side: ShowcaseSide;
}) {
    return (
        <ul aria-label="Struja po strani krova" className="flex flex-col gap-2">
            {SIDES.map(({ id, label }) => {
                const share = shares[id];
                const chosen = id === side;

                return (
                    <li
                        key={id}
                        className="grid grid-cols-[76px_1fr_48px] items-center gap-3 text-[13px] leading-[19px] lg:grid-cols-[84px_298px_48px]"
                    >
                        <span
                            className={
                                chosen
                                    ? 'font-semibold text-white'
                                    : 'text-ink-200'
                            }
                        >
                            {label}
                        </span>
                        <span
                            aria-hidden="true"
                            className="relative h-1.5 overflow-hidden rounded-full bg-white/10"
                        >
                            <span
                                style={{
                                    transform: `scaleX(${(share ?? 0) / 100})`,
                                }}
                                className={cn(
                                    'absolute inset-0 origin-left rounded-full transition-colors duration-(--duration-fast)',
                                    chosen ? 'bg-sun-500' : 'bg-white/45',
                                )}
                            />
                        </span>
                        <span
                            className={cn(
                                'font-mono text-xs tabular-nums',
                                chosen
                                    ? 'font-semibold text-white'
                                    : 'text-ink-200',
                            )}
                        >
                            {share === null ? '—' : percent(share)}
                        </span>
                    </li>
                );
            })}
        </ul>
    );
}

/** The share of the chosen side, its source and the bars of all four. */
function SideFigures({
    data,
    side,
}: {
    data: ShowcaseResponse;
    side: ShowcaseSide;
}) {
    const shares = sidePercentages(data.orientation);
    const share = shares[side];
    const src = data.orientation.find((row) => row.side === side)?.yield.src;
    const tableSrc = data.orientation.find((row) => row.side === 'south')?.yield
        .src;
    const table = tableSrc === undefined ? undefined : data.sources[tableSrc];

    return (
        <>
            <div className="mt-4 flex items-center gap-4 lg:mt-[26px]">
                {share === null ? (
                    <p className="font-display text-[46px] leading-none font-bold text-white lg:text-[68px]">
                        <span aria-live="polite" className="sr-only">
                            nema podatka
                        </span>
                        <span aria-hidden="true">—</span>
                    </p>
                ) : (
                    <SharePercent value={share} />
                )}
                <div className="flex min-w-0 flex-col items-start gap-2 font-mono text-xs lg:text-sm">
                    <p className="text-ink-200">struje u odnosu na jug</p>
                    <div className="flex items-center gap-2">
                        {src !== undefined && (
                            <SourceBadge src={src} sources={data.sources} />
                        )}
                        {side === 'south' && (
                            <p className="text-xs text-sun-400 max-lg:hidden">
                                najviše što krov može
                            </p>
                        )}
                    </div>
                </div>
            </div>
            <div className="mt-4 lg:mt-[26px]">
                <SideBars shares={shares} side={side} />
            </div>
            {table !== undefined && (
                <p className="mt-4 font-mono text-[11px] leading-4 text-ink-400">
                    Izvor: {table.label}
                    {table.date !== null && ` · ${formatDate(table.date)}`}
                </p>
            )}
        </>
    );
}

/** Placeholders for the number and the bars while the showcase loads. */
function SideFiguresLoading() {
    return (
        <>
            <div className="mt-4 flex items-center gap-4 lg:mt-[26px]">
                <InlineSkeleton className="h-12 w-36 lg:h-[60px] lg:w-44" />
                <InlineSkeleton className="h-4 w-40" />
            </div>
            <div className="mt-4 flex flex-col gap-3 lg:mt-[26px]">
                {SIDES.map(({ id }) => (
                    <InlineSkeleton key={id} className="h-3 w-full" />
                ))}
            </div>
        </>
    );
}

/** The card of the chapter (landing-3-strana-krova, the frame on the left). */
function SideCard() {
    const { showcase } = useStory();
    const side = useRoofSide((state) => state.side);
    const labelId = useId();

    return (
        <div className="dark mt-4 w-full rounded-2xl border border-white/12 bg-ink-900/85 p-4 backdrop-blur-sm lg:mt-5 lg:px-6 lg:py-6">
            <div className="flex items-center justify-between gap-4">
                <p id={labelId} className="text-sm text-ink-200 max-lg:sr-only">
                    Strana krova
                </p>
                <SideRadios labelledBy={labelId} />
            </div>
            {showcase.status === 'ready' && (
                <SideFigures data={showcase.data} side={side} />
            )}
            {showcase.status === 'loading' && <SideFiguresLoading />}
            {showcase.status === 'error' && (
                <ShowcaseError retry={showcase.retry} className="mt-4" />
            )}
        </div>
    );
}

/**
 * Over the scene: which way the roof faces („KROV GLEDA NA JUG"), changing
 * with a short fade, and the hint that the house can be dragged.
 */
function SceneLabels() {
    const side = useRoofSide((state) => state.side);
    const { sceneLabel } = SIDES.find((s) => s.id === side) ?? SIDES[0];

    return (
        <div aria-hidden="true" className="max-lg:hidden">
            <p className="absolute top-[21%] left-[70%] rounded-md bg-sun-500 px-2.5 py-1.5 font-mono text-xs leading-4 font-semibold tracking-[0.08em] text-ink-950">
                <span
                    key={side}
                    className="block animate-in duration-(--duration-fast) fade-in"
                >
                    {sceneLabel}
                </span>
            </p>
            <p className="absolute top-[82%] left-[65.5%] flex h-[34px] items-center gap-2 rounded-full bg-white px-3.5 text-[13px] font-semibold text-ink-950">
                <Rotate3d className="size-4" />
                prevuci da okreneš kuću
            </p>
        </div>
    );
}

/**
 * Chapter 3, „Strana krova" (landing-3-strana-krova-1440/390, stanje Istok):
 * the scroll turns the house through the sides and the visitor can turn it
 * further, and sees how much a roof facing each side gives, as a share of
 * the south. Every share comes from the showcase. In the static story the
 * scroll turns nothing (MOTION §4).
 */
export function RoofSide({ id }: { id: ChapterId }) {
    const { mode, progress } = useStory();
    const follows = mode === 'scene';

    useEffect(() => {
        if (follows) {
            useRoofSide.getState().follow(progress.get());
        }
    }, [follows, progress]);
    useMotionValueEvent(progress, 'change', (p) => {
        if (follows) {
            useRoofSide.getState().follow(p);
        }
    });

    return (
        <>
            <ChapterCopy className="lg:top-[13.2vh] lg:w-[600px]">
                <Eyebrow>
                    <span className="max-lg:hidden">PROBAJ · OKRENI KUĆU</span>
                    <span className="lg:hidden">OKRENI KUĆU PRSTOM</span>
                </Eyebrow>
                <ChapterHeading
                    id={id}
                    className="mt-2.5 text-[28px] leading-8 lg:mt-5 lg:text-[49px] lg:leading-[53px]"
                >
                    Na koju stranu gleda tvoj krov?
                </ChapterHeading>
                <Lead className="mt-5 max-lg:hidden">
                    Okreni kuću i vidi koliko struje daje isti krov. Kad gleda
                    na jug, daje najviše. Kad gleda na sjever, skoro upola
                    manje.
                </Lead>
                <SideCard />
            </ChapterCopy>
            {mode === 'scene' && <SceneLabels />}
        </>
    );
}
