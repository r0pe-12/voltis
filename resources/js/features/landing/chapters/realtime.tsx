import type { MotionValue } from 'motion/react';
import { useTransform } from 'motion/react';
import { SourceBadge } from '@/components/source-badge';
import { formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ShowcaseResponse } from '@/types/contracts';
import type { ChapterId } from '../lib/chapters';
import { chapterProgress } from '../lib/chapters';
import type { ChartLine } from '../lib/showcase-view';
import { refreshView } from '../lib/showcase-view';
import { useStory } from '../story/story-context';
import {
    ChapterCopy,
    ChapterHeading,
    Eyebrow,
    InlineSkeleton,
    Lead,
    ShowcaseError,
} from './chapter-frame';
import { SERIES_COLOR, ShowcaseChart } from './showcase-chart';

const LEGEND: { line: ChartLine; label: string }[] = [
    { line: 'expected', label: 'očekivano' },
    { line: 'measured', label: 'izmjereno' },
    { line: 'actual', label: 'stvarno (dodaješ ti)' },
];

/** Where each line comes from, under the chart. */
const LAYERS: { label: string; detail: string; src: string }[] = [
    {
        label: 'Očekivano',
        detail: 'prognoza, unaprijed',
        src: 'open-meteo-forecast',
    },
    {
        label: 'Izmjereno',
        detail: 'satelit, malo kasnije',
        src: 'open-meteo-satellite',
    },
    { label: 'Stvarno', detail: 'tvoj unos ili CSV', src: 'user' },
];

function Swatch({ line }: { line: ChartLine }) {
    return (
        <svg aria-hidden="true" width={16} height={4} className="shrink-0">
            <line
                x1={0}
                x2={16}
                y1={2}
                y2={2}
                stroke={SERIES_COLOR[line]}
                strokeWidth={2.5}
                strokeDasharray={line === 'expected' ? '4 2' : undefined}
            />
        </svg>
    );
}

/** „osvježeno u 10:45", in warning colours once the data is stale. */
function RefreshChip({
    refreshed,
}: {
    refreshed: ShowcaseResponse['refreshed'];
}) {
    const { text, stale } = refreshView(refreshed, new Date());

    return (
        <p
            data-stale={stale}
            className={cn(
                'inline-flex h-6 shrink-0 items-center gap-2 rounded-full px-2.5 font-mono text-[10px] whitespace-nowrap lg:h-7 lg:px-3 lg:text-[11px]',
                stale
                    ? 'bg-warning-soft text-warning'
                    : 'bg-white/8 text-ink-200',
            )}
        >
            <span
                aria-hidden="true"
                className={cn(
                    'size-2 rounded-full',
                    stale ? 'bg-sun-600' : 'bg-[#3DDC97]',
                )}
            />
            {text}
        </p>
    );
}

/** The card with the data: the roof, the chart and the source of each line. */
function ShowcaseFigures({
    data,
    t,
}: {
    data: ShowcaseResponse;
    t: MotionValue<number>;
}) {
    const kw = data.roof.system_kw;
    const title = `${data.roof.label ?? 'Primjer krova'} · sistem od ${formatNumber(
        kw.value,
        Number.isInteger(kw.value) ? 0 : 1,
    )} kW`;

    return (
        <>
            <div className="grid grid-cols-[auto_1fr] items-center gap-x-2 gap-y-1.5 lg:grid-cols-[1fr_auto] lg:gap-x-4">
                <p className="col-span-2 text-[13px] leading-[18px] font-semibold text-white lg:col-span-1 lg:text-[15px] lg:leading-5">
                    {title}
                </p>
                <p className="col-span-2 font-mono text-[10px] leading-4 tracking-tight text-ink-400 lg:col-span-1 lg:row-start-2 lg:text-[11px] lg:tracking-normal">
                    koliko struje dnevno, kWh · posljednjih 7 dana i sjutra
                </p>
                <span className="justify-self-start lg:row-start-3">
                    <SourceBadge src={kw.src} sources={data.sources} />
                </span>
                <span className="justify-self-start lg:col-start-2 lg:row-start-1 lg:justify-self-end">
                    <RefreshChip refreshed={data.refreshed} />
                </span>
            </div>
            <ul
                aria-label="Linije grafikona"
                className="mt-3 flex flex-wrap gap-x-3 gap-y-1 text-[11px] leading-5 text-ink-200 lg:gap-x-4 lg:text-[13px]"
            >
                {LEGEND.map(({ line, label }) => (
                    <li
                        key={line}
                        className="flex items-center gap-1.5 lg:gap-2"
                    >
                        <Swatch line={line} />
                        {label}
                    </li>
                ))}
            </ul>
            <div className="mt-3">
                <ShowcaseChart days={data.days} t={t} />
            </div>
            <ul
                aria-label="Izvori linija"
                className="mt-2 grid grid-cols-3 gap-2 lg:mt-4 lg:gap-3"
            >
                {LAYERS.map(({ label, detail, src }) => (
                    <li key={src} className="flex flex-col items-start gap-1">
                        <span className="text-xs leading-4 font-semibold text-white lg:text-[13px] lg:leading-[18px]">
                            {label}
                        </span>
                        <span className="text-xs leading-4 text-ink-400 max-lg:hidden">
                            {detail}
                        </span>
                        <SourceBadge src={src} sources={data.sources} />
                    </li>
                ))}
            </ul>
        </>
    );
}

/** Placeholders for the title and the chart while the showcase loads. */
function ShowcaseLoading() {
    return (
        <div className="flex flex-col gap-3">
            <InlineSkeleton className="h-5 w-3/4" />
            <InlineSkeleton className="h-3 w-1/2" />
            <InlineSkeleton className="mt-2 h-[150px] w-full lg:h-[212px]" />
        </div>
    );
}

function ShowcaseCard({ t }: { t: MotionValue<number> }) {
    const { showcase } = useStory();

    return (
        <div className="dark mt-4 w-full rounded-2xl border border-white/12 bg-ink-900/85 px-3.5 py-4 backdrop-blur-sm lg:mt-5 lg:p-5">
            {showcase.status === 'ready' && (
                <ShowcaseFigures data={showcase.data} t={t} />
            )}
            {showcase.status === 'loading' && <ShowcaseLoading />}
            {showcase.status === 'error' && (
                <ShowcaseError retry={showcase.retry} />
            )}
        </div>
    );
}

/**
 * Chapter 5, „Realno vrijeme" (landing-5-realno-vrijeme-1440/390): the
 * example roof day by day — the forecast, the satellite measurement and the
 * owner's own numbers — and how fresh they are. From `lg` up the text is
 * over the chart, on a phone a shorter one is under it.
 */
export function Realtime({ id }: { id: ChapterId }) {
    const { progress } = useStory();
    const t = useTransform(progress, (p) => chapterProgress(p, id));

    return (
        <ChapterCopy className="lg:top-[13.4vh] lg:w-[640px]">
            <Eyebrow>REALNO VRIJEME · SVAKOG SATA</Eyebrow>
            <ChapterHeading
                id={id}
                className="mt-2.5 text-[28px] leading-8 lg:mt-4 lg:text-[49px] lg:leading-[58px]"
            >
                Očekivano, izmjereno, stvarno
            </ChapterHeading>
            <Lead className="mt-4 max-lg:hidden">
                Svakog sata upisujemo prognozu i satelitsko mjerenje za tvoj
                krov. Ti dodaš stvarnu proizvodnju i odmah vidiš radi li sistem
                kako treba.
            </Lead>
            <ShowcaseCard t={t} />
            <Lead className="mt-4 lg:hidden">
                Prognoza i satelit svakog sata; ti dodaš stvarnu proizvodnju.
            </Lead>
        </ChapterCopy>
    );
}
