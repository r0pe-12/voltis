import { CalendarClock, FileCheck, FileText, Leaf } from 'lucide-react';
import type { MotionValue } from 'motion/react';
import {
    animate,
    motion,
    useMotionValue,
    useMotionValueEvent,
    useReducedMotion,
    useTransform,
} from 'motion/react';
import type { ReactNode } from 'react';
import { useEffect, useState } from 'react';
import { SourceBadge } from '@/components/source-badge';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ChapterId } from '../lib/chapters';
import { chapterProgress } from '../lib/chapters';
import { easeOut } from '../lib/easing';
import type { PaperStatus } from '../lib/green-agenda';
import { co2View, factorText, paperworkState } from '../lib/green-agenda';
import { useStory } from '../story/story-context';
import {
    ChapterCopy,
    ChapterHeading,
    Eyebrow,
    InlineSkeleton,
    Lead,
    ShowcaseError,
} from './chapter-frame';

/** The source of the CEDIS card: the procedure the papers belong to. */
const CEDIS_SRC = 'law:153-dev';

/** The cards come in at this local progress (MOTION §2.8). */
const CARDS_AT = 0.1;

/** Card entry (`--duration-base`) and the gap between the two cards. */
const ENTER_S = 0.25;

const STAGGER_S = 0.07;

/** The CO₂ count (`--duration-slow`) and the tick of a filled paper. */
const COUNT_S = 0.6;

const TICK_S = 0.2;

const PAPERS: {
    key: 'dev001' | 'dev002' | 'annex1';
    code: string;
    name: string;
}[] = [
    { key: 'dev001', code: '153-DEV-001', name: 'Zahtjev za tehničke uslove' },
    { key: 'dev002', code: '153-DEV-002', name: 'Obavještenje o izgradnji' },
    { key: 'annex1', code: 'Prilog 1', name: 'Izjava izvođača' },
];

const STATUS_TEXT: Record<PaperStatus, string> = {
    waiting: 'čeka',
    filling: 'popunjava se…',
    filled: 'popunjeno',
};

type Statuses = Record<(typeof PAPERS)[number]['key'], PaperStatus>;

function statusesAt(t: number): Statuses {
    const state = paperworkState(t);

    return {
        dev001: state.dev001,
        dev002: state.dev002.status,
        annex1: state.annex1.status,
    };
}

const sameStatuses = (a: Statuses, b: Statuses): boolean =>
    a.dev001 === b.dev001 && a.dev002 === b.dev002 && a.annex1 === b.annex1;

/**
 * The yearly saving: the final value is in the document at once for screen
 * readers; the visible number counts up to it when the card comes in (at
 * once with reduced motion).
 */
function Co2Count({ kg, entered }: { kg: number; entered: boolean }) {
    const shown = useMotionValue(entered ? kg : 0);
    const text = useTransform(shown, (v) => formatNumber(Math.round(v)));
    const reduced = useReducedMotion();

    useEffect(() => {
        if (!entered) {
            shown.jump(0);

            return;
        }

        if (reduced === true || shown.get() === kg) {
            shown.jump(kg);

            return;
        }

        const counting = animate(shown, kg, {
            duration: COUNT_S,
            ease: easeOut,
        });

        return () => counting.stop();
    }, [shown, kg, entered, reduced]);

    return (
        <p className="font-semibold whitespace-nowrap text-ink-950 tabular-nums lg:mt-2 lg:font-display lg:text-[34px] lg:leading-10 lg:font-bold lg:tracking-[-0.03em]">
            <span className="sr-only">{`${formatNumber(kg)} kg`}</span>
            <span aria-hidden="true">
                <motion.span>{text}</motion.span> kg
            </span>
        </p>
    );
}

/** The dashed „nepotvrđeno" pill, as the source badge draws it. */
function UnconfirmedPill() {
    return (
        <span className="inline-flex h-[22px] w-fit items-center rounded-full border border-dashed border-sun-600 bg-warning-soft px-2 font-mono text-[11px] text-warning">
            nepotvrđeno
        </span>
    );
}

/**
 * What the CO₂ card says (landing-6, with the decision on CO₂ of the plan):
 * the yearly saving of the example roof, else the factor alone, else
 * „nepotvrđeno" without a number.
 */
function Co2Body({
    data,
    entered,
}: {
    data: ShowcaseResponse;
    entered: boolean;
}) {
    const factor = data.facts.emission_factor;
    const view = co2View(factor, data.yearly, data.sources);
    const kw = data.roof.system_kw;

    if (view.kind === 'unconfirmed') {
        return (
            <>
                <p className="mt-2 text-[13px] leading-5 text-ink-600 max-lg:hidden">
                    koliko struje proizvedeš × koliko CO₂ nastaje po kWh iz
                    mreže
                </p>
                <span className="lg:mt-2">
                    {data.sources[factor.src]?.needs_source === true ? (
                        <SourceBadge src={factor.src} sources={data.sources} />
                    ) : (
                        <UnconfirmedPill />
                    )}
                </span>
                <p className="mt-3 text-xs leading-[18px] text-ink-500 max-lg:hidden">
                    Tim još bira zvaničan podatak. Uvijek piše koji je korišćen.
                </p>
            </>
        );
    }

    if (view.kind === 'factor') {
        return (
            <p className="flex flex-wrap items-center gap-x-2 gap-y-1 text-sm leading-5 text-ink-950 lg:mt-2 lg:text-[15px] lg:leading-[22px] lg:font-semibold">
                <span>{`${factorText(view.factor)} kg CO₂ manje za svaki kWh sa krova`}</span>
                <SourceBadge src={factor.src} sources={data.sources} />
            </p>
        );
    }

    return (
        <>
            <Co2Count kg={view.kg} entered={entered} />
            <p className="flex items-center gap-2 text-sm leading-5 text-ink-700 lg:text-[13px]">
                <span>manje CO₂ godišnje</span>
                <SourceBadge
                    src={data.yearly.co2_kg_year.src}
                    sources={data.sources}
                />
            </p>
            <p className="mt-auto flex flex-wrap items-center gap-x-2 gap-y-1 pt-3 text-xs leading-4 text-ink-500 max-lg:hidden">
                <span>{`sistem od ${formatNumber(kw.value, Number.isInteger(kw.value) ? 0 : 1)} kW`}</span>
                <SourceBadge src={kw.src} sources={data.sources} />
            </p>
        </>
    );
}

/**
 * The CO₂ card. On a phone it is a single line under the CEDIS card, as in
 * landing-6-zelena-agenda-390.
 */
function Co2Card({ entered }: { entered: boolean }) {
    const { showcase } = useStory();
    const numbered =
        showcase.status === 'ready' &&
        co2View(
            showcase.data.facts.emission_factor,
            showcase.data.yearly,
            showcase.data.sources,
        ).kind !== 'unconfirmed';

    return (
        <div
            role="group"
            aria-labelledby="ch6-co2-title"
            className="flex flex-wrap items-center gap-x-2.5 gap-y-1 lg:h-full lg:flex-col lg:flex-nowrap lg:items-start lg:rounded-[20px] lg:bg-white lg:p-5"
        >
            <span className="flex items-center justify-center text-[#3DDC97] lg:size-10 lg:rounded-lg lg:bg-success-soft lg:text-success">
                <Leaf aria-hidden="true" className="size-[18px] lg:size-5" />
            </span>
            <p
                id="ch6-co2-title"
                className={cn(
                    'text-sm leading-5 font-semibold text-white lg:mt-5 lg:text-[17px] lg:leading-6 lg:text-ink-950',
                    numbered && 'max-lg:sr-only',
                )}
            >
                Ušteda CO₂
            </p>
            <div className="contents lg:flex lg:flex-1 lg:flex-col lg:items-start max-lg:[&_p]:text-white">
                {showcase.status === 'ready' && (
                    <Co2Body data={showcase.data} entered={entered} />
                )}
                {showcase.status === 'loading' && (
                    <InlineSkeleton className="h-5 w-24 lg:mt-3 lg:h-9 lg:w-32 lg:bg-ink-100" />
                )}
                {showcase.status === 'error' && (
                    <ShowcaseError
                        retry={showcase.retry}
                        className="lg:mt-2 lg:[&_p]:text-ink-600 lg:[&>button]:text-sun-700"
                    />
                )}
            </div>
        </div>
    );
}

/** A paper's icon: a tick when it is filled, a page while it waits. */
function PaperIcon({ status }: { status: PaperStatus }) {
    const { mode } = useStory();
    const reduced = useReducedMotion();
    const filled = status === 'filled';
    // The static story shows the end state at once; it is also what the
    // server renders, where reduced motion is not known yet.
    const pop = filled && reduced !== true && mode === 'scene';
    const Icon = filled ? FileCheck : FileText;

    return (
        <span
            className={cn(
                'flex shrink-0 items-center justify-center lg:size-9 lg:rounded-md',
                filled
                    ? 'text-success lg:bg-ink-950 lg:text-sun-500'
                    : 'text-ink-600 lg:bg-ink-100 lg:text-ink-500',
            )}
        >
            <motion.span
                key={status}
                initial={pop ? { scale: 0.6 } : false}
                animate={{ scale: 1 }}
                transition={{ duration: TICK_S, ease: easeOut }}
                className="flex"
            >
                <Icon aria-hidden="true" className="size-[18px]" />
            </motion.span>
        </span>
    );
}

/** The bar of the paper being filled, drawn with `scaleX`. */
function PaperBar({
    t,
    paper,
    visible,
}: {
    t: MotionValue<number>;
    paper: 'dev002' | 'annex1';
    visible: boolean;
}) {
    const scaleX = useTransform(t, (v) => paperworkState(v)[paper].progress);

    return (
        <span
            aria-hidden="true"
            className={cn(
                'mt-1.5 block h-[3px] w-full overflow-hidden rounded-full bg-ink-200 lg:h-1',
                !visible && 'opacity-0',
            )}
        >
            <motion.span
                style={{ scaleX }}
                className="block h-full origin-left rounded-full bg-sun-500"
            />
        </span>
    );
}

function PaperRow({
    code,
    name,
    status,
    bar,
}: {
    code: string;
    name: string;
    status: PaperStatus;
    bar: ReactNode;
}) {
    return (
        <li className="flex items-center gap-2.5 lg:gap-3">
            <PaperIcon status={status} />
            <span className="flex min-w-0 flex-1 flex-col">
                <span className="font-mono text-[11px] leading-4 text-ink-500 max-lg:hidden">
                    {code}
                </span>
                <span className="text-[13px] leading-[18px] font-semibold text-ink-950 lg:text-sm lg:leading-5">
                    {name}
                </span>
                {bar}
            </span>
            <span
                className={cn(
                    'shrink-0 self-start pt-0.5 font-mono text-[11px] leading-4 lg:pt-3 lg:font-sans lg:text-xs',
                    status === 'filled' ? 'text-success' : 'text-ink-500',
                    status === 'filling' && 'lg:text-ink-600',
                )}
            >
                {STATUS_TEXT[status]}
            </span>
        </li>
    );
}

/**
 * The CEDIS package (landing-6, MOTION §2.8): the three papers fill
 * themselves as the chapter goes on; the procedure and the decision
 * deadline cite their sources.
 */
function CedisCard({ id, t }: { id: ChapterId; t: MotionValue<number> }) {
    const { progress, showcase } = useStory();
    const [statuses, setStatuses] = useState(() =>
        statusesAt(chapterProgress(progress.get(), id)),
    );

    // The progress itself, not `t`: a derived value updates a frame later.
    useMotionValueEvent(progress, 'change', (p) => {
        const next = statusesAt(chapterProgress(p, id));
        setStatuses((current) =>
            sameStatuses(current, next) ? current : next,
        );
    });

    const data = showcase.status === 'ready' ? showcase.data : null;
    const days = data?.facts.cedis_decision_days.value ?? null;

    return (
        <div
            role="group"
            aria-labelledby="ch6-cedis-title"
            className="rounded-2xl bg-white px-4 py-3.5 lg:rounded-[20px] lg:p-5"
        >
            <div className="flex items-center justify-between gap-3">
                <p
                    id="ch6-cedis-title"
                    className="text-[15px] leading-5 font-semibold text-ink-950 lg:text-[17px] lg:leading-6"
                >
                    Paket za CEDIS
                </p>
                {showcase.status === 'ready' && (
                    <SourceBadge
                        src={CEDIS_SRC}
                        sources={showcase.data.sources}
                    />
                )}
                {showcase.status === 'loading' && (
                    <InlineSkeleton className="h-[22px] w-24 rounded-full bg-ink-100" />
                )}
            </div>
            <ul
                aria-label="Obrasci"
                className="mt-2.5 flex flex-col gap-2.5 lg:mt-3 lg:gap-3"
            >
                {PAPERS.map(({ key, code, name }) => (
                    <PaperRow
                        key={key}
                        code={code}
                        name={name}
                        status={statuses[key]}
                        bar={
                            key === 'dev001' ? null : (
                                <PaperBar
                                    t={t}
                                    paper={key}
                                    visible={statuses[key] === 'filling'}
                                />
                            )
                        }
                    />
                ))}
            </ul>
            {(days !== null || showcase.status === 'loading') && (
                <div className="mt-3 flex min-h-11 items-center gap-2 border-t border-ink-100 pt-3 text-[13px] leading-[18px] text-ink-700 max-lg:hidden">
                    <CalendarClock
                        aria-hidden="true"
                        className="size-4 shrink-0 text-ink-500"
                    />
                    {data !== null && days !== null ? (
                        <>
                            <span>{`CEDIS odlučuje u roku od ${formatNumber(days)} dana`}</span>
                            <SourceBadge
                                src={data.facts.cedis_decision_days.src}
                                sources={data.sources}
                            />
                        </>
                    ) : (
                        <InlineSkeleton className="h-4 w-56 bg-ink-100" />
                    )}
                </div>
            )}
        </div>
    );
}

/** The size limit of the simple procedure, with its source. */
function LimitIntro() {
    const { showcase } = useStory();
    const limit =
        showcase.status === 'ready'
            ? showcase.data.facts.simplified_max_kw
            : null;

    if (showcase.status !== 'ready' || limit === null || limit.value === null) {
        return <>Voltis popuni</>;
    }

    return (
        <>
            {`Za sisteme do ${formatNumber(limit.value)} kW`}{' '}
            <span className="dark">
                <SourceBadge src={limit.src} sources={showcase.data.sources} />
            </span>{' '}
            Voltis popuni
        </>
    );
}

/**
 * Chapter 6, „Zelena agenda" (landing-6-zelena-agenda-1440/390): how much
 * CO₂ the example roof saves a year, and the CEDIS papers that fill
 * themselves. The cards come in at `t = 0.10` of the chapter.
 */
export function GreenAgenda({ id }: { id: ChapterId }) {
    const { progress, mode } = useStory();
    const t = useTransform(progress, (p) => chapterProgress(p, id));
    const [entered, setEntered] = useState(
        () => chapterProgress(progress.get(), id) >= CARDS_AT,
    );

    useMotionValueEvent(progress, 'change', (p) =>
        setEntered(chapterProgress(p, id) >= CARDS_AT),
    );

    const card = (i: number) => ({
        initial: false as const,
        animate: entered ? { opacity: 1, y: 0 } : { opacity: 0, y: 16 },
        transition:
            mode === 'static'
                ? { duration: 0 }
                : {
                      duration: ENTER_S,
                      delay: entered ? i * STAGGER_S : 0,
                      ease: easeOut,
                  },
    });

    return (
        <ChapterCopy className="max-lg:min-h-[299px] lg:top-[16.8vh] lg:w-[660px]">
            <Eyebrow>
                ZELENA AGENDA
                <span className="max-lg:hidden"> · MANJE PAPIRA</span>
            </Eyebrow>
            <ChapterHeading
                id={id}
                className="mt-2.5 text-[28px] leading-8 lg:mt-4 lg:text-[49px] lg:leading-[58px]"
            >
                Manje CO
                <sub className="bottom-[-0.12em] text-[0.62em]">2</sub>, bez
                papirologije
            </ChapterHeading>
            <Lead className="mt-4 max-lg:hidden">
                <LimitIntro /> CEDIS obrasce tehničkim podacima tvog krova.
                Lične podatke dodaješ ti — i oni ne napuštaju tvoj pregledač.
            </Lead>
            <div className="mt-3 flex w-full flex-col gap-4 lg:mt-7 lg:grid lg:grid-cols-[250px_1fr]">
                <motion.div {...card(0)} className="max-lg:order-1">
                    <Co2Card entered={entered} />
                </motion.div>
                <motion.div {...card(1)}>
                    <CedisCard id={id} t={t} />
                </motion.div>
            </div>
            <Lead className="mt-4 lg:hidden">
                Lični podaci ostaju u tvom pregledaču.
            </Lead>
        </ChapterCopy>
    );
}
