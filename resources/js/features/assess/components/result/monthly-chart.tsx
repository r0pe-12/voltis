import { motion } from 'motion/react';
import { useEffect, useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    ResponsiveContainer,
    Tooltip,
    XAxis,
    YAxis,
} from 'recharts';
import type {
    BarShapeProps,
    TooltipContentProps,
    XAxisTickContentProps,
} from 'recharts';
import { formatNumber } from '@/lib/format';
import type { AssessResponse } from '@/types/contracts';
import { copy } from '../../copy';
import { EASE_OUT, useReducedMotionPreference } from '../../lib/motion';
import { monthlyBars, packAction } from '../../lib/result-view';
import type { MonthlyBar } from '../../lib/result-view';
import { SourceMark } from '../source-mark';

/** Bars grow from the bottom in 500 ms, 25 ms apart (MOTION.md §3.3). */
const GROW_SECONDS = 0.5;

const STAGGER_SECONDS = 0.025;

const MONTHS = 12;

/** The radius of a bar's top corners. */
const BAR_RADIUS = 4;

const kwhText = (kwh: number): string =>
    `${formatNumber(kwh, 0)} ${copy.units.kwh}`;

/** The outline of a bar with rounded top corners. */
function barPath(x: number, y: number, width: number, height: number): string {
    const radius = Math.max(0, Math.min(BAR_RADIUS, width / 2, height));
    const bottom = y + height;
    const right = x + width;

    return [
        `M${x} ${bottom}`,
        `L${x} ${y + radius}`,
        `Q${x} ${y} ${x + radius} ${y}`,
        `L${right - radius} ${y}`,
        `Q${right} ${y} ${right} ${y + radius}`,
        `L${right} ${bottom}`,
        'Z',
    ].join(' ');
}

function GrowingBar({
    x,
    y,
    width,
    height,
    index,
    grow,
}: BarShapeProps & { grow: boolean }) {
    if (width <= 0 || height <= 0) {
        return null;
    }

    return (
        <motion.path
            d={barPath(x, y, width, height)}
            className="fill-ink-900"
            style={{ transformBox: 'fill-box', originY: 1 }}
            initial={grow ? { scaleY: 0 } : false}
            animate={{ scaleY: 1 }}
            transition={{
                duration: GROW_SECONDS,
                ease: EASE_OUT,
                delay: index * STAGGER_SECONDS,
            }}
        />
    );
}

/** The month under a bar: its name, on the phone only its first letter. */
function MonthTick({ x, y, index }: XAxisTickContentProps) {
    const month = copy.months[index];

    if (month === undefined) {
        return null;
    }

    return (
        <text
            x={x}
            y={y}
            dy={12}
            textAnchor="middle"
            className="fill-ink-400 font-mono text-[11px]"
        >
            <tspan className="max-sm:hidden">{month.label}</tspan>
            <tspan className="sm:hidden">{month.short}</tspan>
        </text>
    );
}

function MonthTooltip({ active, payload }: TooltipContentProps) {
    const bar = payload?.at(0)?.payload as MonthlyBar | undefined;

    if (active !== true || bar === undefined) {
        return null;
    }

    return (
        <div className="rounded-md bg-ink-950 px-2.5 py-1.5 font-mono text-xs text-white shadow-md">
            {bar.month} · {kwhText(bar.kwh)}
        </div>
    );
}

/**
 * The 12 monthly values of PVGIS as bars, with their source and a visually
 * hidden table for screen readers; the note about the CEDIS form only when
 * the documents are offered.
 */
export function MonthlyChart({ result }: { result: AssessResponse }) {
    const reduceMotion = useReducedMotionPreference();
    const [grown, setGrown] = useState(false);

    /*
     * Recharts keys a bar by its position, so a resize mounts new bars:
     * once the bars have grown, a new bar is drawn at its full height.
     */
    useEffect(() => {
        const timer = window.setTimeout(
            () => setGrown(true),
            (GROW_SECONDS + STAGGER_SECONDS * MONTHS) * 1000,
        );

        return () => window.clearTimeout(timer);
    }, []);
    const { chart } = copy.result;
    const kwhMonth = result.production.kwh_month;
    const bars = monthlyBars(kwhMonth.value);

    return (
        <section
            aria-labelledby="monthly-chart-title"
            className="flex min-w-0 flex-col rounded-lg border border-border bg-card p-4 sm:p-6"
        >
            <header className="flex items-start justify-between gap-4">
                <div className="flex flex-col gap-0.5">
                    <h2
                        id="monthly-chart-title"
                        className="text-base font-semibold text-ink-950 sm:text-lg"
                    >
                        {chart.title}
                    </h2>
                    <p className="text-xs text-ink-600 sm:text-sm">
                        {chart.subtitle}
                    </p>
                </div>
                <SourceMark src={kwhMonth.src} sources={result.sources} />
            </header>
            <div
                aria-hidden
                className="mt-4 h-50 sm:mt-6 sm:h-70 [&_.recharts-cartesian-grid_line]:stroke-ink-100 [&_.recharts-yAxis_.recharts-cartesian-axis-tick_text]:fill-ink-400"
            >
                <ResponsiveContainer width="100%" height="100%">
                    <BarChart
                        data={bars}
                        accessibilityLayer={false}
                        margin={{ top: 4, right: 0, bottom: 0, left: 0 }}
                        barCategoryGap="22%"
                    >
                        <CartesianGrid vertical={false} />
                        <XAxis
                            dataKey="month"
                            axisLine={false}
                            tickLine={false}
                            interval={0}
                            tick={MonthTick}
                        />
                        <YAxis
                            width={36}
                            axisLine={false}
                            tickLine={false}
                            tickFormatter={(value: number) =>
                                formatNumber(value, 0)
                            }
                            tick={{ className: 'font-mono text-[11px]' }}
                        />
                        <Tooltip
                            cursor={false}
                            isAnimationActive={false}
                            content={MonthTooltip}
                        />
                        <Bar
                            dataKey="kwh"
                            isAnimationActive={false}
                            shape={(props: BarShapeProps) => (
                                <GrowingBar
                                    {...props}
                                    grow={!reduceMotion && !grown}
                                />
                            )}
                        />
                    </BarChart>
                </ResponsiveContainer>
            </div>
            <div className="sr-only">
                <table>
                    <caption>{`${chart.title}, ${chart.subtitle}`}</caption>
                    <thead>
                        <tr>
                            <td />
                            <th scope="col">{copy.units.kwh}</th>
                        </tr>
                    </thead>
                    <tbody>
                        {bars.map((bar) => (
                            <tr key={bar.month}>
                                <th scope="row">{bar.month}</th>
                                <td>{formatNumber(bar.kwh, 0)}</td>
                            </tr>
                        ))}
                    </tbody>
                </table>
            </div>
            {packAction(result) === 'offer' && (
                <p className="mt-4 text-xs text-ink-600 sm:text-sm">
                    {chart.packNote}
                </p>
            )}
        </section>
    );
}
