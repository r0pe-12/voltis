import { formatDayMonth } from '@/lib/format';
import type { DailyResponse } from '@/types/contracts';
import { addDays, formatDecimal, instantTime, localDate } from './format';
import type { DailyRangeDays } from './types';

/** The last `days` local days up to and including tomorrow. */
export function dailyRange(
    days: DailyRangeDays,
    now: Date,
): { from: string; to: string } {
    const to = addDays(localDate(now), 1);

    return { from: addDays(to, -(days - 1)), to };
}

export type DailyPoint = {
    day: string;
    label: string;
    expected: number | null;
    measured: number | null;
    /** The measured sum of the day in progress, drawn as a hollow dot. */
    measuredPartial: number | null;
    /** The dotted link from the last full day to the day in progress. */
    measuredLink: number | null;
    actual: number | null;
};

export type DailyView = {
    points: DailyPoint[];
    hasActual: boolean;
    hasAnyData: boolean;
    todayNote: string | null;
    missingActualDays: string[];
};

/**
 * One point for every date of the range (a date without a row has no
 * values, never zeros), the day in progress apart from the full days, the
 * note about it and the past days without the user's entry.
 */
export function buildDailyView(
    response: DailyResponse,
    range: { from: string; to: string },
    now: Date,
): DailyView {
    const rows = new Map(response.days.map((row) => [row.day, row]));
    const dates: string[] = [];

    for (let day = range.from; day <= range.to; day = addDays(day, 1)) {
        dates.push(day);
    }

    const points: DailyPoint[] = dates.map((day) => {
        const row = rows.get(day);
        const inProgress = row?.in_progress ?? false;

        return {
            day,
            label: formatDayMonth(day),
            expected: row?.expected_kwh ?? null,
            measured: inProgress ? null : (row?.measured_kwh ?? null),
            measuredPartial: inProgress ? (row?.measured_kwh ?? null) : null,
            measuredLink: null,
            actual: row?.actual_kwh ?? null,
        };
    });

    points.forEach((point, index) => {
        if (point.measuredPartial === null) {
            return;
        }

        point.measuredLink = point.measuredPartial;
        const previous = points[index - 1];

        if (previous !== undefined && previous.measured !== null) {
            previous.measuredLink = previous.measured;
        }
    });

    const today = localDate(now);
    const tomorrow = addDays(today, 1);
    const hasActual = points.some((point) => point.actual !== null);
    const firstActual = points.find((point) => point.actual !== null)?.day;
    const missingActualDays =
        firstActual === undefined
            ? []
            : points
                  .filter(
                      (point) =>
                          point.day >= firstActual &&
                          point.day < today &&
                          point.actual === null,
                  )
                  .map((point) => point.day);

    const inProgress = dates
        .map((day) => rows.get(day))
        .find(
            (row) =>
                row !== undefined &&
                row.in_progress &&
                row.measured_kwh !== null &&
                row.measured_until !== null,
        );
    let todayNote: string | null = null;

    if (
        inProgress !== undefined &&
        inProgress.measured_kwh !== null &&
        inProgress.measured_until !== null
    ) {
        todayNote = `${formatDayMonth(inProgress.day)} je dan u toku: izmjereno ${formatDecimal(inProgress.measured_kwh, 0, 2)} kWh je zbir do ${instantTime(inProgress.measured_until)}.`;
        const next = rows.get(addDays(inProgress.day, 1));

        if (
            next !== undefined &&
            next.day === tomorrow &&
            next.expected_kwh !== null &&
            next.measured_kwh === null
        ) {
            todayNote += ` Za ${formatDayMonth(next.day)} postoji samo prognoza.`;
        }
    }

    return {
        points,
        hasActual,
        hasAnyData: points.some(
            (point) =>
                point.expected !== null ||
                point.measured !== null ||
                point.measuredPartial !== null ||
                point.actual !== null,
        ),
        todayNote,
        missingActualDays,
    };
}
