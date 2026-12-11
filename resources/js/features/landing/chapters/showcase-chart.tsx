import type { MotionValue } from 'motion/react';
import { motion, useTransform } from 'motion/react';
import { useId, useLayoutEffect, useRef, useState } from 'react';
import { formatDayMonth, formatNumber } from '@/lib/format';
import { cn } from '@/lib/utils';
import type { ShowcaseDay } from '@/types/contracts';
import type { ChartLine, ChartPoint } from '../lib/showcase-view';
import { chartModel, chartPoints, drawWindow } from '../lib/showcase-view';

/**
 * The chart of the example roof (landing-5-realno-vrijeme): expected and
 * measured electricity a day, the last seven days and tomorrow. Our own SVG:
 * each line draws itself with the chapter's progress (`pathLength`), its
 * points pop in as the line reaches them, and today's sum so far is a hollow
 * point on a dotted line, not a drop of the line (MOTION §2.7).
 */

/** Line colours on the dark card, after the design export. */
export const SERIES_COLOR: Record<ChartLine, string> = {
    expected: 'var(--color-ink-300)',
    measured: '#6FA0FF',
    actual: 'var(--color-series-actual)',
};

/** Room around the plot for the scale and the day labels. */
const MARGIN = { left: 28, right: 18, top: 8, bottom: 24 };

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** A point of a line: it grows in over the last bit of line before it. */
function Dot({
    point,
    drawn,
    color,
}: {
    point: ChartPoint;
    drawn: MotionValue<number>;
    color: string;
}) {
    const scale = useTransform(drawn, (d) =>
        d <= 0 ? 0 : clamp01((d - point.at) / 0.05 + 1),
    );

    return (
        <motion.circle
            cx={point.x}
            cy={point.y}
            r={2.5}
            fill={color}
            style={{ scale }}
        />
    );
}

function Line({
    line,
    d,
    points,
    t,
    dashed = false,
}: {
    line: ChartLine;
    d: string;
    points: (ChartPoint | null)[];
    t: MotionValue<number>;
    dashed?: boolean;
}) {
    const drawn = useTransform(t, (value) => drawWindow(value, line));
    const shown = useTransform(drawn, (value) => (value > 0 ? 1 : 0));
    const mask = `chart-${useId().replace(/[^\w-]/g, '')}`;
    const color = SERIES_COLOR[line];

    return (
        <g>
            {dashed ? (
                <>
                    {/* A dashed line cannot draw itself with its own dashes: a mask draws. */}
                    <mask id={mask}>
                        <motion.path
                            d={d}
                            fill="none"
                            stroke="white"
                            strokeWidth={8}
                            style={{ pathLength: drawn, opacity: shown }}
                        />
                    </mask>
                    <path
                        data-line={line}
                        d={d}
                        fill="none"
                        stroke={color}
                        strokeWidth={1.75}
                        strokeDasharray="5 4"
                        strokeLinejoin="round"
                        mask={`url(#${mask})`}
                    />
                </>
            ) : (
                <motion.path
                    data-line={line}
                    d={d}
                    fill="none"
                    stroke={color}
                    strokeWidth={2}
                    strokeLinejoin="round"
                    style={{ pathLength: drawn, opacity: shown }}
                />
            )}
            {points.map(
                (point, i) =>
                    point !== null && (
                        <Dot
                            key={i}
                            point={point}
                            drawn={drawn}
                            color={color}
                        />
                    ),
            )}
        </g>
    );
}

/** The plot follows the width of its box; the height is fixed per layout. */
function usePlotWidth() {
    const box = useRef<HTMLDivElement>(null);
    const [width, setWidth] = useState(560);

    useLayoutEffect(() => {
        const element = box.current;

        if (element === null) {
            return;
        }

        const measure = () => {
            if (element.clientWidth > 0) {
                setWidth(element.clientWidth);
            }
        };

        measure();
        const observer = new ResizeObserver(measure);
        observer.observe(element);

        return () => observer.disconnect();
    }, []);

    return { box, width };
}

/** Below this width the chart is a phone's: lower, every other day labelled. */
const NARROW_PX = 480;

const kwh = (value: number | null): string =>
    value === null ? '—' : formatNumber(value, 1);

export function ShowcaseChart({
    days,
    t,
}: {
    days: ShowcaseDay[];
    /** Local progress of chapter 5. */
    t: MotionValue<number>;
}) {
    const { box, width } = usePlotWidth();
    const phone = width < NARROW_PX;
    const height = phone ? 110 : 180;
    const size = {
        width: Math.max(1, width - MARGIN.left - MARGIN.right),
        height,
    };
    const model = chartModel(days, size);
    const y = (value: number) => size.height - (value / model.yMax) * height;
    const measuredDrawn = useTransform(t, (v) => drawWindow(v, 'measured'));
    const today = useTransform(measuredDrawn, (d) => clamp01((d - 0.9) / 0.1));

    return (
        <div ref={box} className="w-full">
            <svg
                aria-hidden="true"
                width={width}
                height={height + MARGIN.top + MARGIN.bottom}
                className="block overflow-visible font-mono text-[11px]"
            >
                <g transform={`translate(${MARGIN.left} ${MARGIN.top})`}>
                    {model.ticks.map((tick) => (
                        <g key={tick}>
                            <line
                                x1={0}
                                x2={size.width}
                                y1={y(tick)}
                                y2={y(tick)}
                                className="stroke-white/10"
                            />
                            <text
                                x={-10}
                                y={y(tick)}
                                dy="0.32em"
                                textAnchor="end"
                                className="fill-ink-400"
                            >
                                {formatNumber(tick)}
                            </text>
                        </g>
                    ))}
                    {model.xLabels.map((label, i) => (
                        <text
                            key={label}
                            x={
                                days.length > 1
                                    ? (i / (days.length - 1)) * size.width
                                    : size.width / 2
                            }
                            y={height + 17}
                            textAnchor="middle"
                            className={cn(
                                'fill-ink-400',
                                phone && i % 2 === 1 && 'hidden',
                            )}
                        >
                            {label}
                        </text>
                    ))}
                    <Line
                        line="expected"
                        d={model.expected}
                        points={chartPoints(days, size, 'expected')}
                        t={t}
                        dashed
                    />
                    <Line
                        line="measured"
                        d={model.measured}
                        points={chartPoints(days, size, 'measured')}
                        t={t}
                    />
                    {model.actual !== null && (
                        <Line
                            line="actual"
                            d={model.actual}
                            points={chartPoints(days, size, 'actual')}
                            t={t}
                        />
                    )}
                    {model.connector !== null && (
                        <motion.line
                            x1={model.connector.from.x}
                            y1={model.connector.from.y}
                            x2={model.connector.to.x}
                            y2={model.connector.to.y}
                            stroke={SERIES_COLOR.measured}
                            strokeWidth={1.5}
                            strokeDasharray="2 3"
                            style={{ opacity: today }}
                        />
                    )}
                    {model.partial !== null && (
                        <motion.circle
                            data-partial
                            cx={model.partial.x}
                            cy={model.partial.y}
                            r={4.5}
                            className="fill-ink-900"
                            stroke={SERIES_COLOR.measured}
                            strokeWidth={1.75}
                            style={{ opacity: today, scale: today }}
                        />
                    )}
                </g>
            </svg>
            <table className="sr-only">
                <caption>Koliko struje dnevno, kWh</caption>
                <thead>
                    <tr>
                        <th scope="col">Dan</th>
                        <th scope="col">Očekivano</th>
                        <th scope="col">Izmjereno</th>
                    </tr>
                </thead>
                <tbody>
                    {days.map((day) => (
                        <tr key={day.day}>
                            <th scope="row">{formatDayMonth(day.day)}</th>
                            <td>{kwh(day.expected_kwh)}</td>
                            <td>
                                {kwh(day.measured_kwh)}
                                {day.measured_partial && ' (dan u toku)'}
                            </td>
                        </tr>
                    ))}
                </tbody>
            </table>
        </div>
    );
}
