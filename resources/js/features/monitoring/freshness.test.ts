import { expect, it } from 'vite-plus/test';
import { freshnessChip, isStale, staleSince } from './freshness';
import { NOW } from './test-utils';

it('tells fresh, stale and waiting layers apart', () => {
    expect(freshnessChip('prognoza', '2026-12-04T09:45:49Z', NOW)).toEqual({
        state: 'fresh',
        text: 'prognoza · osvježeno 4.12. u 10:45',
    });
    expect(freshnessChip('prognoza', '2026-12-03T13:25:00Z', NOW)).toEqual({
        state: 'stale',
        text: 'prognoza · posljednji podatak 3.12. u 14:25',
    });
    expect(freshnessChip('satelit', null, NOW)).toEqual({
        state: 'waiting',
        text: 'satelit · čeka prvo povlačenje',
    });
});

it('allows two missed hourly runs', () => {
    expect(isStale('2026-12-04T07:45:49Z', NOW)).toBe(false); // tačno 120 min
    expect(isStale('2026-12-04T07:44:49Z', NOW)).toBe(true);
    expect(isStale(null, NOW)).toBe(false);
    expect(
        staleSince(['2026-12-03T13:25:00Z', '2026-12-04T09:45:49Z'], NOW),
    ).toBe('2026-12-03T13:25:00Z');
    expect(staleSince(['2026-12-04T09:45:49Z', null], NOW)).toBeNull();
});
