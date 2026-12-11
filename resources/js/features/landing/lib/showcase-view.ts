import { formatDate, formatDayMonth } from '@/lib/format';
import type { ShowcaseDay, ShowcaseResponse } from '@/types/contracts';

/**
 * The chart and the refresh chip of chapter 5 (MOTION §2.7): the example
 * roof's last seven days and tomorrow, expected against measured, and how
 * fresh the numbers are. No `three` here.
 */

/**
 * Older than this the numbers count as stale (the jobs run every hour,
 * NFR-1); exactly 120 minutes is not stale yet. The same threshold as the
 * roof page of the app, kept here so the landing does not depend on it.
 */
export const STALE_AFTER_MINUTES = 120;

export type ChartLine = 'expected' | 'measured' | 'actual';

export type ChartPoint = {
    x: number;
    y: number;
    /** How far along its line the point is, 0–1 of the drawn length. */
    at: number;
};

type Size = { width: number; height: number };

const VALUE: Record<ChartLine, (day: ShowcaseDay) => number | null> = {
    expected: (day) => day.expected_kwh,
    // Today's sum so far is not a whole day: it is no point of the line.
    measured: (day) => (day.measured_partial ? null : day.measured_kwh),
    actual: (day) => day.actual_kwh,
};

const clamp01 = (value: number): number => Math.min(1, Math.max(0, value));

/** The top of the scale: whole fives, at least 5. */
function scaleTop(days: ShowcaseDay[]): number {
    const values = days
        .flatMap((day) => [day.expected_kwh, day.measured_kwh, day.actual_kwh])
        .filter((value): value is number => value !== null);
    const max = values.length === 0 ? 0 : Math.max(...values);

    return Math.max(5, Math.ceil(max / 5) * 5);
}

function place(days: ShowcaseDay[], size: Size) {
    const yMax = scaleTop(days);
    const step = days.length > 1 ? size.width / (days.length - 1) : 0;

    return {
        yMax,
        x: (i: number) => (days.length > 1 ? i * step : size.width / 2),
        y: (value: number) => size.height - (value / yMax) * size.height,
    };
}

/**
 * The points of one line, a day after another; a day without a value is a
 * gap (null). `at` is the share of the line drawn before the point, so a
 * point can appear when the drawing reaches it.
 */
export function chartPoints(
    days: ShowcaseDay[],
    size: Size,
    line: ChartLine,
): (ChartPoint | null)[] {
    const { x, y } = place(days, size);
    const points = days.map((day, i) => {
        const value = VALUE[line](day);

        return value === null ? null : { x: x(i), y: y(value), at: 0 };
    });
    let drawn = 0;
    const lengths = points.map((point, i) => {
        const before = points[i - 1];

        if (point !== null && before !== null && before !== undefined) {
            drawn += Math.hypot(point.x - before.x, point.y - before.y);
        }

        return drawn;
    });

    return points.map((point, i) =>
        point === null
            ? null
            : { ...point, at: drawn > 0 ? lengths[i] / drawn : 0 },
    );
}

const coordinate = (value: number): string => value.toFixed(1);

/** SVG `d` with a command per point; a gap starts the line anew (`M`). */
function linePath(points: (ChartPoint | null)[]): string {
    return points
        .map((point, i) => {
            if (point === null) {
                return null;
            }

            const command = i > 0 && points[i - 1] !== null ? 'L' : 'M';

            return `${command}${coordinate(point.x)} ${coordinate(point.y)}`;
        })
        .filter((segment): segment is string => segment !== null)
        .join(' ');
}

/**
 * The chart in a box of `size`: the scale (`yMax`, ticks every 5), a label
 * per day (`3.12.`) and the lines as SVG paths. A day without a value breaks
 * the line, never drops it to 0. Today's measured sum so far is no part of
 * the line: it is the `partial` point, joined by a dotted `connector` to the
 * last whole day. The actual line is null until someone enters a value.
 */
export function chartModel(
    days: ShowcaseDay[],
    size: Size,
): {
    yMax: number;
    ticks: number[];
    xLabels: string[];
    expected: string;
    measured: string;
    actual: string | null;
    partial: { x: number; y: number } | null;
    connector: {
        from: { x: number; y: number };
        to: { x: number; y: number };
    } | null;
} {
    const { yMax, x, y } = place(days, size);
    const measured = chartPoints(days, size, 'measured');
    const today = days.findIndex(
        (day) => day.measured_partial && day.measured_kwh !== null,
    );
    const partial =
        today === -1
            ? null
            : { x: x(today), y: y(days[today].measured_kwh as number) };
    const last = measured
        .slice(0, Math.max(0, today))
        .filter((point) => point !== null)
        .at(-1);

    return {
        yMax,
        ticks: Array.from({ length: yMax / 5 + 1 }, (_, i) => i * 5),
        xLabels: days.map((day) => formatDayMonth(day.day)),
        expected: linePath(chartPoints(days, size, 'expected')),
        measured: linePath(measured),
        actual: days.some((day) => day.actual_kwh !== null)
            ? linePath(chartPoints(days, size, 'actual'))
            : null,
        partial,
        connector:
            partial === null || last === undefined
                ? null
                : { from: { x: last.x, y: last.y }, to: partial },
    };
}

const clock = new Intl.DateTimeFormat('sr-Latn-ME', {
    timeZone: 'Europe/Podgorica',
    hour: '2-digit',
    minute: '2-digit',
    hourCycle: 'h23',
    numberingSystem: 'latn',
});

/** `HH:MM` of an instant in Europe/Podgorica. */
function localTime(instant: Date): string {
    const parts = clock.formatToParts(instant);
    const part = (type: Intl.DateTimeFormatPartTypes): string =>
        parts.find((candidate) => candidate.type === type)?.value ?? '';

    return `${part('hour')}:${part('minute')}`;
}

/**
 * The refresh chip: the older of the two layers, so it never claims more
 * freshness than the data has — „osvježeno u 10:25" today, „osvježeno 3.12.
 * u 10:25" before; stale once older than `STALE_AFTER_MINUTES`.
 */
export function refreshView(
    refreshed: ShowcaseResponse['refreshed'],
    now: Date,
): { text: string; stale: boolean } {
    const stamps = [refreshed.forecast, refreshed.satellite]
        .filter((stamp): stamp is string => stamp !== null)
        .map((stamp) => new Date(stamp))
        .filter((stamp) => !Number.isNaN(stamp.getTime()));

    if (stamps.length === 0) {
        return { text: 'još nema podataka', stale: true };
    }

    const older = new Date(Math.min(...stamps.map((stamp) => stamp.getTime())));
    const iso = older.toISOString();
    const time = localTime(older);
    const today = formatDate(iso) === formatDate(now.toISOString());

    return {
        text: today
            ? `osvježeno u ${time}`
            : `osvježeno ${formatDayMonth(iso)} u ${time}`,
        stale: now.getTime() - older.getTime() > STALE_AFTER_MINUTES * 60_000,
    };
}

/** The part of chapter 5 in which each line draws itself. */
const DRAW: Record<ChartLine, [number, number]> = {
    expected: [0.1, 0.55],
    measured: [0.18, 0.63],
    actual: [0.26, 0.71],
};

/** How much of a line is drawn (`pathLength`) at local progress `t`. */
export function drawWindow(t: number, line: ChartLine): number {
    const [from, to] = DRAW[line];

    return clamp01((t - from) / (to - from));
}
