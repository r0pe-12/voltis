import { motion } from 'motion/react';
import { Sun } from 'lucide-react';
import { useState } from 'react';
import {
    Bar,
    BarChart,
    CartesianGrid,
    Cell,
    ReferenceArea,
    ReferenceLine,
    ResponsiveContainer,
    XAxis,
    YAxis,
} from 'recharts';
import type { XAxisTickContentProps } from 'recharts';
import { SourceBadge } from '@/components/source-badge';
import { formatDate, formatDayMonth } from '@/lib/format';
import type { ForecastResponse } from '@/types/contracts';
import { instantTime, kwhText } from '../format';
import { isStale } from '../freshness';
import type { HourlyBar } from '../hourly';
import { buildHourlyView } from '../hourly';
import { useReducedMotionPreference } from '../motion';
import { SegmentedControl } from './segmented-control';

type HourlyForecastCardProps = {
    forecast: ForecastResponse;
    now: Date;
};

const BAR_FILL: Record<HourlyBar['kind'], string> = {
    past: 'var(--color-ink-200)',
    future: 'var(--color-ink-300)',
    best: 'var(--color-sun-500)',
};

function HourTick({
    x,
    y,
    payload,
    bars,
}: XAxisTickContentProps & { bars: HourlyBar[] }) {
    const bar = bars[Number(payload.value)];

    if (bar === undefined) {
        return null;
    }

    const best = bar.kind === 'best';

    return (
        <text
            x={x}
            y={y}
            dy={12}
            textAnchor="middle"
            className="font-mono text-[11px]"
            fontWeight={best ? 600 : 400}
            style={best ? { fill: 'var(--color-sun-700)' } : undefined}
        >
            {bar.label}
        </text>
    );
}

type BandProps = { x?: number; y?: number; width?: number; height?: number };

/**
 * The hourly forecast for today or tomorrow (moj-krov-1440.png): bars by
 * hour, the band of the best hours, the „now" line and the day totals.
 */
export function HourlyForecastCard({ forecast, now }: HourlyForecastCardProps) {
    const reduceMotion = useReducedMotionPreference();
    const [today, tomorrow] = forecast.days;
    const [chosen, setChosen] = useState<0 | 1>(0);
    const day = forecast.days[chosen] ?? today;
    const view = buildHourlyView(day, now);
    const stale = isStale(forecast.refreshed_at.forecast, now);
    const corrected = forecast.calibration_k.value !== null;
    const hasHours = (index: 0 | 1) =>
        forecast.days[index]?.hours.some((hour) => hour.kwh !== null) ?? false;
    const allZero = view.hasData && view.bars.length === 0;
    const totalText = kwhText(day.total_kwh.value);
    const caption =
        view.best === null
            ? `Prognoza za ${formatDayMonth(day.day)}: ukupno ${totalText}.`
            : `Prognoza za ${formatDayMonth(day.day)}: ukupno ${totalText}, najbolji sati ${view.best.label}.`;
    const refreshedAt = forecast.refreshed_at.forecast;

    return (
        <section className="rounded-lg border bg-card p-6 shadow-sm">
            <header className="flex flex-wrap items-start justify-between gap-4">
                <div>
                    <h2 className="text-base font-semibold text-ink-950">
                        Prognoza proizvodnje po satima
                    </h2>
                    <p className="mt-0.5 flex flex-wrap items-center gap-1.5 text-xs text-ink-500">
                        <span>
                            {stale && refreshedAt !== null
                                ? `podatak od ${formatDate(refreshedAt)} u ${instantTime(refreshedAt)}`
                                : corrected
                                  ? 'kWh po satu · korigovano faktorom k'
                                  : 'kWh po satu · još nije prilagođeno tvom krovu'}
                        </span>
                        <SourceBadge
                            src={day.total_kwh.src}
                            sources={forecast.sources}
                        />
                        {corrected && (
                            <SourceBadge
                                src={forecast.calibration_k.src}
                                sources={forecast.sources}
                            />
                        )}
                    </p>
                </div>
                <div className="flex items-center gap-3">
                    {stale && (
                        <span className="rounded-sm bg-warning-soft px-2 py-1 font-mono text-[11px] font-semibold tracking-wider text-warning uppercase">
                            Zastarjelo
                        </span>
                    )}
                    <SegmentedControl
                        label="Dan prognoze"
                        value={chosen}
                        onChange={setChosen}
                        options={[
                            {
                                value: 0,
                                label: 'Danas',
                                disabled: chosen !== 0 && !hasHours(0),
                            },
                            {
                                value: 1,
                                label: 'Sjutra',
                                disabled:
                                    tomorrow === undefined ||
                                    (chosen !== 1 && !hasHours(1)),
                            },
                        ]}
                    />
                </div>
            </header>

            <div className="mt-6 grid gap-6 lg:grid-cols-[1fr_300px]">
                <figure className="min-w-0">
                    <figcaption className="sr-only">{caption}</figcaption>
                    {view.bars.length === 0 ? (
                        <p className="flex h-50 items-center justify-center rounded-md bg-ink-50 px-6 text-center text-sm text-ink-500 sm:h-60">
                            {allZero
                                ? 'Za ovaj dan se ne očekuje proizvodnja.'
                                : 'Prognoza stiže u roku od sat vremena od čuvanja krova.'}
                        </p>
                    ) : (
                        <motion.div
                            key={view.day}
                            aria-hidden
                            initial={reduceMotion ? false : { opacity: 0 }}
                            animate={{ opacity: 1 }}
                            transition={{ duration: 0.15 }}
                            className="h-50 sm:h-60 [&_.recharts-cartesian-axis-tick_text]:fill-ink-400 [&_.recharts-cartesian-grid_line]:stroke-ink-100"
                        >
                            <ResponsiveContainer width="100%" height="100%">
                                <BarChart
                                    data={view.bars}
                                    accessibilityLayer={false}
                                    margin={{
                                        top: 4,
                                        right: 0,
                                        bottom: 0,
                                        left: 0,
                                    }}
                                >
                                    <CartesianGrid vertical={false} />
                                    {view.best !== null && (
                                        <ReferenceArea
                                            x1={view.best.x1}
                                            x2={view.best.x2}
                                            fill="var(--color-sun-100)"
                                            fillOpacity={1}
                                            ifOverflow="extendDomain"
                                            shape={(props: BandProps) => (
                                                <motion.rect
                                                    x={props.x}
                                                    y={props.y}
                                                    width={props.width}
                                                    height={props.height}
                                                    fill="var(--color-sun-100)"
                                                    initial={
                                                        reduceMotion
                                                            ? false
                                                            : { opacity: 0 }
                                                    }
                                                    animate={{ opacity: 1 }}
                                                    transition={{
                                                        duration: 0.2,
                                                        delay: 0.4,
                                                    }}
                                                />
                                            )}
                                        />
                                    )}
                                    <XAxis
                                        type="number"
                                        dataKey="x"
                                        domain={[-0.5, view.bars.length - 0.5]}
                                        ticks={view.bars.map((bar) => bar.x)}
                                        interval={0}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={(
                                            props: XAxisTickContentProps,
                                        ) => (
                                            <HourTick
                                                {...props}
                                                bars={view.bars}
                                            />
                                        )}
                                    />
                                    <YAxis
                                        width={28}
                                        allowDecimals={false}
                                        axisLine={false}
                                        tickLine={false}
                                        tick={{
                                            className: 'font-mono text-[11px]',
                                        }}
                                    />
                                    <Bar
                                        dataKey="kwh"
                                        barSize={48}
                                        radius={[3, 3, 0, 0]}
                                        isAnimationActive={!reduceMotion}
                                        animationDuration={400}
                                    >
                                        {view.bars.map((bar) => (
                                            <Cell
                                                key={bar.key}
                                                fill={BAR_FILL[bar.kind]}
                                                fillOpacity={stale ? 0.5 : 1}
                                            />
                                        ))}
                                    </Bar>
                                    {view.nowX !== null && (
                                        <ReferenceLine
                                            x={view.nowX}
                                            stroke="var(--color-ink-900)"
                                            strokeWidth={1.5}
                                        />
                                    )}
                                </BarChart>
                            </ResponsiveContainer>
                        </motion.div>
                    )}
                </figure>

                <div className="flex flex-col gap-4">
                    <div className="rounded-lg bg-sun-100 p-4">
                        <p className="flex items-center gap-2 font-mono text-[11px] font-semibold tracking-wider text-sun-700 uppercase">
                            <Sun aria-hidden className="size-3.5" />
                            Najbolji sati za potrošnju
                        </p>
                        {view.best === null ? (
                            <p className="mt-2 text-sm text-ink-700">
                                Za ovaj dan nema izraženih sunčanih sati.
                            </p>
                        ) : (
                            <>
                                <p className="mt-2 font-display text-3xl font-semibold text-ink-950">
                                    {view.best.label}
                                </p>
                                <p className="mt-2 text-sm text-ink-700">
                                    Uključi bojler, veš-mašinu ili punjenje auta
                                    u ovom periodu.
                                </p>
                            </>
                        )}
                    </div>
                    <dl className="divide-y divide-ink-100 border-b border-ink-100 text-sm">
                        {[
                            { label: 'Danas ukupno', day: today },
                            { label: 'Sjutra ukupno', day: tomorrow },
                        ].map(
                            (row) =>
                                row.day !== undefined && (
                                    <div
                                        key={row.label}
                                        className="flex items-center justify-between gap-3 py-3"
                                    >
                                        <dt className="text-ink-600">
                                            {row.label}
                                        </dt>
                                        <dd className="flex items-center gap-2">
                                            <span className="font-mono font-semibold text-ink-950">
                                                {kwhText(
                                                    row.day.total_kwh.value,
                                                )}
                                            </span>
                                            <SourceBadge
                                                src={row.day.total_kwh.src}
                                                sources={forecast.sources}
                                            />
                                        </dd>
                                    </div>
                                ),
                        )}
                    </dl>
                </div>
            </div>
        </section>
    );
}
