import { ArrowRight, House, Sun, UtilityPole } from 'lucide-react';
import type { LucideIcon } from 'lucide-react';
import { motion, useMotionValueEvent, useTransform } from 'motion/react';
import type { ReactNode } from 'react';
import { useEffect, useRef, useState } from 'react';
import { SourceBadge } from '@/components/source-badge';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ShowcaseResponse, Sourced } from '@/types/contracts';
import type { ChapterId } from '../lib/chapters';
import { activeChapter } from '../lib/chapters';
import { usePanelTip } from '../lib/panel-flight';
import { useStory } from '../story/story-context';
import {
    ChapterCopy,
    ChapterHeading,
    Eyebrow,
    InlineSkeleton,
    Lead,
    ShowcaseError,
} from './chapter-frame';

/** The source of the yearly settlement (Zakon o OIE). */
const LAW_SRC = 'law:oie';

/** The card keeps this far from the edges of the frame and from its panel. */
const EDGE_PX = 16;

const GAP_PX = 28;

/** Under the header bar of the page the card goes below its panel. */
const TOP_PX = 72;

const NODES: {
    Icon: LucideIcon;
    label: string;
    detail: string;
    lit?: boolean;
}[] = [
    { Icon: Sun, label: 'Krov', detail: 'proizvodnja', lit: true },
    { Icon: House, label: 'Kuća', detail: 'potrošnja' },
    { Icon: UtilityPole, label: 'Mreža', detail: 'višak' },
];

/** Roof → house → grid, the way the electricity goes. */
function FlowNodes() {
    return (
        <ul
            aria-label="Tok struje"
            className="mt-4 flex items-center gap-2.5 lg:mt-[33px]"
        >
            {NODES.map(({ Icon, label, detail, lit }, i) => (
                <li key={label} className="flex items-center gap-2.5">
                    {i > 0 && (
                        <ArrowRight
                            aria-hidden="true"
                            className="size-4 text-sun-500"
                        />
                    )}
                    <span
                        className={cn(
                            'flex h-9 items-center gap-2 rounded-lg px-3 lg:h-[52px] lg:gap-2.5 lg:px-3.5',
                            lit
                                ? 'bg-sun-500 text-ink-950'
                                : 'border border-white/20 bg-ink-900/70 text-white',
                        )}
                    >
                        <Icon aria-hidden="true" className="size-[18px]" />
                        <span className="flex flex-col items-start">
                            <span className="text-sm leading-[18px] font-semibold">
                                {label}
                            </span>
                            <span className="sr-only"> · </span>
                            <span
                                className={cn(
                                    'font-mono text-[11px] leading-4 max-lg:hidden',
                                    lit ? 'text-ink-950/80' : 'text-ink-400',
                                )}
                            >
                                {detail}
                            </span>
                        </span>
                    </span>
                </li>
            ))}
        </ul>
    );
}

/** The law behind the yearly settlement, or its skeleton or the failure. */
function LawSource() {
    const { showcase } = useStory();

    return (
        <div className="dark mt-4 flex items-center gap-2 font-mono text-[11px] leading-4 text-ink-200">
            {showcase.status === 'ready' && (
                <>
                    <SourceBadge
                        src={LAW_SRC}
                        sources={showcase.data.sources}
                    />
                    <span>Zakon o OIE</span>
                </>
            )}
            {showcase.status === 'loading' && (
                <InlineSkeleton className="h-[22px] w-28 rounded-full" />
            )}
            {showcase.status === 'error' && (
                <ShowcaseError retry={showcase.retry} />
            )}
        </div>
    );
}

function FactRow({
    label,
    value,
    src,
    sources,
}: {
    label: string;
    value: string | null;
    src: string;
    sources: ShowcaseResponse['sources'];
}) {
    return (
        <li className="flex min-h-9 items-center justify-between gap-4 text-[13px] leading-[18px] text-ink-700">
            <span>{label}</span>
            <span className="flex shrink-0 items-center gap-2">
                {value !== null && (
                    <span className="font-mono font-semibold text-ink-950 tabular-nums">
                        {value}
                    </span>
                )}
                <SourceBadge src={src} sources={sources} />
            </span>
        </li>
    );
}

const withUnit = (fact: Sourced<number | null>): string | null =>
    fact.value === null
        ? null
        : `${formatNumber(fact.value)}${fact.unit === undefined ? '' : ` ${fact.unit}`}`;

const asPercent = (fact: Sourced<number | null>): string | null =>
    fact.value === null ? null : `${formatNumber(fact.value * 100)} %`;

/**
 * What stands behind a panel (landing-4-paneli, the card over the scene):
 * how much a square metre of panels gives and how much is lost on the way,
 * each with its source. A value still without a source shows no number.
 */
export function PanelTooltip({
    facts,
    sources,
}: {
    facts: ShowcaseResponse['facts'];
    sources: ShowcaseResponse['sources'];
}) {
    return (
        <div className="w-[340px] max-w-[calc(100vw-2rem)] rounded-xl bg-white px-4 py-3 shadow-lg">
            <ul className="flex flex-col">
                <FactRow
                    label="Koliko panela staje na krov"
                    value={withUnit(facts.panel_wp_per_m2)}
                    src={facts.panel_wp_per_m2.src}
                    sources={sources}
                />
                <FactRow
                    label="Gubici u kablovima i pretvaraču"
                    value={asPercent(facts.system_loss)}
                    src={facts.system_loss.src}
                    sources={sources}
                />
            </ul>
            <p className="mt-1.5 text-xs leading-4 text-ink-500">
                Svaki broj ima izvor i datum.
            </p>
        </div>
    );
}

/** The card while the showcase loads: the rows without their numbers. */
function PanelTooltipLoading() {
    return (
        <div className="flex w-[340px] max-w-[calc(100vw-2rem)] flex-col gap-3 rounded-xl bg-white px-4 py-4 shadow-lg">
            <InlineSkeleton className="h-4 w-full bg-ink-100" />
            <InlineSkeleton className="h-4 w-full bg-ink-100" />
        </div>
    );
}

const clamp = (value: number, min: number, max: number): number =>
    Math.min(Math.max(value, min), Math.max(min, max));

/**
 * The card of the panel under the pointer (a tap on a phone), over the
 * panel's centre as the scene projects it, kept inside the frame. It opens
 * with a short rise (150 ms); the pointer may move onto it to reach the
 * sources. A tap outside closes it, and so does leaving the chapter.
 */
function PanelTipLayer({ id }: { id: ChapterId }) {
    const { progress, showcase } = useStory();
    const panel = usePanelTip((state) => state.panel);
    const anchorX = usePanelTip((state) => state.x);
    const anchorY = usePanelTip((state) => state.y);
    const card = useRef<HTMLDivElement>(null);
    const [box, setBox] = useState({ width: 340, height: 120, frame: 1440 });
    const x = useTransform(() =>
        clamp(
            anchorX.get() - box.width / 2,
            EDGE_PX,
            box.frame - box.width - EDGE_PX,
        ),
    );
    const y = useTransform(() => {
        const above = anchorY.get() - GAP_PX - box.height;

        return above < TOP_PX ? anchorY.get() + GAP_PX : above;
    });
    const open = panel !== null && showcase.status !== 'error';

    useMotionValueEvent(progress, 'change', (p) => {
        if (activeChapter(p) !== id && usePanelTip.getState().panel !== null) {
            usePanelTip.getState().hide();
        }
    });

    useEffect(() => {
        const element = card.current;

        if (!open || element === null) {
            return;
        }

        setBox({
            width: element.offsetWidth,
            height: element.offsetHeight,
            frame: element.offsetParent?.clientWidth ?? window.innerWidth,
        });

        // A tap anywhere else closes the card (a phone has no pointer to leave).
        const away = (event: PointerEvent) => {
            if (
                event.pointerType !== 'mouse' &&
                !element.contains(event.target as Node)
            ) {
                usePanelTip.getState().hide();
            }
        };

        document.addEventListener('pointerdown', away);

        return () => document.removeEventListener('pointerdown', away);
    }, [open]);

    if (!open) {
        return null;
    }

    let content: ReactNode;

    if (showcase.status === 'ready') {
        content = (
            <PanelTooltip
                facts={showcase.data.facts}
                sources={showcase.data.sources}
            />
        );
    } else {
        content = <PanelTooltipLoading />;
    }

    return (
        <motion.div
            ref={card}
            data-panel-tip
            role="group"
            aria-label="Panel"
            style={{ x, y }}
            onPointerEnter={() => usePanelTip.getState().keep()}
            onPointerLeave={(event) => {
                if (event.pointerType === 'mouse') {
                    usePanelTip.getState().hideSoon();
                }
            }}
            className="absolute top-0 left-0 z-10 group-data-[active=true]/chapter:pointer-events-auto"
        >
            <motion.div
                initial={{ opacity: 0, y: 4 }}
                animate={{ opacity: 1, y: 0 }}
                transition={{ duration: 0.15, ease: 'easeOut' }}
            >
                {content}
            </motion.div>
        </motion.div>
    );
}

/**
 * Chapter 4, „Paneli i tok energije" (landing-4-paneli-1440/390): the panels
 * fly onto the roof and the energy goes roof → house → grid. The yearly
 * settlement cites its law; a panel in the scene opens its facts.
 */
export function Panels({ id }: { id: ChapterId }) {
    const { mode } = useStory();

    return (
        <>
            <ChapterCopy className="max-lg:min-h-[249px] lg:top-[23.4vh] lg:w-[560px]">
                <Eyebrow>VIŠAK IDE U MREŽU</Eyebrow>
                <ChapterHeading id={id} className="mt-2.5 lg:mt-6">
                    Što ne potrošiš, mreža ti vrati
                </ChapterHeading>
                <Lead className="mt-3.5 lg:mt-[25px]">
                    <span className="max-lg:hidden">
                        Paneli prvo napajaju kuću.{' '}
                    </span>
                    Višak ide u mrežu i računa ti se
                    <span className="max-lg:hidden">
                        , pa ga iskoristiš kad sunca nema
                    </span>
                    . <span>Obračun je jednom godišnje, 1. aprila.</span>
                </Lead>
                <FlowNodes />
                <LawSource />
            </ChapterCopy>
            {mode === 'scene' && <PanelTipLayer id={id} />}
        </>
    );
}
