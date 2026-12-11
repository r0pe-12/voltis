import { describe, expect, it } from 'vite-plus/test';
import { headerSubtitle, isChatPhase, stepOf } from './progress';

describe('progress', () => {
    it.each([
        ['address', 1],
        ['address_pick', 1],
        ['roof_confirm', 2],
        ['roof_aspect', 2],
        ['building_type', 2],
        ['meter_number', 3],
        ['discount', 4],
        ['assess_failed', 5],
        ['pack', 6],
    ] as const)('%s is step %d', (phase, step) =>
        expect(stepOf(phase)).toBe(step),
    );

    it('writes the header like the design', () => {
        expect(headerSubtitle('hero', 'address')).toBe(
            'vođen razgovor · korak 1 od 6 · adresa',
        );
        expect(headerSubtitle('sidebar', 'roof_confirm')).toBe(
            'korak 2 od 6 · krov',
        );
        expect(headerSubtitle('sidebar', 'connection_kw')).toBe(
            'korak 3 od 6 · priključak',
        );
    });

    it('knows its phases', () => {
        expect(isChatPhase('roof_type')).toBe(true);
        expect(isChatPhase('step-1')).toBe(false);
    });
});
