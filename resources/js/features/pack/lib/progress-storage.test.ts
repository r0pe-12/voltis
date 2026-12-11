import { afterEach, expect, it } from 'vite-plus/test';
import { loadGuestProgress, saveGuestProgress } from './progress-storage';
import { emptyProgress } from './steps';

afterEach(() => localStorage.clear());

it('reads back what it wrote', () => {
    const progress = emptyProgress();
    progress.step_status.submit_request = 'done';
    progress.dates.submit_request = '2026-12-04';

    expect(saveGuestProgress('a1', progress)).toBe(true);
    expect(loadGuestProgress('a1')).toEqual(progress);
});

it('drops unknown steps', () => {
    localStorage.setItem(
        'voltis-pack-progress:a1',
        JSON.stringify({ step_status: { bribe: 'done' } }),
    );

    expect(loadGuestProgress('a1')).toEqual(emptyProgress());
});
