import { describe, expect, it } from 'vite-plus/test';
import showcase from '@/fixtures/showcase.json';
import type { ShowcaseResponse } from '@/types/contracts';
import { co2View, factorText, paperworkState } from './green-agenda';

const fixture = showcase as unknown as ShowcaseResponse;

describe('co2View', () => {
    // CO₂ and factor numbers come from the fixture only, never from the test.
    const { yearly, facts, sources } = fixture;

    it('shows the yearly saving, else the factor', () => {
        expect(co2View(facts.emission_factor, yearly, sources)).toEqual({
            kind: 'yearly',
            kg: yearly.co2_kg_year.value,
            factor: facts.emission_factor.value,
        });
        expect(
            co2View(
                facts.emission_factor,
                {
                    ...yearly,
                    co2_kg_year: { ...yearly.co2_kg_year, value: null },
                },
                sources,
            ),
        ).toEqual({ kind: 'factor', factor: facts.emission_factor.value });
    });

    it('is unconfirmed without a factor or with an unconfirmed source', () => {
        expect(
            co2View(
                { ...fixture.facts.emission_factor, value: null },
                fixture.yearly,
                fixture.sources,
            ),
        ).toEqual({ kind: 'unconfirmed' });

        const src = facts.emission_factor.src;
        expect(
            co2View(facts.emission_factor, yearly, {
                ...sources,
                [src]: { ...sources[src], needs_source: true },
            }),
        ).toEqual({ kind: 'unconfirmed' });
    });
});

describe('factorText', () => {
    it('keeps the decimals of the parameter, at most three', () => {
        expect(factorText(0.739)).toBe('0,739');
        expect(factorText(0.125)).toBe('0,125');
        expect(factorText(0.1234)).toBe('0,123');
        expect(factorText(1)).toBe('1');
    });
});

describe('paperworkState', () => {
    it('fills the papers one after another', () => {
        expect(paperworkState(0.2).dev001).toBe('waiting');
        expect(paperworkState(0.25).dev001).toBe('filled');
        expect(paperworkState(0.45).dev002.status).toBe('filling');
        expect(paperworkState(0.45).dev002.progress).toBeCloseTo(0.5);
        expect(paperworkState(0.6)).toMatchObject({
            dev002: { status: 'filled', progress: 1 },
            annex1: { status: 'filling', progress: 0 },
        });
        expect(paperworkState(0.7).annex1.progress).toBeCloseTo(0.5);
        expect(paperworkState(0.8).annex1.status).toBe('filled');
    });
});
