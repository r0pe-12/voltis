import { instantHour } from './format';
import type { ForecastDay } from './types';

const HOUR_MS = 3_600_000;

export type HourlyBar = {
    key: string;
    x: number;
    label: string;
    kwh: number | null;
    kind: 'past' | 'best' | 'future';
};

export type HourlyView = {
    day: string;
    bars: HourlyBar[];
    best: { x1: number; x2: number; label: string } | null;
    nowX: number | null;
    hasData: boolean;
};

/**
 * What the hourly chart draws for one day: the hours from the first to the
 * last one with production, which of them are past, best or still to come,
 * the band of the best hours and where „now" falls. An hour is labelled by
 * its start (the bar „11" is 11:00–12:00 local time).
 */
export function buildHourlyView(day: ForecastDay, now: Date): HourlyView {
    const producing = day.hours
        .map((hour, index) => ({ hour, index }))
        .filter(({ hour }) => hour.kwh !== null && hour.kwh > 0);
    const shown =
        producing.length === 0
            ? []
            : day.hours.slice(
                  producing[0].index,
                  producing[producing.length - 1].index + 1,
              );
    const bestStart =
        day.best_hours === null
            ? null
            : new Date(day.best_hours.start).getTime();
    const bestEnd =
        day.best_hours === null ? null : new Date(day.best_hours.end).getTime();
    const nowMs = now.getTime();

    const bars: HourlyBar[] = shown.map((hour, x) => {
        const start = new Date(hour.start).getTime();
        const isBest =
            bestStart !== null &&
            bestEnd !== null &&
            start >= bestStart &&
            start < bestEnd;
        let kind: HourlyBar['kind'] = 'future';

        if (isBest) {
            kind = 'best';
        } else if (start + HOUR_MS <= nowMs) {
            kind = 'past';
        }

        return {
            key: hour.start,
            x,
            label: instantHour(hour.start),
            kwh: hour.kwh,
            kind,
        };
    });

    const bestBars = bars.filter((bar) => bar.kind === 'best');
    const best =
        day.best_hours === null || bestBars.length === 0
            ? null
            : {
                  x1: bestBars[0].x - 0.5,
                  x2: bestBars[bestBars.length - 1].x + 0.5,
                  label: `${instantHour(day.best_hours.start)}–${instantHour(day.best_hours.end)} h`,
              };

    const current = shown.findIndex((hour) => {
        const start = new Date(hour.start).getTime();

        return nowMs >= start && nowMs < start + HOUR_MS;
    });
    const nowX =
        current === -1
            ? null
            : current -
              0.5 +
              (nowMs - new Date(shown[current].start).getTime()) / HOUR_MS;

    return {
        day: day.day,
        bars,
        best,
        nowX,
        hasData: day.hours.some((hour) => hour.kwh !== null),
    };
}
