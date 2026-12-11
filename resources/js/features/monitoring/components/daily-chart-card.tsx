import { Link } from '@inertiajs/react';
import { motion } from 'motion/react';
import { Pencil } from 'lucide-react';
import {
    CartesianGrid,
    Line,
    LineChart,
    ResponsiveContainer,
    XAxis,
    YAxis,
} from 'recharts';
import { SourceBadge } from '@/components/source-badge';
import { Button } from '@/components/ui/button';
import { formatDayMonth } from '@/lib/format';
import { cn } from '@/lib/utils';
import { production } from '@/routes/roofs';
import type { DailyResponse } from '@/types/contracts';
import { buildDailyView, dailyRange } from '../daily';
import { kwhText, plural } from '../format';
import { EASE_OUT, useReducedMotionPreference } from '../motion';
import type { DailyRangeDays } from '../types';
import { useNarrowScreen } from '../use-narrow-screen';
import { SegmentedControl } from './segmented-control';

type DailyChartCardProps = {
    roofId: number;
    daily: DailyResponse;
    range: DailyRangeDays;
    onRangeChange: (range: DailyRangeDays) => void;
    now: Date;
};

const DAY_FORMS = { one: 'dan', few: 'dana', other: 'dana' };

/** „Za 27.11. …", „Za 27.11. i 29.11. …", „Za 27.11., 29.11. i još 3 dana …". */
function missingText(days: string[]): string {
    const labels = days.map((day) => formatDayMonth(day));
    let list: string;

    if (labels.length === 1) {
        list = labels[0];
    } else if (labels.length === 2) {
        list = `${labels[0]} i ${labels[1]}`;
    } else {
        const rest = labels.length - 2;
        list = `${labels[0]}, ${labels[1]} i još ${rest} ${plural(rest, DAY_FORMS)}`;
    }

    return `Za ${list} nema unosa stvarne proizvodnje.`;
}

function LegendItem({
    swatch,
    label,
    muted = false,
    src,
    sources,
}: {
    swatch: string;
    label: string;
    muted?: boolean;
    src: string;
    sources: DailyResponse['sources'];
}) {
    return (
        <li className={cn('flex items-center gap-2', muted && 'text-ink-400')}>
            <span aria-hidden className={cn('h-0 w-5', swatch)} />
            <span>{label}</span>
            <SourceBadge src={src} sources={sources} />
        </li>
    );
}

/**
 * Expected, measured and actual production by day (moj-krov-1440.png and
 * its variant): lines that break where a day has no value, the day in
 * progress as a hollow dot and an invitation to enter the actual output.
 */
export function DailyChartCard({
    roofId,
    daily,
    range,
    onRangeChange,
    now,
}: DailyChartCardProps) {
    const reduceMotion = useReducedMotionPreference();
    const view = buildDailyView(daily, dailyRange(range, now), now);
    const lastMissing = view.missingActualDays.at(-1);
    const animate = !reduceMotion;
    const narrow = useNarrowScreen();

    return (
        <section className="min-w-0 rounded-lg border bg-card p-6 shadow-sm">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 className="text-base font-semibold text-ink-950">
                        Očekivano, izmjereno, stvarno
                    </h2>
                    <p className="mt-0.5 text-xs text-ink-500">kWh dnevno</p>
                </div>
                <SegmentedControl
                    label="Opseg dana"
                    value={range}
                    onChange={onRangeChange}
                    options={[
                        { value: 14, label: '14 dana' },
                        { value: 30, label: '30 dana' },
                    ]}
                />
            </header>

            <ul className="mt-4 flex flex-wrap gap-x-5 gap-y-2 text-xs text-ink-700">
                <LegendItem
                    swatch="border-t-2 border-dashed border-series-expected"
                    label="očekivano (prognoza)"
                    src={daily.layers.expected.src}
                    sources={daily.sources}
                />
                <LegendItem
                    swatch="border-t-2 border-series-measured"
                    label="izmjereno (satelit)"
                    src={daily.layers.measured.src}
                    sources={daily.sources}
                />
                <LegendItem
                    swatch={cn(
                        'border-t-2 border-series-actual',
                        !view.hasActual && 'opacity-50',
                    )}
                    label={
                        view.hasActual
                            ? 'stvarno (tvoj unos)'
                            : 'stvarno (još nema unosa)'
                    }
                    muted={!view.hasActual}
                    src={daily.layers.actual.src}
                    sources={daily.sources}
                />
            </ul>

            {view.hasAnyData ? (
                <div
                    aria-hidden
                    className="mt-4 h-55 sm:h-70 [&_.recharts-cartesian-axis-tick_text]:fill-ink-400 [&_.recharts-cartesian-grid_line]:stroke-ink-100"
                >
                    <ResponsiveContainer width="100%" height="100%">
                        <LineChart
                            data={view.points}
                            accessibilityLayer={false}
                            margin={{ top: 8, right: 8, bottom: 0, left: 0 }}
                        >
                            <CartesianGrid vertical={false} />
                            <XAxis
                                dataKey="label"
                                axisLine={false}
                                tickLine={false}
                                interval={
                                    Math.ceil(
                                        view.points.length / (narrow ? 5 : 7),
                                    ) - 1
                                }
                                tick={{ className: 'font-mono text-[11px]' }}
                            />
                            <YAxis
                                width={28}
                                allowDecimals={false}
                                axisLine={false}
                                tickLine={false}
                                tick={{ className: 'font-mono text-[11px]' }}
                            />
                            <Line
                                dataKey="expected"
                                stroke="var(--color-series-expected)"
                                strokeWidth={2}
                                strokeDasharray="6 4"
                                dot={false}
                                activeDot={false}
                                connectNulls={false}
                                isAnimationActive={animate}
                                animationDuration={700}
                                animationBegin={0}
                                animationEasing="ease-out"
                            />
                            <Line
                                dataKey="measured"
                                stroke="var(--color-series-measured)"
                                strokeWidth={2}
                                dot={false}
                                activeDot={false}
                                connectNulls={false}
                                isAnimationActive={animate}
                                animationDuration={700}
                                animationBegin={120}
                                animationEasing="ease-out"
                            />
                            <Line
                                dataKey="measuredLink"
                                stroke="var(--color-series-measured)"
                                strokeWidth={1.5}
                                strokeDasharray="2 4"
                                dot={false}
                                activeDot={false}
                                connectNulls={false}
                                isAnimationActive={animate}
                                animationDuration={700}
                                animationBegin={120}
                                animationEasing="ease-out"
                            />
                            <Line
                                dataKey="measuredPartial"
                                stroke="none"
                                dot={{
                                    r: 5,
                                    stroke: 'var(--color-series-measured)',
                                    strokeWidth: 2,
                                    fill: 'var(--color-card)',
                                }}
                                activeDot={false}
                                connectNulls={false}
                                isAnimationActive={false}
                            />
                            <Line
                                dataKey="actual"
                                stroke="var(--color-series-actual)"
                                strokeWidth={2}
                                dot={{
                                    r: 3,
                                    fill: 'var(--color-series-actual)',
                                    stroke: 'none',
                                }}
                                activeDot={false}
                                connectNulls={false}
                                isAnimationActive={animate}
                                animationDuration={700}
                                animationBegin={240}
                                animationEasing="ease-out"
                            />
                        </LineChart>
                    </ResponsiveContainer>
                </div>
            ) : (
                <p className="mt-4 flex h-55 items-center justify-center rounded-md bg-ink-50 px-6 text-center text-sm text-ink-500 sm:h-70">
                    Još nema dnevnih podataka. Prvi stižu u roku od sat vremena.
                </p>
            )}

            <table className="sr-only">
                <caption>Očekivano, izmjereno i stvarno, kWh dnevno</caption>
                <thead>
                    <tr>
                        <th scope="col">Datum</th>
                        <th scope="col">Očekivano</th>
                        <th scope="col">Izmjereno</th>
                        <th scope="col">Stvarno</th>
                    </tr>
                </thead>
                <tbody>
                    {view.points.map((point) => (
                        <tr key={point.day}>
                            <th scope="row">{point.label}</th>
                            <td>{kwhText(point.expected)}</td>
                            <td>
                                {kwhText(
                                    point.measured ?? point.measuredPartial,
                                )}
                            </td>
                            <td>{kwhText(point.actual)}</td>
                        </tr>
                    ))}
                </tbody>
            </table>

            {view.todayNote !== null && (
                <p className="mt-4 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                    <span>{view.todayNote}</span>
                    <SourceBadge
                        src={daily.layers.measured.src}
                        sources={daily.sources}
                    />
                </p>
            )}

            {view.hasActual && lastMissing !== undefined && (
                <p className="mt-3 flex flex-wrap items-center gap-2 text-sm text-ink-700">
                    <span>{missingText(view.missingActualDays)}</span>
                    <Link
                        href={production.url(roofId, {
                            query: { dan: lastMissing },
                        })}
                        className="font-medium text-sun-700 underline-offset-4 hover:underline"
                    >
                        Unesi
                    </Link>
                </p>
            )}

            {!view.hasActual && (
                <motion.div
                    initial={animate ? { opacity: 0, y: 8 } : false}
                    animate={{ opacity: 1, y: 0 }}
                    transition={{ duration: 0.25, delay: 0.94, ease: EASE_OUT }}
                    className="mt-4 flex flex-col gap-4 rounded-lg bg-sun-100 p-4 sm:flex-row sm:items-center"
                >
                    <Pencil
                        aria-hidden
                        className="hidden size-4 shrink-0 text-sun-700 sm:block"
                    />
                    <div className="flex-1">
                        <p className="text-sm font-semibold text-ink-950">
                            Još nema unosa stvarne proizvodnje
                        </p>
                        <p className="mt-0.5 text-sm text-ink-700">
                            Linija „stvarno" se pojavljuje kad uneseš prvi dan.
                            Dovoljno je očitati dnevnu proizvodnju sa invertera.
                        </p>
                    </div>
                    <Button asChild className="shrink-0">
                        <Link href={production.url(roofId)}>
                            Unesi proizvodnju
                        </Link>
                    </Button>
                </motion.div>
            )}
        </section>
    );
}
