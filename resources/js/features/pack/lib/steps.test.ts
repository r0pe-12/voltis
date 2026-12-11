import { expect, it } from 'vite-plus/test';
import {
    emptyProgress,
    nextStep,
    stepDeadline,
    stepStatusLabel,
} from './steps';

it('computes the CEDIS deadline from the submission date', () => {
    const p = emptyProgress();
    p.step_status.submit_request = 'done';
    p.dates.submit_request = '2026-12-04';

    expect(nextStep(p)).toBe('technical_conditions');
    expect(stepDeadline(p, 30)).toBe('2027-01-03');
    expect(stepStatusLabel('submit_request', p, 30)).toBe(
        'predato: 4.12.2026.',
    );
    expect(stepStatusLabel('technical_conditions', p, 30)).toBe(
        'rok: 3.1.2027.',
    );
    expect(stepStatusLabel('technical_conditions', p, null)).toBe(
        'sljedeći korak',
    );
    expect(stepStatusLabel('installation', p, 30)).toBeNull();
});

it('labels a done step that is not a submission', () => {
    const p = emptyProgress();
    p.step_status.installation = 'done';
    p.dates.installation = '2027-02-10';

    expect(stepStatusLabel('installation', p, 30)).toBe('urađeno: 10.2.2027.');
    expect(stepStatusLabel('submit_request', p, 30)).toBe('sljedeći korak');
});
