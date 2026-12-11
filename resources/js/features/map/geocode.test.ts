import { describe, expect, it } from 'vite-plus/test';
import geocodeFixture from '@/fixtures/geocode.json';
import type { GeocodeResponse } from '@/types/contracts';
import { toCandidates } from './geocode';

describe('toCandidates', () => {
    it('reads places in Montenegro from the geocode answer', () => {
        const candidates = toCandidates(geocodeFixture as GeocodeResponse);

        expect(candidates.length).toBeGreaterThan(0);

        for (const candidate of candidates) {
            expect(Number.isFinite(candidate.lat)).toBe(true);
            expect(Number.isFinite(candidate.lng)).toBe(true);
            expect(candidate.lat).toBeGreaterThanOrEqual(41.8);
            expect(candidate.lat).toBeLessThanOrEqual(43.6);
            expect(candidate.lng).toBeGreaterThanOrEqual(18.4);
            expect(candidate.lng).toBeLessThanOrEqual(20.4);
            expect(['emapa', 'nominatim']).toContain(candidate.source);
        }
    });
});
