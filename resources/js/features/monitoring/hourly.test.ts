import { expect, it } from 'vite-plus/test';
import { buildHourlyView } from './hourly';
import { forecastFixture, NOW } from './test-utils';

const [today, tomorrow] = forecastFixture.days;

it('shows sunny hours of today with past, best and future bars', () => {
    const view = buildHourlyView(today, NOW);
    expect(view.bars.map((b) => b.label)).toEqual([
        '7',
        '8',
        '9',
        '10',
        '11',
        '12',
        '13',
        '14',
        '15',
    ]);
    expect(view.bars.map((b) => b.kind)).toEqual([
        'past',
        'past',
        'past',
        'future',
        'best',
        'best',
        'best',
        'future',
        'future',
    ]);
    expect(view.bars[4].kwh).toBe(1.75);
    expect(view.best).toEqual({ x1: 3.5, x2: 6.5, label: '11–14 h' });
    expect(view.nowX).toBeCloseTo(3.2636, 3);
});

it('has no now line tomorrow', () => {
    const view = buildHourlyView(tomorrow, NOW);
    expect(view.nowX).toBeNull();
    expect(view.best?.label).toBe('11–14 h');
    expect(view.bars.every((b) => b.kind !== 'past')).toBe(true);
});

it('handles a day without data', () => {
    const empty = {
        ...today,
        hours: [],
        best_hours: null,
        total_kwh: { value: null, unit: 'kWh', src: 'open-meteo-forecast' },
    };
    expect(buildHourlyView(empty, NOW)).toMatchObject({
        bars: [],
        best: null,
        nowX: null,
        hasData: false,
    });
    const nulls = {
        ...empty,
        hours: today.hours.map((h) => ({ ...h, kwh: null })),
    };
    expect(buildHourlyView(nulls, NOW).hasData).toBe(false);
});

it('keeps unique keys on the 25-hour day', () => {
    const hours = Array.from({ length: 25 }, (_, i) => ({
        start: new Date(Date.UTC(2026, 9, 24, 22 + i)).toISOString(),
        kwh: i >= 8 && i <= 16 ? 1 : 0,
    }));
    const view = buildHourlyView(
        {
            day: '2026-10-25',
            hours,
            best_hours: null,
            total_kwh: { value: 9, unit: 'kWh', src: 'open-meteo-forecast' },
        },
        NOW,
    );
    expect(new Set(view.bars.map((b) => b.key)).size).toBe(view.bars.length);
    expect(view.bars[0].label).toBe('7');
});
