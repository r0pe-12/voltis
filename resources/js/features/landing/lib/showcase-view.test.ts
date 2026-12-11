import { describe, expect, it } from 'vite-plus/test';
import fixture from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import { chartModel, drawWindow, refreshView } from './showcase-view';

const { days } = fixture as unknown as ShowcaseResponse;

const size = { width: 560, height: 180 };

describe('chart model', () => {
    it('scales to whole fives and labels every day', () => {
        const m = chartModel(days, size);

        expect(m.yMax).toBe(15);
        expect(m.ticks).toEqual([0, 5, 10, 15]);
        expect(m.xLabels[0]).toBe('28.11.');
        expect(m.xLabels[7]).toBe('5.12.');
    });

    it('keeps the day in progress out of the measured line', () => {
        const m = chartModel(days, size);

        expect(m.expected.match(/[ML]/g)).toHaveLength(8);
        expect(m.measured.match(/[ML]/g)).toHaveLength(6); // 28.11.–3.12.; 4.12. is partial
        expect(m.partial).not.toBeNull();
        expect(m.connector).not.toBeNull();
        expect(m.actual).toBeNull();
    });

    it('breaks the line at a day without a value', () => {
        const gap = days.map((d) =>
            d.day === '2026-11-30' ? { ...d, measured_kwh: null } : d,
        );

        expect(chartModel(gap, size).measured.match(/M/g)).toHaveLength(2);
    });
});

describe('refresh view', () => {
    it('shows the older layer and when it turns stale', () => {
        expect(
            refreshView(
                {
                    forecast: '2026-12-04T09:25:12Z',
                    satellite: '2026-12-04T09:45:49Z',
                },
                new Date('2026-12-04T10:00:00Z'),
            ),
        ).toEqual({ text: 'osvježeno u 10:25', stale: false });
        expect(
            refreshView(
                { forecast: '2026-12-04T09:25:12Z', satellite: null },
                new Date('2026-12-04T12:00:00Z'),
            ).stale,
        ).toBe(true);
        expect(
            refreshView(
                {
                    forecast: '2026-12-03T09:25:00Z',
                    satellite: '2026-12-03T09:25:00Z',
                },
                new Date('2026-12-04T10:00:00Z'),
            ).text,
        ).toBe('osvježeno 3.12. u 10:25');
        expect(
            refreshView(
                {
                    forecast: '2026-12-04T07:45:49Z',
                    satellite: '2026-12-04T09:45:49Z',
                },
                new Date('2026-12-04T09:45:49Z'),
            ).stale,
        ).toBe(false); // exactly 120 min
        expect(
            refreshView(
                {
                    forecast: '2026-12-04T07:44:49Z',
                    satellite: '2026-12-04T09:45:49Z',
                },
                new Date('2026-12-04T09:45:49Z'),
            ).stale,
        ).toBe(true);
        expect(
            refreshView({ forecast: null, satellite: null }, new Date()),
        ).toEqual({ text: 'još nema podataka', stale: true });
    });
});

describe('draw window', () => {
    it('draws each line in its part of the chapter', () => {
        expect(drawWindow(0.1, 'expected')).toBe(0);
        expect(drawWindow(0.55, 'expected')).toBe(1);
        expect(drawWindow(0.405, 'measured')).toBeCloseTo(0.5);
    });
});
