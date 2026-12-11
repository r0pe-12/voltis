import { expect, it } from 'vite-plus/test';
import { describeCalibration } from './calibration';
import { dailyFixture } from './test-utils';

const base = dailyFixture.calibration;
const ready = {
    ...base,
    k: { value: 0.92, src: 'voltis' },
    window_days: 21,
    usable_days: 21,
    computed_at: '2026-12-04T02:00:00Z',
    deviation_before_pct: { value: 9.1, unit: '%', src: 'voltis' },
    deviation_after_pct: { value: 2.4, unit: '%', src: 'voltis' },
};

it('collects days before k exists', () => {
    expect(describeCalibration(base)).toEqual({
        state: 'collecting',
        entered: 0,
        required: 14,
        progress: 0,
        boundsLabel: '0,6–1,1',
    });
});

it('waits for tonight once enough days exist', () => {
    expect(describeCalibration({ ...base, usable_days: 15 })).toEqual({
        state: 'pending',
        entered: 15,
        required: 14,
    });
});

it('explains a ready factor', () => {
    expect(describeCalibration(ready)).toEqual({
        state: 'ready',
        k: 0.92,
        kLabel: '0,92',
        summary: 'Krov daje oko 8 % manje od modela.',
        deviationBefore: '9,1 %',
        deviationAfter: '2,4 %',
        windowLabel: '21 dan',
        boundsLabel: '0,6–1,1',
    });
    expect(
        describeCalibration({ ...ready, k: { value: 1.05, src: 'voltis' } }),
    ).toMatchObject({ summary: 'Krov daje oko 5 % više od modela.' });
    expect(
        describeCalibration({ ...ready, k: { value: 0.998, src: 'voltis' } }),
    ).toMatchObject({ summary: 'Krov daje koliko i model.' });
});
