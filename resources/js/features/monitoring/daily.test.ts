import { expect, it } from 'vite-plus/test';
import { buildDailyView, dailyRange } from './daily';
import { dailyFixture, dailyWithActual, NOW } from './test-utils';

const range14 = dailyRange(14, NOW);

it('ranges over the Podgorica calendar', () => {
    expect(range14).toEqual({ from: '2026-11-22', to: '2026-12-05' });
    expect(dailyRange(30, NOW)).toEqual({
        from: '2026-11-06',
        to: '2026-12-05',
    });
    expect(dailyRange(14, new Date('2026-12-04T23:30:00Z'))).toEqual({
        from: '2026-11-23',
        to: '2026-12-06',
    });
});

it('builds 14 days with the day in progress', () => {
    const view = buildDailyView(dailyFixture, range14, NOW);
    expect(view.points).toHaveLength(14);
    expect(view.points[0]).toEqual({
        day: '2026-11-22',
        label: '22.11.',
        expected: 2.56,
        measured: 3.94,
        measuredPartial: null,
        measuredLink: null,
        actual: null,
    });
    const byDay = Object.fromEntries(view.points.map((p) => [p.day, p]));
    expect(byDay['2026-12-04']).toMatchObject({
        expected: 9.95,
        measured: null,
        measuredPartial: 1.69,
        measuredLink: 1.69,
    });
    expect(byDay['2026-12-03']).toMatchObject({
        expected: 10.84,
        measured: 11.8,
        measuredLink: 11.8,
    });
    expect(byDay['2026-12-05']).toMatchObject({
        expected: 10.72,
        measured: null,
        measuredLink: null,
    });
    expect(view.hasActual).toBe(false);
    expect(view.missingActualDays).toEqual([]);
    expect(view.todayNote).toBe(
        '4.12. je dan u toku: izmjereno 1,69 kWh je zbir do 10:00. Za 5.12. postoji samo prognoza.',
    );
});

it('keeps empty dates on the 30 day axis', () => {
    const view = buildDailyView(dailyFixture, dailyRange(30, NOW), NOW);
    expect(view.points).toHaveLength(30);
    expect(view.points[0]).toMatchObject({
        day: '2026-11-06',
        expected: null,
        measured: null,
        actual: null,
    });
    expect(view.points[16]).toMatchObject({
        day: '2026-11-22',
        expected: 2.56,
    });
});

it('finds days without an actual entry', () => {
    const view = buildDailyView(dailyWithActual(), range14, NOW);
    expect(view.hasActual).toBe(true);
    expect(view.missingActualDays).toEqual(['2026-11-27']);
    expect(view.points.find((p) => p.day === '2026-11-27')?.actual).toBeNull();
});

it('knows when there is nothing yet', () => {
    const blank = {
        ...dailyFixture,
        days: dailyFixture.days.map((d) => ({
            ...d,
            expected_kwh: null,
            measured_kwh: null,
            actual_kwh: null,
            in_progress: false,
            measured_until: null,
        })),
    };
    expect(buildDailyView(blank, range14, NOW)).toMatchObject({
        hasAnyData: false,
        todayNote: null,
    });
});
